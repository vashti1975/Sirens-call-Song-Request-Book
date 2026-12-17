import {env} from 'cloudflare:workers';
import {privateHeaders} from '../../../lib/owner';
import {passportAuthorized} from '../../../lib/passport-service';
import {requestAwards} from '../../../lib/listener-rewards';
export const dynamic='force-dynamic';
export async function POST(r:Request){
 if(!await passportAuthorized(r))return new Response('Unauthorized',{status:401,headers:privateHeaders});
 let uid:unknown;try{uid=(await r.json() as {uid?:unknown}).uid}catch{return new Response('Invalid request',{status:400,headers:privateHeaders})}
 if(typeof uid!=='string'||uid.length>200)return new Response('Invalid profile',{status:400,headers:privateHeaders});
 const p=await env.DB!.prepare('SELECT sticker_unlock_through AS unlock FROM listener_profiles WHERE user_id=?').bind(uid).first<{unlock:number}>();
 if(!p)return new Response('Not found',{status:404,headers:privateHeaders});
 const [requests,notes,purchases]=await Promise.all([
  env.DB!.prepare('SELECT COUNT(*) AS n FROM listener_requests WHERE user_id=?').bind(uid).first<{n:number}>(),
  env.DB!.prepare('SELECT COUNT(*) AS n FROM listener_note_awards WHERE user_id=?').bind(uid).first<{n:number}>(),
  env.DB!.prepare('SELECT reward_id,cost FROM listener_reward_purchases WHERE user_id=?').bind(uid).all<{reward_id:string;cost:number}>()
 ]);
 const n=requests?.n||0;
 return Response.json({requests:n,notes:Math.max(0,(notes?.n||0)-purchases.results.reduce((sum,x)=>sum+x.cost,0)),ids:[...requestAwards(Math.max(n,p.unlock)).map(a=>a.id),...purchases.results.map(x=>x.reward_id)]},{headers:privateHeaders});
}
