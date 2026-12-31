import { env } from 'cloudflare:workers';
import { z } from 'zod';
import { syncTables,hashToken,fileKey,playStatements,matchSong,automaticMatchStatement,connectionRefreshState } from '../../../../lib/midibard';
import { catalog } from '../../../../lib/catalog';
import { matchingPlaybackStatements } from '../../../../lib/playback';
import { currentShow,songKey } from '../../../../lib/show';
import { isOwner,sameOrigin,privateHeaders as headers } from '../../../../lib/owner';
export const dynamic='force-dynamic';
type DetectedEvent={id:string;file:string;createdAt:number};
async function unmatchedForShow(showId:string){
 return (await env.DB!.prepare('SELECT id,file_name AS file,created_at AS createdAt FROM midibard_events WHERE song_id IS NULL AND show_id=? ORDER BY created_at DESC,rowid DESC').bind(showId).all<DetectedEvent>()).results;
}

// Unlink only the current show's affected performances. Recover requests covered
// by another play at its actual time, and reopen those with no replacement.
async function resetPlayStatements(showId:string,songId:string,affected:DetectedEvent[]){
 if(!affected.length)return [];
 const songs=await catalog({includeRemoved:true}),song=songs.find(s=>s.id===songId);
 const ids=song?songs.filter(s=>songKey(s)===songKey(song)).map(s=>s.id):[songId];
 const slots=ids.map(()=>'?').join(','),events=affected.map(e=>e.id),marks=events.map(()=>'?').join(',');
 const plays=`SELECT created_at AS ts FROM midibard_events WHERE show_id=? AND song_id IN (${slots})
  UNION ALL SELECT created_at FROM show_manual_plays WHERE show_id=? AND song_id IN (${slots})`;
 const args=[showId,...ids,showId,...ids];
 return [
  env.DB!.prepare(`UPDATE midibard_events SET song_id=NULL WHERE show_id=? AND song_id=? AND id IN (${marks})`).bind(showId,songId,...events),
  env.DB!.prepare(`UPDATE midibard_connection SET last_match=NULL WHERE id='owner' AND EXISTS
   (SELECT 1 FROM midibard_playback WHERE id='owner' AND show_id=? AND event_id IN (${marks}))`).bind(showId,...events),
  env.DB!.prepare(`UPDATE midibard_playback SET song_id=NULL,announcement=NULL WHERE show_id=? AND event_id IN (${marks})`).bind(showId,...events),
  env.DB!.prepare(`UPDATE listener_requests SET played_at=(SELECT MIN(ts) FROM (${plays}) WHERE ts>=listener_requests.created_at)
   WHERE show_id=? AND song_id IN (${slots}) AND played_at IN (${marks})`).bind(...args,showId,...ids,...affected.map(e=>e.createdAt)),
  // Keep real plays, older history and all previously earned listener credit.
  env.DB!.prepare(`DELETE FROM show_plays WHERE show_id=? AND song_id IN (${slots}) AND id=show_id||':'||song_id
   AND NOT EXISTS (${plays})
   AND NOT EXISTS (SELECT 1 FROM listener_requests WHERE show_id=? AND song_id IN (${slots}) AND played_at IS NOT NULL)`).bind(showId,...ids,...args,showId,...ids),
 ];
}
export async function GET(){
 if(!await isOwner())return Response.json({error:'Owner required'},{status:403,headers});
 await syncTables();
 const showId=await currentShow();
 const unmatchedEvents=await unmatchedForShow(showId);
 const songs=await catalog();
 const readAliases=async()=>(await env.DB!.prepare('SELECT file_key AS fileKey,song_id AS songId FROM midibard_aliases ORDER BY file_key').all<{fileKey:string;songId:string}>()).results;
 let aliases=await readAliases();
 const {results:files}=await env.DB!.prepare('SELECT DISTINCT file_name AS file FROM midibard_events').all<{file:string}>();
 const {results:resets}=await env.DB!.prepare('SELECT file_key AS fileKey FROM midibard_match_resets').all<{fileKey:string}>();
 const resetKeys=new Set(resets.map(r=>r.fileKey));
 const {results:ignored}=await env.DB!.prepare('SELECT file_key AS fileKey,file_name AS file FROM midibard_ignored_files ORDER BY file_name').all<{fileKey:string;file:string}>();
 const ignoredKeys=new Set(ignored.map(r=>r.fileKey));
 const knownKeys=new Set([...aliases.map(a=>a.fileKey),...resetKeys,...ignoredKeys]);
 const recovered=[];
 // Recover clear historical filenames without changing played labels or owner choices.
 for(const event of files){
  const key=fileKey(event.file);
  if(knownKeys.has(key))continue;
  const song=matchSong(event.file,songs);
  if(song){recovered.push(automaticMatchStatement(event.file,song));knownKeys.add(key);}
 }
 for(let i=0;i<recovered.length;i+=50)await env.DB!.batch(recovered.slice(i,i+50));
 if(recovered.length)aliases=await readAliases();
 const savedByFile=new Map(aliases.map(a=>[a.fileKey,a.songId]));
 const stillUnmatched=[];
 for(const event of unmatchedEvents){
  const key=fileKey(event.file);
  if(ignoredKeys.has(key))continue;
  const song=resetKeys.has(key)?undefined:matchSong(event.file,songs,savedByFile.get(key));
  if(song){
   await env.DB!.batch([
    ...await matchingPlaybackStatements(song,songs,event.id,showId,event.createdAt),
    ...await playStatements(song,showId,event.createdAt),
    env.DB!.prepare('UPDATE midibard_events SET song_id=? WHERE id=? AND show_id=? AND song_id IS NULL').bind(song.id,event.id,showId),
    env.DB!.prepare("UPDATE midibard_connection SET last_match=? WHERE id='owner' AND last_file=?").bind(song.title,event.file),
   ]);
  }else stillUnmatched.push(event);
 }
 const unmatched=[...new Map(stillUnmatched.map(e=>[fileKey(e.file),{id:e.id,file:e.file}])).values()].slice(0,30);
 const matches=aliases.filter(a=>!ignoredKeys.has(a.fileKey)).map(a=>({...a,file:files.find(e=>fileKey(e.file)===a.fileKey)?.file||a.fileKey}));
 const matchedKeys=new Set(matches.flatMap(a=>{const song=songs.find(s=>s.id===a.songId);return song?[songKey(song)]:[];}));
 const matchedSongCount=songs.filter(s=>matchedKeys.has(songKey(s))).length;
 const connection=await env.DB!.prepare("SELECT token_hash IS NOT NULL AS paired,last_seen AS lastSeen,last_file AS lastFile,last_match AS lastMatch FROM midibard_connection WHERE id='owner'").first<{paired:number;lastSeen:number|null;lastFile:string|null;lastMatch:string|null}>();
 return Response.json({connection:connection?{...connection,lastIgnored:!!connection.lastFile&&ignoredKeys.has(fileKey(connection.lastFile)),refresh:await connectionRefreshState()}:null,unmatched,matches,ignored,matchedSongCount},{headers});
}
export async function POST(request:Request){
 if(!await isOwner()||!sameOrigin(request))return Response.json({error:'Owner required'},{status:403,headers});
 await syncTables();
 let raw;try{raw=await request.json();}catch{return Response.json({error:'Invalid request'},{status:400,headers});}
 if(z.object({action:z.literal('pair')}).safeParse(raw).success){
  const token=Array.from(crypto.getRandomValues(new Uint8Array(32))).map(n=>n.toString(16).padStart(2,'0')).join('');
  await env.DB!.batch([
   env.DB!.prepare("INSERT INTO midibard_connection (id,token_hash) VALUES ('owner',?) ON CONFLICT(id) DO UPDATE SET token_hash=excluded.token_hash,last_seen=NULL,last_file=NULL,last_match=NULL").bind(await hashToken(token)),
   env.DB!.prepare("DELETE FROM midibard_companion_health WHERE id='owner'"),
   env.DB!.prepare("DELETE FROM midibard_connection_refresh WHERE id='owner'"),
  ]);
  return Response.json({token},{headers});
 }
 if(z.object({action:z.literal('refresh')}).safeParse(raw).success){
  const connection=await env.DB!.prepare("SELECT token_hash AS tokenHash FROM midibard_connection WHERE id='owner'").first<{tokenHash:string|null}>();
  if(!connection?.tokenHash)return Response.json({error:'Connect SongbookSync with a key first.'},{status:409,headers});
  const previous=await connectionRefreshState();
  const requestedAt=Math.max(Date.now(),(previous?.requestedAt||0)+1);
  await env.DB!.batch([
   env.DB!.prepare("INSERT INTO midibard_connection_refresh (id,requested_at,confirmed_at) VALUES ('owner',?,NULL) ON CONFLICT(id) DO UPDATE SET requested_at=excluded.requested_at,confirmed_at=NULL").bind(requestedAt),
   env.DB!.prepare("UPDATE midibard_api_playback SET active=0 WHERE id='owner'"),
   env.DB!.prepare("UPDATE midibard_playback SET playing=0,updated_at=0 WHERE id='owner'"),
  ]);
  return Response.json({ok:true},{headers});
 }
 if(z.object({action:z.literal('disconnect')}).safeParse(raw).success){
  await env.DB!.batch([
   env.DB!.prepare("UPDATE midibard_connection SET token_hash=NULL WHERE id='owner'"),
   env.DB!.prepare("UPDATE midibard_playback SET playing=0 WHERE id='owner' AND NOT EXISTS (SELECT 1 FROM midibard_api_playback WHERE id='owner' AND active=1)"),
   env.DB!.prepare("DELETE FROM midibard_companion_health WHERE id='owner'"),
   env.DB!.prepare("DELETE FROM midibard_connection_refresh WHERE id='owner'"),
  ]);
  return Response.json({ok:true},{headers});
 }
 const ignore=z.object({action:z.literal('ignore'),id:z.string().uuid()}).safeParse(raw);
 if(ignore.success){
  const event=await env.DB!.prepare('SELECT file_name AS file FROM midibard_events WHERE id=? AND show_id=? AND song_id IS NULL').bind(ignore.data.id,await currentShow()).first<{file:string}>();
  if(!event)return Response.json({error:'Unmatched song not found. Refresh and try again.'},{status:404,headers});
  const key=fileKey(event.file);
  await env.DB!.batch([
   env.DB!.prepare('INSERT INTO midibard_ignored_files (file_key,file_name) VALUES (?,?) ON CONFLICT(file_key) DO UPDATE SET file_name=excluded.file_name').bind(key,event.file),
   env.DB!.prepare('DELETE FROM midibard_aliases WHERE file_key=?').bind(key),
   env.DB!.prepare('DELETE FROM midibard_match_resets WHERE file_key=?').bind(key),
  ]);
  return Response.json({ok:true},{headers});
 }
 const restore=z.object({action:z.literal('restore-ignored'),fileKey:z.string().min(1).max(1000)}).safeParse(raw);
 if(restore.success){
  const ignored=await env.DB!.prepare('SELECT file_key FROM midibard_ignored_files WHERE file_key=?').bind(restore.data.fileKey).first();
  if(!ignored)return Response.json({error:'Ignored song not found'},{status:404,headers});
  await env.DB!.batch([
   env.DB!.prepare('INSERT OR IGNORE INTO midibard_match_resets (file_key) VALUES (?)').bind(restore.data.fileKey),
   env.DB!.prepare('DELETE FROM midibard_ignored_files WHERE file_key=?').bind(restore.data.fileKey),
  ]);
  return Response.json({ok:true},{headers});
 }
 const reset=z.object({action:z.literal('reset-match'),fileKey:z.string().min(1).max(1000)}).safeParse(raw);
 if(reset.success){
  const mapping=await env.DB!.prepare('SELECT song_id AS songId FROM midibard_aliases WHERE file_key=?').bind(reset.data.fileKey).first<{songId:string}>();
  if(!mapping)return Response.json({error:'Saved match not found'},{status:404,headers});
  const showId=await currentShow();
  const {results:events}=await env.DB!.prepare('SELECT id,file_name AS file,created_at AS createdAt FROM midibard_events WHERE song_id=? AND show_id=?').bind(mapping.songId,showId).all<DetectedEvent>();
  const affected=events.filter(e=>fileKey(e.file)===reset.data.fileKey);
  await env.DB!.batch([
   env.DB!.prepare('INSERT OR IGNORE INTO midibard_match_resets (file_key) VALUES (?)').bind(reset.data.fileKey),
   env.DB!.prepare('DELETE FROM midibard_aliases WHERE file_key=?').bind(reset.data.fileKey),
   ...await resetPlayStatements(showId,mapping.songId,affected),
  ]);
  return Response.json({ok:true},{headers});
 }
 const parsed=z.object({action:z.literal('match'),id:z.string().uuid(),songId:z.string().max(100)}).safeParse(raw);
 if(!parsed.success)return Response.json({error:'Invalid request'},{status:400,headers});
 const showId=await currentShow(),songs=await catalog();
 const event=await env.DB!.prepare('SELECT file_name AS file,song_id AS songId FROM midibard_events WHERE id=? AND show_id=?').bind(parsed.data.id,showId).first<{file:string;songId:string|null}>();
 const song=songs.find(s=>s.id===parsed.data.songId);
 if(!song||!event)return Response.json({error:'Song or event not found'},{status:404,headers});
 if(event.songId===song.id)return Response.json({ok:true},{headers});
 const matches=(await unmatchedForShow(showId)).filter(e=>fileKey(e.file)===fileKey(event.file));
 if(!matches.some(e=>e.id===parsed.data.id))return Response.json({error:'Match changed. Refresh and reset the saved match first.'},{status:409,headers});
 // A delayed correction must not consume requests placed after the last performance.
 const latest=matches[0];
 await env.DB!.batch([
  env.DB!.prepare('DELETE FROM midibard_ignored_files WHERE file_key=?').bind(fileKey(event.file)),
  env.DB!.prepare('DELETE FROM midibard_match_resets WHERE file_key=?').bind(fileKey(event.file)),
  env.DB!.prepare('INSERT INTO midibard_aliases (file_key,song_id) VALUES (?,?) ON CONFLICT(file_key) DO UPDATE SET song_id=excluded.song_id').bind(fileKey(event.file),song.id),
  ...await matchingPlaybackStatements(song,songs,latest.id,showId,latest.createdAt),
  ...await playStatements(song,showId,latest.createdAt),
  ...matches.map(e=>env.DB!.prepare('UPDATE midibard_events SET song_id=? WHERE id=? AND show_id=? AND song_id IS NULL').bind(song.id,e.id,showId)),
  env.DB!.prepare("UPDATE midibard_connection SET last_match=? WHERE id='owner' AND last_file=?").bind(song.title,latest.file),
 ]);
 return Response.json({ok:true},{headers});
}
