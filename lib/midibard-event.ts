import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { fileKey,matchSong,playStatements,automaticMatchStatement,matchWasReset,fileIsIgnored,connectionRefreshState,confirmConnectionRefreshStatement } from './midibard';
import { catalog } from './catalog';
import { currentShow } from './show';
import { includeRequesterNamesInSay } from './request-settings';
import { playbackState,livePlayback,waitingForSong,announcementText,sayAnnouncement,restorePlaybackForRefresh } from './playback';
const headers={'Cache-Control':'no-store'};
export const playbackEventSchema=z.object({action:z.enum(['start','state']).default('start'),eventId:z.string().uuid(),showId:z.string().min(1).max(100),file:z.string().trim().min(1).max(500).optional(),startedAt:z.number().int(),playing:z.boolean().optional(),positionSeconds:z.number().finite().min(0).max(86400).nullish().catch(undefined),durationSeconds:z.number().finite().min(1).max(86400).nullish().catch(undefined),location:z.unknown().optional()});
export async function acceptPlaybackEvent(e:z.infer<typeof playbackEventSchema>){
 const now=Date.now();
 // Modern companions send the playback clock. Paused wall time must not
 // advance the announcement. Older clients still use server event timing.
 const positionMs=e.positionSeconds==null?undefined:e.positionSeconds*1000;
 if(Math.abs(now-e.startedAt)>60000||e.showId!==await currentShow())return Response.json({error:'Stale show or event'},{status:409,headers});
 if(e.action==='state'){
  if(typeof e.playing!=='boolean')return Response.json({error:'Playback state required'},{status:400,headers});
  const refresh=await connectionRefreshState();
  let state=await playbackState();
  if((!state||state.eventId!==e.eventId||state.showId!==e.showId)&&refresh&&refresh.confirmedAt===null)state=await restorePlaybackForRefresh(e.eventId,e.showId,e.playing,refresh.requestedAt,now);
  if(!state||state.eventId!==e.eventId||state.showId!==e.showId)return Response.json({error:'Playback has changed'},{status:409,headers});
  await env.DB!.batch([
   env.DB!.prepare("UPDATE midibard_playback SET playing=?,updated_at=? WHERE id='owner' AND event_id=? AND show_id=?").bind(e.playing?1:0,now,e.eventId,e.showId),
   env.DB!.prepare("UPDATE midibard_connection SET last_seen=? WHERE id='owner'").bind(now),
   ...(refresh?[confirmConnectionRefreshStatement(refresh.requestedAt,e.eventId,e.showId,now)]:[]),
  ]);
  return Response.json({ok:true,matched:!!state.songId,announcement:e.playing?await sayAnnouncement(state,positionMs):null},{headers});
 }
 if(!e.file)return Response.json({error:'Filename required'},{status:400,headers});
 const existing=await env.DB!.prepare('SELECT song_id AS songId FROM midibard_events WHERE id=?').bind(e.eventId).first<{songId:string|null}>();
 if(existing){
  const refresh=await connectionRefreshState();
  let state=await playbackState();
  if(refresh&&refresh.confirmedAt===null){
   const restored=await restorePlaybackForRefresh(e.eventId,e.showId,e.playing!==false,refresh.requestedAt,now);
   if(restored){state=restored;await env.DB!.batch([
    env.DB!.prepare("UPDATE midibard_connection SET last_seen=? WHERE id='owner'").bind(now),
    confirmConnectionRefreshStatement(refresh.requestedAt,e.eventId,e.showId,now),
   ]);}
  }
  // A retry never completes newer requests or takes over a later song.
  return Response.json({ok:true,matched:!!existing.songId,announcement:state?.eventId===e.eventId&&livePlayback(state,e.showId)?await sayAnnouncement(state,positionMs):null},{headers});
 }
 const songs=await catalog();
 const alias=await env.DB!.prepare('SELECT song_id AS songId FROM midibard_aliases WHERE file_key=?').bind(fileKey(e.file)).first<{songId:string}>();
 const song=await fileIsIgnored(e.file)||await matchWasReset(e.file)?undefined:matchSong(e.file,songs,alias?.songId);
 const announcement=song?announcementText(song,await waitingForSong(song,songs,e.showId,now),await includeRequesterNamesInSay()):null;
 // Only a matched start can fill an absent length. Keep an owner's
 // saved timing, reject contradictory telemetry and round partial seconds up.
 const seconds=e.durationSeconds&&e.durationSeconds>=1&&e.durationSeconds<=86400&&e.durationSeconds>=(e.positionSeconds??0)&&!/\b(solo|duet|trio|quartet|quintet|sextet|septet)\b/i.test(e.file)?Math.ceil(e.durationSeconds):null;
 const statements=song?await playStatements(song,e.showId,now,e.eventId):[];
 const refresh=await connectionRefreshState();
 await env.DB!.batch([
  env.DB!.prepare("INSERT INTO midibard_playback (id,show_id,event_id,song_id,file_name,announcement,playing,updated_at) SELECT 'owner',?,?,?,?,?,1,? WHERE NOT EXISTS (SELECT 1 FROM midibard_events WHERE id=?) AND COALESCE((SELECT show_id FROM show_state WHERE id='current'),'initial')=? ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id,event_id=excluded.event_id,song_id=excluded.song_id,file_name=excluded.file_name,announcement=excluded.announcement,playing=1,updated_at=excluded.updated_at").bind(e.showId,e.eventId,song?.id||null,e.file,announcement,now,e.eventId,e.showId),
  ...(song?[automaticMatchStatement(e.file,song)]:[]),...statements,
  env.DB!.prepare("INSERT OR IGNORE INTO midibard_events (id,show_id,file_name,song_id,created_at) SELECT ?,?,?,?,? WHERE COALESCE((SELECT show_id FROM show_state WHERE id='current'),'initial')=?").bind(e.eventId,e.showId,e.file,song?.id||null,now,e.showId),
  ...(song&&!song.durationSeconds&&seconds?[env.DB!.prepare('INSERT OR IGNORE INTO song_durations(song_id,seconds,updated_at) SELECT song_id,?,? FROM midibard_events WHERE id=? AND show_id=? AND song_id=?').bind(seconds,now,e.eventId,e.showId,song.id)]:[]),
  env.DB!.prepare("UPDATE midibard_connection SET last_seen=?, last_file=?, last_match=? WHERE id='owner' AND EXISTS (SELECT 1 FROM midibard_playback WHERE event_id=? AND show_id=?)").bind(now,e.file,song?.title||null,e.eventId,e.showId),
  ...(refresh?[confirmConnectionRefreshStatement(refresh.requestedAt,e.eventId,e.showId,now)]:[]),
 ]);
 const saved=await playbackState();
 return Response.json({ok:true,matched:!!song,announcement:saved?.eventId===e.eventId&&livePlayback(saved,e.showId)?await sayAnnouncement(saved,positionMs):null},{headers});
}
