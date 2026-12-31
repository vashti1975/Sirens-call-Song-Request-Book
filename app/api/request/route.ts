import { z } from "zod";
import { env } from "cloudflare:workers";
import { catalog } from "../../../lib/catalog";
import { isOwner, privateHeaders, sameOrigin } from "../../../lib/owner";
import { currentShow, songKey } from "../../../lib/show";
import { areRequestsOpen, requestsOpenCondition, tellVisitor } from "../../../lib/request-settings";
import { listenerUserId } from "../../../lib/listener";
import {budgetRevisionCondition,currentBudgetRevision,showPlan,requestFit} from "../../../lib/show-budget";
import { holidaySettings, holidayVisible, holidayRequestCondition, disabledSongs } from "../../../lib/holidays";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
 if (!sameOrigin(request)) return Response.json({error:"Invalid origin"},{status:403});
 let raw;try {raw=await request.json();} catch {return Response.json({error:"Invalid request"},{status:400});}
 const parsed=z.object({id:z.string().uuid(),songId:z.string().min(1).max(100),requesterName:z.string().trim().max(80).optional(),embedded:z.boolean().optional(),source:z.literal("tell").optional()}).safeParse(raw);
 if(!parsed.success) return Response.json({error:"Invalid request. Ingame names can be up to 80 characters, or left blank."},{status:400});
 const body=parsed.data;
 const tell=body.source==="tell";
 if(tell&&!await isOwner())return Response.json({error:"Owner access required for tells."},{status:403,headers:privateHeaders});
 if(tell&&/[\r\n]/.test(body.requesterName??""))return Response.json({error:"Enter just the player's name."},{status:400,headers:privateHeaders});
 if (!(await catalog()).some(s=>s.id===body.songId)) return Response.json({error:"This song is unavailable. Refresh and choose another."},{status:404});
 const cookie=request.headers.get("cookie")?.match(/(?:^|; )songbook_listener=([0-9a-f-]{36})(?:;|$)/)?.[1];
 const visitor=tell?tellVisitor:cookie || crypto.randomUUID();
 const userId=tell?null:await listenerUserId();
 const requestedShow=await currentShow();
 const ownRequest="id=? AND ((user_id=? AND ? IS NOT NULL) OR (user_id IS NULL AND visitor=? AND ? IS NULL))";
 const saved=()=>env.DB!.prepare("SELECT song_id,requester_name,show_id FROM listener_requests WHERE "+ownRequest).bind(body.id,userId,userId,visitor,userId).first<{song_id:string;requester_name:string|null;show_id:string}>();
 const existing=await saved();
 const matches=(row:NonNullable<typeof existing>)=>row.song_id===body.songId&&row.requester_name===(body.requesterName||null)&&row.show_id===requestedShow;
 const conflict=()=>Response.json({error:"This request was already saved with different details or for another show. Check the queue."},{status:409,headers:privateHeaders});
 if(existing&&!matches(existing))return conflict();
 if (!existing) {
 const closed=()=>Response.json({code:"REQUESTS_CLOSED",error:"Requests are closed right now. You can still browse the songbook."},{status:409,headers:{"Cache-Control":"no-store"}});
 if(!await areRequestsOpen())return closed();
 // Check in the insert itself as well: an already-open listener page cannot
 // slip a request through after the owner closes requests.
 let accepted=false;
 for(let attempt=0;attempt<4&&!accepted;attempt++){
  const revision=await currentBudgetRevision();
  // Tells can be from several different people. Only apply the per-listener
  // throttle to actual listener submissions.
  if(!tell){
   const count=await env.DB!.prepare("SELECT COUNT(*) AS n FROM listener_requests WHERE (visitor=? OR (user_id=? AND ? IS NOT NULL)) AND created_at>?").bind(visitor,userId,userId,Date.now()-300000).first<{n:number}>();
   if ((count?.n??0)>=10) return Response.json({error:"Please wait a few minutes before requesting more songs."},{status:429});
  }
  const latestShow=await currentShow(),songs=await catalog(),song=songs.find(s=>s.id===body.songId);
  if(latestShow!==requestedShow)return Response.json({error:"The show changed. Refresh before trying again."},{status:409,headers:privateHeaders});
  if(song&&!holidayVisible(song,await holidaySettings(),new Set(await disabledSongs())))return Response.json({code:"HOLIDAY_UNAVAILABLE",error:"This song or music set is currently unavailable. Please choose another song."},{status:409});
  if(!song)return Response.json({error:"This song is unavailable."},{status:404});
  const plan=await showPlan(songs,latestShow);
  const fit=requestFit(song,plan.budget);
  if(fit!=='ok')return Response.json({code:fit==='full'?"SHOW_TIME_FULL":"DURATION_REQUIRED",error:fit==='full'?"There isn't enough time left for this song. Please choose a shorter song or enjoy the performance.":"Songbook needs to confirm song lengths before this request can fit the one-hour show."},{status:409,headers:{"Cache-Control":"no-store"}});
  // A retry that follows a performance is a fresh replay. Never stamp it
  // before that performance, even when both commits share one millisecond.
  const now=Math.max(Date.now(),(plan.lastPlayed.get(songKey(song))??0)+1);
  await env.DB!.prepare("INSERT OR IGNORE INTO listener_requests (id,song_id,visitor,created_at,show_id,requester_name,user_id) SELECT ?,?,?,?,?,?,? WHERE "+requestsOpenCondition+" AND ("+holidayRequestCondition+") AND "+budgetRevisionCondition).bind(body.id,body.songId,visitor,now,latestShow,body.requesterName||null,userId,song.id,song.set,song.id,song.set,song.id,song.set,song.id,song.set,song.id,revision).run();
  const result=await saved();
  if(result&&!matches(result))return conflict();
  accepted=!!result;
 }
 if(!accepted){
   if(!await areRequestsOpen())return closed();
   return Response.json({error:"Could not send this request. Please try again."},{status:409,headers:{"Cache-Control":"no-store"}});
 }
 }
 if(tell)return Response.json({ok:true},{headers:privateHeaders});
 // Carrd embeds use a visitor cookie partitioned to their containing site.
 // This is a guest identifier only; account authentication remains platform-owned.
 return Response.json({ok:true},{headers:{"Cache-Control":"no-store","Set-Cookie":`songbook_listener=${visitor}; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=${body.embedded?"None; Partitioned":"Lax"}`}});
}
