import {diagnosticMessages} from './connection-diagnostics';
import {env} from 'cloudflare:workers';
import {syncTables} from './midibard';
import {isCurrentCompanionHash} from './companion-scope';
import {connectionStatus} from './connection-status';
export async function readConnectionState(){
 await syncTables();
 const [api,health,companion,diagnostic]=await Promise.all([
  env.DB!.prepare("SELECT active FROM midibard_api_playback WHERE id='owner'").first<{active:number}>(),
  env.DB!.prepare("SELECT last_seen AS lastSeen FROM midibard_api_health WHERE id='owner'").first<{lastSeen:number}>(),
  env.DB!.prepare("SELECT c.token_hash AS tokenHash,h.last_seen AS lastSeen FROM midibard_connection c LEFT JOIN midibard_companion_health h ON h.id=c.id WHERE c.id='owner'").first<{tokenHash:string|null;lastSeen:number|null}>(),
  env.DB!.prepare("SELECT code,occurred_at AS occurredAt FROM midibard_connection_diagnostics WHERE id='api'").first<{code:string;occurredAt:number}>(),
 ]);
 const status=connectionStatus({apiSelected:!!api?.active,apiLastSeen:health?.lastSeen??null,companionPaired:isCurrentCompanionHash(companion?.tokenHash),companionLastSeen:isCurrentCompanionHash(companion?.tokenHash)?companion?.lastSeen??null:null});
 return {...status,...(diagnostic?{diagnostic:{message:diagnosticMessages[diagnostic.code]??diagnosticMessages.API_RESPONSE,occurredAt:diagnostic.occurredAt}}:{})};
}
export async function touchCompanionConnection(){
 await env.DB!.prepare("INSERT INTO midibard_companion_health(id,last_seen) VALUES('owner',?) ON CONFLICT(id) DO UPDATE SET last_seen=excluded.last_seen").bind(Date.now()).run();
}
