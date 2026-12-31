import {env} from 'cloudflare:workers';
import {playbackState,livePlayback,type Playback} from './playback';
import {fileKey} from './midibard';
import {areRequestsOpen} from './request-settings';
import {textPlayingLocation} from './playing-location';
import type {z} from 'zod';
import type {playbackEventSchema} from './midibard-event';

type Event=z.infer<typeof playbackEventSchema>;
type Telemetry={showId:string;eventId:string;positionSeconds:number|null;durationSeconds:number|null;location:string|null;updatedAt:number};
const seconds=(v:unknown,minimum:number)=>typeof v==='number'&&Number.isFinite(v)&&v>=minimum&&v<=86400?v:null;
export async function locationOptIn(){
 const row=await env.DB!.prepare("SELECT show_id AS value FROM show_state WHERE id='companion-location-opt-in'").first<{value:string}>();
 return row?.value==='on';
}
export async function shareCompanionLocation(){return await locationOptIn()&&await areRequestsOpen();}
export async function setLocationOptIn(enabled:boolean,hide=false){
 await env.DB!.batch([
  env.DB!.prepare("INSERT INTO show_state(id,show_id) VALUES('companion-location-opt-in',?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id").bind(enabled?'on':'off'),
  env.DB!.prepare("DELETE FROM show_state WHERE id='companion-telemetry'"),
  ...(hide?[env.DB!.prepare("DELETE FROM show_state WHERE id='playing-location'")]:[]),
 ]);
}
async function telemetry(){
 const row=await env.DB!.prepare("SELECT show_id AS value FROM show_state WHERE id='companion-telemetry'").first<{value:string}>();
 try{return JSON.parse(row?.value??'null') as Telemetry|null;}catch{return null;}
}
export async function liveCompanionTelemetry(state:Playback|null,showId:string){
 if(!state||!livePlayback(state,showId))return null;
 const t=await telemetry();
 return t&&t.eventId===state.eventId&&t.showId===showId&&t.updatedAt>=Date.now()-18000?t:null;
}
export async function companionLocation(){
 if(!await shareCompanionLocation())return null;
 const show=await env.DB!.prepare("SELECT show_id AS value FROM show_state WHERE id='current'").first<{value:string}>();
 const t=await liveCompanionTelemetry(await playbackState(),show?.value??'initial');
 return t?.location?textPlayingLocation(t.location):null;
}
// Only attach data to the accepted current playback, never to a stale retry.
export async function recordCompanionTelemetry(event:Event){
 if(event.positionSeconds===undefined&&event.durationSeconds===undefined&&event.location===undefined)return;
 const state=await playbackState();
 if(!state||state.showId!==event.showId||!event.file||fileKey(state.fileName)!==fileKey(event.file))return;
 if(state.eventId!==event.eventId){
  const claim=await env.DB!.prepare('SELECT api_event_id AS id FROM midibard_api_announcements WHERE companion_event_id=? AND show_id=?').bind(event.eventId,event.showId).first<{id:string}>();
  if(claim?.id!==state.eventId)return;
 }
 if(!event.playing||!livePlayback(state,event.showId))return;
 const position=seconds(event.positionSeconds,0);
 const measured=seconds(event.durationSeconds,1);
 const duration=measured!==null&&measured>=(position??0)?measured:null;
 const raw=typeof event.location==='string'?event.location.trim():'';
 // Only publish a matched, currently playing arrangement; casual unmatched files stay private.
 const performanceArrangement=!!state.songId&&!/\b(solo|duet|trio|quartet|quintet|sextet|septet)\b/i.test(state.fileName);
 const location=performanceArrangement&&raw.length<=120&&!/[\u0000-\u001f\u007f]/.test(raw)&&await shareCompanionLocation()?raw||null:null;
 const t:Telemetry={showId:state.showId,eventId:state.eventId,positionSeconds:position===null?null:Math.min(position,duration??86400),durationSeconds:duration,location,updatedAt:Date.now()};
 const guard="EXISTS (SELECT 1 FROM midibard_playback WHERE id='owner' AND event_id=? AND show_id=? AND playing=1) AND COALESCE((SELECT show_id FROM show_state WHERE id='current'),'initial')=?";
 const args=[state.eventId,state.showId,state.showId];
 await env.DB!.batch([
  env.DB!.prepare("INSERT INTO show_state(id,show_id) SELECT 'companion-telemetry',? WHERE "+guard+" ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id").bind(JSON.stringify(t),...args),
  // Do not overwrite manually imported or edited durations or learn smaller arrangements.
  ...(performanceArrangement&&duration!==null?[
   env.DB!.prepare("INSERT OR IGNORE INTO song_durations(song_id,seconds,updated_at) SELECT ?,?,? WHERE "+guard).bind(state.songId,Math.ceil(duration),Date.now(),...args)
  ]:[]),
 ]);
}
