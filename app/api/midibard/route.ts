import {env} from 'cloudflare:workers';
import {authorized} from '../../../lib/midibard';
import {currentShow} from '../../../lib/show';
import {acceptPlaybackEvent,playbackEventSchema} from '../../../lib/midibard-event';
import {apiAnnouncementForCompanion} from '../../../lib/midibard-api-announcements';
const headers={'Cache-Control':'no-store'};
export const dynamic='force-dynamic';
export async function GET(request:Request){
 if(!await authorized(request))return Response.json({error:'Invalid connection key'},{status:401,headers});
 await env.DB!.prepare("UPDATE midibard_connection SET last_seen=? WHERE id='owner'").bind(Date.now()).run();
 return Response.json({showId:await currentShow()},{headers});
}
export async function POST(request:Request){
 if(!await authorized(request))return Response.json({error:'Invalid connection key'},{status:401,headers});
 if(Number(request.headers.get('content-length')||0)>4096)return Response.json({error:'Too large'},{status:413,headers});
 let raw;try{raw=await request.json();}catch{return Response.json({error:'Invalid event'},{status:400,headers});}
 const parsed=playbackEventSchema.safeParse(raw);
 if(!parsed.success)return Response.json({error:'Invalid event'},{status:400,headers});
 const api=await env.DB!.prepare("SELECT active FROM midibard_api_playback WHERE id='owner'").first<{active:number}>();
 if(api?.active)return apiAnnouncementForCompanion(parsed.data);
 return acceptPlaybackEvent(parsed.data);
}
