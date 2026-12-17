import {env} from 'cloudflare:workers';
import {privateHeaders} from '../../../lib/owner';
export const dynamic='force-dynamic';
export async function GET(r:Request){
 const key=(env as unknown as {PASSPORT_LINK_KEY?:string}).PASSPORT_LINK_KEY;
 const supplied=r.headers.get('authorization')?.replace(/^Bearer /,'')||'';
 if(!key||key.length<40)return new Response('Unavailable',{status:503,headers:privateHeaders});
 const utf=new TextEncoder();
 const [a,b]=await Promise.all([crypto.subtle.digest('SHA-256',utf.encode(key)),crypto.subtle.digest('SHA-256',utf.encode(supplied))]);
 const x=new Uint8Array(a),y=new Uint8Array(b);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];
 if(diff)return new Response('Unauthorized',{status:401,headers:privateHeaders});
 const rows=await env.DB!.prepare(`SELECT p.user_id AS id,p.name,p.created_at,
  (SELECT COUNT(*) FROM listener_requests r WHERE r.user_id=p.user_id) AS requests,
  (SELECT COUNT(*) FROM listener_reward_purchases w WHERE w.user_id=p.user_id) AS stickers
  FROM listener_profiles p ORDER BY p.updated_at DESC LIMIT 5000`).all();
 return Response.json(rows.results,{headers:privateHeaders});
}
