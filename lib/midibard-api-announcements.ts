import {env} from 'cloudflare:workers';
import type {z} from 'zod';
import type {playbackEventSchema} from './midibard-event';
import {currentShow} from './show';
import {playbackState,livePlayback,sayAnnouncement,playbackLeaseMs} from './playback';

const headers={'Cache-Control':'no-store'};
import {fileKey} from './midibard';

// The API and companion can differ in extension, punctuation and Unicode normalization.
// Keep band-size and arrangement words intact; never match on title alone.
const sameFile=(left:string,right:string)=>{const key=fileKey(left);return !!key&&key===fileKey(right);};
const quiet=()=>Response.json({ok:true,matched:false,announcement:null,deliveryOnly:true},{headers});

// The installed v1.3.4 companion already sends /s safely and remembers which
// local playback it announced. In API mode it may only collect the announcement
// for that same live file; it cannot change playback, requests or played totals.
export async function apiAnnouncementForCompanion(event:z.infer<typeof playbackEventSchema>){
 const now=Date.now();
 if(Math.abs(now-event.startedAt)>60000||event.showId!==await currentShow())return Response.json({error:'Stale show or event'},{status:409,headers});
 if(event.action==='state'&&typeof event.playing!=='boolean')return Response.json({error:'Playback state required'},{status:400,headers});
 if(!event.file)return Response.json({error:'Filename required for say delivery'},{status:400,headers});
 if(event.playing===false)return quiet();
 const api=await env.DB!.prepare("SELECT event_id AS eventId,show_id AS showId,state,position_ms AS positionMs FROM midibard_api_playback WHERE id='owner' AND active=1").first<{eventId:string|null;showId:string;state:string;positionMs:number}>();
 const state=await playbackState();
 if(!api?.eventId||api.showId!==event.showId||api.state!=='playing'||state?.eventId!==api.eventId||!livePlayback(state,event.showId,now)||!sameFile(state.fileName,event.file))return quiet();
 if(!state.announcement)return quiet();
 // One local playback owns delivery for one API performance. Retries by that
 // same companion remain possible; another companion or a stale replay cannot
 // pick up a previous performance's announcement.
 await env.DB!.prepare("INSERT OR IGNORE INTO midibard_api_announcements (api_event_id,companion_event_id,show_id,created_at) SELECT ?,?,?,? WHERE EXISTS (SELECT 1 FROM midibard_playback WHERE id='owner' AND event_id=? AND show_id=? AND playing=1 AND updated_at>=?) AND EXISTS (SELECT 1 FROM midibard_api_playback WHERE id='owner' AND active=1 AND event_id=?)").bind(state.eventId,event.eventId,event.showId,now,state.eventId,event.showId,now-playbackLeaseMs,state.eventId).run();
 const claim=await env.DB!.prepare('SELECT companion_event_id AS companionEventId FROM midibard_api_announcements WHERE api_event_id=? AND show_id=?').bind(state.eventId,event.showId).first<{companionEventId:string}>();
 const current=await playbackState();
 if(claim?.companionEventId!==event.eventId||current?.eventId!==state.eventId||!livePlayback(current,event.showId))return quiet();
 return Response.json({ok:true,matched:!!current.songId,announcement:await sayAnnouncement(current,api.positionMs),deliveryOnly:true},{headers});
}
