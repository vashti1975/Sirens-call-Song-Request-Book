import {env} from 'cloudflare:workers';
import {authorized} from '../../../lib/midibard';
import {currentShow} from '../../../lib/show';
import {playbackEventSchema} from '../../../lib/midibard-event';
import {apiAnnouncementForCompanion} from '../../../lib/midibard-api-announcements';
import {releaseStalledApiConnection} from '../../../lib/midibard-api-health';
import {acceptCompanionPlaybackEvent} from '../../../lib/midibard-companion';
import {touchCompanionConnection} from '../../../lib/connection-state';
import {recordCompanionTelemetry,shareCompanionLocation} from '../../../lib/companion-telemetry';
const headers={'Cache-Control':'no-store'};
export const dynamic='force-dynamic';
export async function GET(request:Request){
 if(!await authorized(request))return Response.json({error:'Invalid connection key'},{status:401,headers});
 // The companion can reclaim an expired API connection between songs.
 await releaseStalledApiConnection();
 await env.DB!.prepare("UPDATE midibard_connection SET last_seen=? WHERE id='owner'").bind(Date.now()).run();
 await touchCompanionConnection();
 return Response.json({showId:await currentShow(),...(await shareCompanionLocation()?{shareLocation:true}:{})},{headers});
}
export async function POST(request:Request){
 if(!await authorized(request))return Response.json({error:'Invalid connection key'},{status:401,headers});
 if(Number(request.headers.get('content-length')||0)>4096)return Response.json({error:'Too large'},{status:413,headers});
 let raw;try{raw=await request.json();}catch{return Response.json({error:'Invalid event'},{status:400,headers});}
 const parsed=playbackEventSchema.safeParse(raw);
 if(!parsed.success)return Response.json({error:'Invalid event'},{status:400,headers});
 if(Math.abs(Date.now()-parsed.data.startedAt)>60000||parsed.data.showId!==await currentShow())return Response.json({error:'Stale show or event'},{status:409,headers});
 await releaseStalledApiConnection();
 const api=await env.DB!.prepare("SELECT active FROM midibard_api_playback WHERE id='owner'").first<{active:number}>();
 const response=await (api?.active?apiAnnouncementForCompanion(parsed.data):acceptCompanionPlaybackEvent(parsed.data));
 if(response.ok){
  await touchCompanionConnection();
  // Telemetry is optional; do not break a successful announcement.
  try{
   await recordCompanionTelemetry(parsed.data);
   if(await shareCompanionLocation())return Response.json({...await response.clone().json() as Record<string,unknown>,shareLocation:true},{headers});
  }catch{}
 }
 return response;
}
