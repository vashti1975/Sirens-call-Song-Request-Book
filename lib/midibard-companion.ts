import {env} from 'cloudflare:workers';
import type {z} from 'zod';
import {acceptPlaybackEvent,playbackEventSchema} from './midibard-event';
import {playbackState} from './playback';

import {fileKey} from './midibard';

// The API and companion can differ in extension, punctuation and Unicode normalization.
// Keep band-size and arrangement words intact; never match on title alone.
const sameFile=(left:string,right:string)=>{const key=fileKey(left);return !!key&&key===fileKey(right);};

// Keep the performance identity when an API song continues through the
// companion. Its local ID is different, but it is still the same performance.
export async function acceptCompanionPlaybackEvent(event:z.infer<typeof playbackEventSchema>){
 let claim=await env.DB!.prepare('SELECT api_event_id AS apiEventId FROM midibard_api_announcements WHERE companion_event_id=? AND show_id=?').bind(event.eventId,event.showId).first<{apiEventId:string}>();
 if(!claim&&event.file&&event.playing!==false){
  const api=await env.DB!.prepare("SELECT p.event_id AS eventId,p.show_id AS showId,h.last_seen AS lastSeen FROM midibard_api_playback p LEFT JOIN midibard_api_health h ON h.id=p.id WHERE p.id='owner' AND p.state IN ('playing','paused')").first<{eventId:string|null;showId:string;lastSeen:number|null}>();
  const state=await playbackState();
  if(api?.eventId&&api.showId===event.showId&&state?.eventId===api.eventId&&state.showId===event.showId&&Math.max(state.updatedAt,api.lastSeen||0)>=Date.now()-60000&&sameFile(state.fileName,event.file)){
   await env.DB!.prepare('INSERT OR IGNORE INTO midibard_api_announcements(api_event_id,companion_event_id,show_id,created_at) VALUES(?,?,?,?)').bind(api.eventId,event.eventId,event.showId,Date.now()).run();
   claim=await env.DB!.prepare('SELECT api_event_id AS apiEventId FROM midibard_api_announcements WHERE companion_event_id=? AND show_id=?').bind(event.eventId,event.showId).first<{apiEventId:string}>();
  }
 }
 if(claim)return acceptPlaybackEvent({...event,eventId:claim.apiEventId,action:'state',playing:event.action==='start'?event.playing!==false:event.playing});
 // The API may have failed before recording the very first song. Earlier
 // delivery-only replies acknowledged the companion's local start, so its
 // next heartbeat must be allowed to record that still-playing song once.
 const recorded=await env.DB!.prepare('SELECT id FROM midibard_events WHERE id=?').bind(event.eventId).first();
 return acceptPlaybackEvent(!recorded&&event.playing===true&&event.file?{...event,action:'start'}:event);
}
