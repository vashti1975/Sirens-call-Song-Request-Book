import {env} from "cloudflare:workers";
import {areRequestsOpen} from "../../../lib/request-settings";
import {catalog} from "../../../lib/catalog";
import {holidaySettings,holidayVisible} from "../../../lib/holidays";
export const dynamic="force-dynamic";
export async function GET(){
 const holidays=await holidaySettings();
 const songs=(await catalog()).filter(s=>holidayVisible(s,holidays));
 const regular=songs.filter(s=>s.set!=="Christmas"&&s.set!=="Halloween");
 const pool=(regular.length?regular:songs).slice().sort((a,b)=>a.id.localeCompare(b.id));
 const week=Math.floor((Date.now()+3*86400000)/(7*86400000));
 const spotlight=pool.length?pool[week%pool.length]:null;
 // Only aggregate song identities are public. No listener names, IDs or timestamps.
 const {results}=await env.DB!.prepare("SELECT song_id AS id,COUNT(*) AS requests FROM listener_requests WHERE created_at>=? GROUP BY song_id HAVING COUNT(DISTINCT visitor)>=3 ORDER BY requests DESC,song_id LIMIT 30").bind(Date.now()-90*86400000).all<{id:string;requests:number}>();
 const byId=new Map(songs.map(s=>[s.id,s]));
 const clean=(s:typeof songs[number])=>({id:s.id,title:s.title,artist:s.artist,set:s.set});
 return Response.json({requestsOpen:await areRequestsOpen(),spotlight:spotlight?clean(spotlight):null,favorites:results.flatMap(r=>{const s=byId.get(r.id);return s?[clean(s)]:[]}).slice(0,5)},{headers:{"Cache-Control":"public, max-age=300"}});
}
