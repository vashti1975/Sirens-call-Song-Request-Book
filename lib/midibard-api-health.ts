import {env} from 'cloudflare:workers';

// Five-second owner polls may take ten seconds while the band is loading.
// Only a sustained interruption hands playback back to the paired companion.
export const apiConnectionLeaseMs=30000;
export async function renewApiConnection(){
 await env.DB!.prepare("INSERT INTO midibard_api_health(id,last_seen) VALUES('owner',?) ON CONFLICT(id) DO UPDATE SET last_seen=excluded.last_seen").bind(Date.now()).run();
}
export async function releaseStalledApiConnection(){
 await env.DB!.prepare("UPDATE midibard_api_playback SET active=0 WHERE id='owner' AND active=1 AND NOT EXISTS (SELECT 1 FROM midibard_api_health WHERE id='owner' AND last_seen>=?)").bind(Date.now()-apiConnectionLeaseMs).run();
}
