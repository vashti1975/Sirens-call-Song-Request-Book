import {env} from 'cloudflare:workers';
import {playbackLeaseMs} from './playback';
import type {z} from 'zod';
import type {playbackEventSchema} from './midibard-event';

// Five-second owner polls may take ten seconds while the band is loading.
// Only a sustained interruption hands playback back to the paired companion.
export const apiConnectionLeaseMs=30000;
const disagreement='api-idle-companion';
export async function renewApiConnection(clearIdle=false){
 const db=env.DB!;
 const renew=db.prepare("INSERT INTO midibard_api_health(id,last_seen) VALUES('owner',?) ON CONFLICT(id) DO UPDATE SET last_seen=excluded.last_seen").bind(Date.now());
 if(clearIdle)await db.batch([renew,db.prepare('DELETE FROM show_state WHERE id=?').bind(disagreement)]);
 else await renew.run();
}
export async function releaseStalledApiConnection(){
 await env.DB!.prepare("UPDATE midibard_api_playback SET active=0 WHERE id='owner' AND active=1 AND NOT EXISTS (SELECT 1 FROM midibard_api_health WHERE id='owner' AND last_seen>=?)").bind(Date.now()-apiConnectionLeaseMs).run();
}

type Evidence={showId:string;eventId:string;since:number;at:number;position:number};
// An API returning idle forever still renews its network lease. Require fresh,
// advancing reports from the same authenticated companion performance for a
// full lease before handing off. Idle alone and one stray report are harmless.
export async function useApiForPlayback(event:z.infer<typeof playbackEventSchema>){
 const db=env.DB!,now=Date.now();
 const api=await db.prepare(`SELECT p.state,p.show_id AS showId,s.show_id AS evidence
  FROM midibard_api_playback p LEFT JOIN show_state s ON s.id=?
  WHERE p.id='owner' AND p.active=1`).bind(disagreement).first<{state:string;showId:string;evidence:string|null}>();
 if(!api)return false;
 if(api.state!=='idle'||api.showId!==event.showId)return true;
 const {eventId,showId,positionSeconds:position}=event;
 if(!event.playing||!event.file||position==null||position<0){
  if(api.evidence)await db.prepare('DELETE FROM show_state WHERE id=? AND show_id=?').bind(disagreement,api.evidence).run();
  return true;
 }
 const previous:Evidence|null=api.evidence?JSON.parse(api.evidence):null;
 const advancing=previous&&previous.showId===showId&&previous.eventId===eventId&&
  previous.at<=now&&now-previous.at<=playbackLeaseMs&&position>previous.position;
 const since=advancing?previous.since:now;
 if(now-since>=apiConnectionLeaseMs){
  // A concurrent reconnect, new show or API start invalidates this decision.
  const released=await db.prepare(`UPDATE midibard_api_playback SET active=0
   WHERE id='owner' AND active=1 AND state='idle' AND show_id=?
    AND COALESCE((SELECT show_id FROM show_state WHERE id='current'),'initial')=?
    AND EXISTS(SELECT 1 FROM show_state WHERE id=? AND show_id=?)
    AND NOT EXISTS(SELECT 1 FROM midibard_playback WHERE id='owner' AND show_id=? AND playing=1 AND updated_at>=?)`)
    .bind(showId,showId,disagreement,api.evidence,showId,now-playbackLeaseMs).run();
  return !released.meta.changes;
 }
 await db.prepare(`INSERT INTO show_state(id,show_id) SELECT ?,?
   WHERE EXISTS(SELECT 1 FROM midibard_api_playback WHERE id='owner' AND active=1 AND state='idle' AND show_id=?)
   AND COALESCE((SELECT show_id FROM show_state WHERE id=?),'')=?
   ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id`)
   .bind(disagreement,JSON.stringify({showId,eventId,since,at:now,position}),showId,disagreement,api.evidence??'').run();
 return true;
}
