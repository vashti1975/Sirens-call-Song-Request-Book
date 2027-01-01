import {recordApiDiagnostic} from '../../../../lib/connection-diagnostics';
import {env} from 'cloudflare:workers';
import {z} from 'zod';
import {isOwner,sameOrigin,privateHeaders as headers} from '../../../../lib/owner';
import {apiConnectionSchema,apiStatusSchema,apiLoadPlaybackSchema,readApiPlaylist,apiPlaylistsSchema,apiLocationSchema,callMidiBard,MidiBardApiError,apiPlaybackTransition,type ApiPlaybackMemory,type ApiStatus} from '../../../../lib/midibard-api';
import {planApiLengths} from '../../../../lib/midibard-api-lengths';
import {catalog} from '../../../../lib/catalog';
import {fileKey,syncTables} from '../../../../lib/midibard';
import {currentShow} from '../../../../lib/show';
import {acceptPlaybackEvent} from '../../../../lib/midibard-event';
import {livePlayback,playbackState} from '../../../../lib/playback';
import {renewApiConnection} from '../../../../lib/midibard-api-health';

export const dynamic='force-dynamic';
const schema=z.object({
 connection:apiConnectionSchema,
 action:z.enum(['connect','status','playlists','playlist','import-lengths','load-song','play','pause','stop','previous','next','ready-check','location']),
 playlistId:z.number().int().positive().optional(),songId:z.number().int().positive().optional(),playbackId:z.string().uuid().optional(),
});
// A connection can begin during a song, before any performance belongs to
// this session. Keep its normalized track key separate from recorded plays.
type Memory=ApiPlaybackMemory & {connectionId:string|null;baselineFile:string|null};
const baselineKey='midibard-api-baseline';
async function memory(){
 return env.DB!.prepare(`SELECT p.source,p.remote_id AS remoteId,p.event_id AS eventId,p.state,
  p.position_ms AS positionMs,p.show_id AS showId,p.active,b.file_name AS fileName,
  json_extract(s.show_id,'$.id') AS connectionId,
  CASE WHEN p.event_id IS NULL THEN json_extract(s.show_id,'$.file') END AS baselineFile
  FROM midibard_api_playback p LEFT JOIN midibard_playback b
   ON b.id=p.id AND b.event_id=p.event_id AND b.show_id=p.show_id
  LEFT JOIN show_state s ON s.id=? WHERE p.id='owner'`).bind(baselineKey).first<Memory>();
}
async function saveMemory(value:ApiPlaybackMemory,baseline?:{activate:boolean;file:string|null}){
 // Only an explicit Connect can select API mode. An in-flight status poll
 // must not undo a companion refresh or a handoff that just happened.
 const db=env.DB!;
 const write=db.prepare("INSERT INTO midibard_api_playback (id,source,remote_id,event_id,state,position_ms,show_id,active) VALUES ('owner',?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET source=excluded.source,remote_id=excluded.remote_id,event_id=excluded.event_id,state=excluded.state,position_ms=excluded.position_ms,show_id=excluded.show_id,active=CASE WHEN ?=1 THEN excluded.active ELSE midibard_api_playback.active END").bind(value.source,value.remoteId,value.eventId,value.state,value.positionMs,value.showId,value.active,baseline?.activate?1:0);
 if(!baseline){await write.run();return;}
 // Publish a new connection ID atomically with its baseline. Parallel polls
 // see the same ID, whereas a reconnect never reuses the first start key.
 await db.batch([write,db.prepare(`INSERT INTO show_state(id,show_id) VALUES(?,?)
  ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id`).bind(
   baselineKey,JSON.stringify({id:crypto.randomUUID(),file:baseline.file}))]);
}
function requireApiConnection(value:ApiPlaybackMemory|null,source:string){
 if(!value?.active||value.source!==source)throw new MidiBardApiError('API updates have returned to your paired companion. Your saved API details are kept; use Connect API if you want to switch back.',409,'API_INACTIVE');
}
export async function GET(){
 if(!await isOwner())return Response.json({error:'Owner access required'},{status:403,headers});
 await syncTables();
 return Response.json({active:!!(await memory())?.active},{headers});
}
async function synchronize(status:ApiStatus,source:string,previous:Memory|null,baseline=false){
 const showId=await currentShow(),current=status.playback.nowPlaying;
 // An already loaded player can retain its ID while advancing to a new
 // file. A five-second poll can easily miss the first three seconds.
 const previousFile=previous?.fileName?fileKey(previous.fileName):previous?.baselineFile;
 const fileChanged=!!(current&&previousFile&&previousFile!==fileKey(current.fileName));
 const transition=previous?apiPlaybackTransition(previous,status,fileChanged):null;
 // An incomplete snapshot supplies no evidence of either a stop or progress.
 // Keep the previous identity but let the paired companion take over on timeout.
 if(!baseline&&status.playback.state==='playing'&&!current)return false;
 // Resetting a show may happen between two status polls. Carry over an
 // already-running track silently, but keep a new start in the new show.
 if(baseline||!previous||(previous.showId!==showId&&!transition?.newStart)){
  // A companion heartbeat may run while Connect is saving its baseline.
  // Publish the new lease before selecting the API so it cannot look stale.
  if(baseline)await renewApiConnection(true);
  // A fresh connection to an unknown song is silent. Reconnecting to the
  // same in-progress API performance must retain the original delivery claim
  // and event instead of blanking Now Playing until the next song starts.
  let eventId:string|null=null;
  if(baseline&&current&&['playing','paused'].includes(status.playback.state)){
   const state=await playbackState();
   if(state&&state.showId===showId&&fileKey(current.fileName)&&fileKey(current.fileName)===fileKey(state.fileName)){
    if(previous?.eventId===state.eventId&&previous.source===source&&previous.showId===showId
     &&current.playbackId===previous.remoteId&&['playing','paused'].includes(previous.state)
     &&!apiPlaybackTransition(previous,status).newStart){
     eventId=state.eventId;
    }else if(!previous?.active&&previous?.eventId!==state.eventId&&livePlayback(state,showId)&&status.playback.state==='playing'){
     // A live companion already recorded this file. Keep its delivery
     // identity so switching modes cannot claim a second play or /say.
     eventId=state.eventId;
     await env.DB!.prepare('INSERT OR IGNORE INTO midibard_api_announcements(api_event_id,companion_event_id,show_id,created_at) VALUES(?,?,?,?)').bind(eventId,eventId,showId,Date.now()).run();
    }
   }
  }
  await saveMemory({source,remoteId:current?.playbackId||null,eventId,state:status.playback.state,positionMs:current?.positionMs||0,showId,active:1},
   {activate:baseline,file:current&&!eventId?fileKey(current.fileName):null});
  if(eventId){
   await env.DB!.prepare("UPDATE midibard_playback SET playing=?,updated_at=? WHERE id='owner' AND event_id=? AND show_id=?").bind(status.playback.state==='playing'?1:0,Date.now(),eventId,showId).run();
  }else await env.DB!.prepare("UPDATE midibard_playback SET playing=0 WHERE id='owner'").run();
  return true;
 }
 const change=transition!;
 // A stuck clock must not keep Now Playing alive through repeated reads.
 // The normal playback lease will expire unless progress resumes.
 if(change.playing&&!change.newStart&&current&&previous.state==='playing'&&previous.positionMs===current.positionMs)return false;
 let eventId=previous.eventId;
 if(change.newStart){
  // Anchor each start to its predecessor. Reusing an earlier player's ID
  // after a different song is a replay, while retries and parallel tabs
  // observing the same transition still derive exactly one event.
  const start=previous.eventId||previous.connectionId||'first';
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode([source,showId,current!.playbackId,start].join('|'))));
  hash[6]=(hash[6]&15)|64;hash[8]=(hash[8]&63)|128;
  const hex=Array.from(hash.slice(0,16),x=>x.toString(16).padStart(2,'0')).join('');
  eventId=[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
 }
 if(change.send&&eventId){
  const accepted=await acceptPlaybackEvent({action:change.newStart?'start':'state',eventId,showId,file:current!.fileName,playing:change.playing,startedAt:Date.now(),positionSeconds:current!.positionMs/1000,durationSeconds:current!.durationMs/1000});
  if(!accepted.ok)throw new MidiBardApiError('The show changed. Refresh the owner page and reconnect.',409);
 }else if(previous.eventId&&previous.state==='playing'&&(previous.remoteId!==current?.playbackId||!change.playing)){
  await acceptPlaybackEvent({action:'state',eventId:previous.eventId,showId,playing:false,startedAt:Date.now()});
 }
 // Empty pauses and preloading the next song do not start it. Keep the
 // preceding performance ID until a real new start or a fresh connection.
 // A different player can already be loaded in the paused state. Saving
 // its ID now would hide the first playing snapshot and leave it queued.
 const retain=!current||['idle','completed','ready'].includes(status.playback.state)||
  (status.playback.state==='paused'&&current.playbackId!==previous.remoteId);
 const remoteId=retain?previous.remoteId:current.playbackId;
 const positionMs=retain?previous.positionMs:current.positionMs;
 await saveMemory({source,remoteId,eventId:change.newStart||previous.remoteId===remoteId?eventId:null,state:status.playback.state,positionMs,showId,active:1});
 return true;
}
export async function POST(request:Request){
 if(!await isOwner()||!sameOrigin(request))return Response.json({error:'Owner access required'},{status:403,headers});
 if(Number(request.headers.get('content-length')||0)>8192)return Response.json({error:'Request too large'},{status:413,headers});
 let raw;try{raw=await request.json();}catch{return Response.json({error:'Invalid API request'},{status:400,headers});}
 await syncTables();
 if(z.object({action:z.literal('disconnect')}).safeParse(raw).success){
  await env.DB!.batch([
   env.DB!.prepare("UPDATE midibard_playback SET playing=0 WHERE id='owner' AND EXISTS (SELECT 1 FROM midibard_api_playback WHERE id='owner' AND active=1 AND event_id=midibard_playback.event_id)"),
   env.DB!.prepare("UPDATE midibard_api_playback SET active=0 WHERE id='owner'"),
  ]);
  return Response.json({ok:true},{headers});
 }
 const parsed=schema.safeParse(raw);
 if(!parsed.success)return Response.json({error:parsed.error.issues[0]?.message||'Invalid API request'},{status:400,headers});
 const {connection,action,playlistId,songId,playbackId}=parsed.data;
 try{
  const source=new URL(connection.url).origin;
  const before=action==='status'?await memory():null;
  if(action==='status')requireApiConnection(before,source);
  if(['play','pause','stop','previous','next','ready-check','load-song'].includes(action))requireApiConnection(await memory(),source);
  if(action==='location'){
   const data=apiLocationSchema.parse(await callMidiBard(connection,'/api/v1/requests'));
   return Response.json({location:data.settings.performanceLocation||null},{headers});
  }
  if(action==='connect'||action==='status'){
   const status=apiStatusSchema.parse(await callMidiBard(connection,'/api/v1/status'));
   const previous=await memory();
   if(action==='status'){
    requireApiConnection(previous,source);
    // Another owner tab can finish its poll first. Never apply a delayed
    // snapshot over the performance that advanced while this read was away.
    if(before?.connectionId!==previous?.connectionId||before?.eventId!==previous?.eventId||before?.remoteId!==previous?.remoteId||before?.showId!==previous?.showId||before?.state!==previous?.state||before?.positionMs!==previous?.positionMs)return Response.json(status,{headers});
   }
   const advanced=await synchronize(status,source,previous,action==='connect');
   if(action==='status'&&advanced)await renewApiConnection(previous?.state==='idle'&&status.playback.state!=='idle');
   return Response.json(status,{headers});
  }
  if(action==='playlists')return Response.json(apiPlaylistsSchema.parse(await callMidiBard(connection,'/api/v1/playlists')),{headers});
  if(action==='playlist'||action==='import-lengths'){
   const playlist=readApiPlaylist(await callMidiBard(connection,'/api/v1/playlist'+(playlistId?'?playlistId='+playlistId:'')));
   if(action==='playlist')return Response.json(playlist,{headers});
   const songs=await catalog();
   const {results:aliases}=await env.DB!.prepare('SELECT file_key AS fileKey,song_id AS songId FROM midibard_aliases').all<{fileKey:string;songId:string}>();
   const {results:blocked}=await env.DB!.prepare('SELECT file_key AS fileKey FROM midibard_match_resets UNION SELECT file_key AS fileKey FROM midibard_ignored_files').all<{fileKey:string}>();
   const plan=planApiLengths(playlist,songs,new Map(aliases.map(a=>[a.fileKey,a.songId])),new Set(blocked.map(a=>a.fileKey)));
   for(let i=0;i<plan.updates.length;i+=50)await env.DB!.batch(plan.updates.slice(i,i+50).map(update=>env.DB!.prepare('INSERT INTO song_durations(song_id,seconds,updated_at) VALUES(?,?,?) ON CONFLICT(song_id) DO UPDATE SET seconds=MAX(song_durations.seconds,excluded.seconds),updated_at=excluded.updated_at').bind(update.songId,update.seconds,Date.now())));
   return Response.json({matched:plan.matched,issues:plan.issues,playlist:playlist.name},{headers});
  }
  if(action==='load-song'){
   if(!playlistId||!songId)throw new MidiBardApiError('Choose a playlist song first.',400);
   return Response.json(apiLoadPlaybackSchema.parse(await callMidiBard(connection,'/api/v1/playback/load-song',{playlistId,songId,play:true})),{headers});
  }
  if(!playbackId)throw new MidiBardApiError('Load a song in MidiBard first.',400);
  await callMidiBard(connection,action==='ready-check'?'/api/v1/ensemble/ready-check':'/api/v1/playback/'+action,{playbackId});
  return Response.json({ok:true},{headers});
 }catch(error){
  if(action==='connect'||action==='status')await recordApiDiagnostic(error instanceof MidiBardApiError?error:{}).catch(()=>{});
  const message=error instanceof MidiBardApiError?error.message:'MidiBard returned an unexpected response. Update MidiBard2 Alpha and try again.';
  // Distinguish an upstream credential failure from the owner's site session.
  if(error instanceof MidiBardApiError&&error.status===401)return Response.json({error:message,code:'TOKEN_REJECTED'},{status:401,headers});
  return Response.json({error:message,...(error instanceof MidiBardApiError&&error.code?{code:error.code}:{})},{status:error instanceof MidiBardApiError?error.status:502,headers});
 }
}
