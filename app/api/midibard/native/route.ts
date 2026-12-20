import {recordApiDiagnostic} from '../../../../lib/connection-diagnostics';
import {env} from 'cloudflare:workers';
import {z} from 'zod';
import {isOwner,sameOrigin,privateHeaders as headers} from '../../../../lib/owner';
import {apiConnectionSchema,apiStatusSchema,apiLoadPlaybackSchema,readApiPlaylist,apiPlaylistsSchema,apiLocationSchema,callMidiBard,MidiBardApiError,apiPlaybackTransition,type ApiPlaybackMemory,type ApiStatus} from '../../../../lib/midibard-api';
import {planApiLengths} from '../../../../lib/midibard-api-lengths';
import {catalog} from '../../../../lib/catalog';
import {syncTables} from '../../../../lib/midibard';
import {currentShow} from '../../../../lib/show';
import {acceptPlaybackEvent} from '../../../../lib/midibard-event';
import {renewApiConnection} from '../../../../lib/midibard-api-health';

export const dynamic='force-dynamic';
const schema=z.object({
 connection:apiConnectionSchema,
 action:z.enum(['connect','status','playlists','playlist','import-lengths','load-song','play','pause','stop','previous','next','ready-check','location']),
 playlistId:z.number().int().positive().optional(),songId:z.number().int().positive().optional(),playbackId:z.string().uuid().optional(),
});
async function memory(){return env.DB!.prepare("SELECT source,remote_id AS remoteId,event_id AS eventId,state,position_ms AS positionMs,show_id AS showId,active FROM midibard_api_playback WHERE id='owner'").first<ApiPlaybackMemory>();}
async function saveMemory(value:ApiPlaybackMemory,activate=false){
 // Only an explicit Connect can select API mode. An in-flight status poll
 // must not undo a companion refresh or a handoff that just happened.
 await env.DB!.prepare("INSERT INTO midibard_api_playback (id,source,remote_id,event_id,state,position_ms,show_id,active) VALUES ('owner',?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET source=excluded.source,remote_id=excluded.remote_id,event_id=excluded.event_id,state=excluded.state,position_ms=excluded.position_ms,show_id=excluded.show_id,active=CASE WHEN ?=1 THEN excluded.active ELSE midibard_api_playback.active END").bind(value.source,value.remoteId,value.eventId,value.state,value.positionMs,value.showId,value.active,activate?1:0).run();
}
function requireApiConnection(value:ApiPlaybackMemory|null,source:string){
 if(!value?.active||value.source!==source)throw new MidiBardApiError('API updates have returned to your paired companion. Your saved API details are kept; use Connect API if you want to switch back.',409,'API_INACTIVE');
}
export async function GET(){
 if(!await isOwner())return Response.json({error:'Owner access required'},{status:403,headers});
 await syncTables();
 return Response.json({active:!!(await memory())?.active},{headers});
}
async function synchronize(status:ApiStatus,source:string,baseline=false){
 const showId=await currentShow(),previous=await memory(),current=status.playback.nowPlaying;
 if(!baseline)requireApiConnection(previous,source);
 if(baseline||!previous||previous.showId!==showId){
  await saveMemory({source,remoteId:current?.playbackId||null,eventId:null,state:status.playback.state,positionMs:current?.positionMs||0,showId,active:1},baseline);
  await env.DB!.prepare("UPDATE midibard_playback SET playing=0 WHERE id='owner'").run();
  return;
 }
 const change=apiPlaybackTransition(previous,status);
 let eventId=previous.eventId;
 if(change.newStart){
  // Stable across retries and two open owner tabs observing the same start.
  const start=previous.remoteId!==current!.playbackId||!previous.eventId?'first':String(status.latestEventSequence);
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode([source,showId,current!.playbackId,start].join('|'))));
  hash[6]=(hash[6]&15)|64;hash[8]=(hash[8]&63)|128;
  const hex=Array.from(hash.slice(0,16),x=>x.toString(16).padStart(2,'0')).join('');
  eventId=[hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
 }
 if(change.send&&eventId){
  const accepted=await acceptPlaybackEvent({action:change.newStart?'start':'state',eventId,showId,file:current!.fileName,playing:change.playing,startedAt:Date.now()});
  if(!accepted.ok)throw new MidiBardApiError('The show changed. Refresh the owner page and reconnect.',409);
 }else if(previous.eventId&&(previous.remoteId!==current?.playbackId||!change.playing)){
  await acceptPlaybackEvent({action:'state',eventId:previous.eventId,showId,playing:false,startedAt:Date.now()});
 }
 await saveMemory({source,remoteId:current?.playbackId||null,eventId:change.newStart||previous.remoteId===current?.playbackId?eventId:null,state:status.playback.state,positionMs:current?.positionMs||0,showId,active:1});
}
export async function POST(request:Request){
 if(!await isOwner()||!sameOrigin(request))return Response.json({error:'Owner access required'},{status:403,headers});
 if(Number(request.headers.get('content-length')||0)>8192)return Response.json({error:'Request too large'},{status:413,headers});
 let raw;try{raw=await request.json();}catch{return Response.json({error:'Invalid API request'},{status:400,headers});}
 await syncTables();
 if(z.object({action:z.literal('disconnect')}).safeParse(raw).success){
  await env.DB!.batch([env.DB!.prepare("UPDATE midibard_api_playback SET active=0 WHERE id='owner'"),env.DB!.prepare("UPDATE midibard_playback SET playing=0 WHERE id='owner'")]);
  return Response.json({ok:true},{headers});
 }
 const parsed=schema.safeParse(raw);
 if(!parsed.success)return Response.json({error:parsed.error.issues[0]?.message||'Invalid API request'},{status:400,headers});
 const {connection,action,playlistId,songId,playbackId}=parsed.data;
 try{
  if(['status','play','pause','stop','previous','next','ready-check','load-song'].includes(action))requireApiConnection(await memory(),new URL(connection.url).origin);
  if(action==='location'){
   const data=apiLocationSchema.parse(await callMidiBard(connection,'/api/v1/requests'));
   return Response.json({location:data.settings.performanceLocation||null},{headers});
  }
  if(action==='connect'||action==='status'){
   const status=apiStatusSchema.parse(await callMidiBard(connection,'/api/v1/status'));
   const previous=await memory();
   await synchronize(status,new URL(connection.url).origin,action==='connect');
   // A tunnel may return successful but frozen playback snapshots. Do not
   // renew API ownership indefinitely while the reported song clock stalls.
   const current=status.playback.nowPlaying;
   if(action==='connect'||status.playback.state!=='playing'||!current||previous?.remoteId!==current.playbackId||previous.positionMs!==current.positionMs||previous.state!=='playing')await renewApiConnection();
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
  return Response.json({error:message,...(error instanceof MidiBardApiError&&error.code?{code:error.code}:{})},{status:error instanceof MidiBardApiError?error.status:502,headers});
 }
}
