import {env} from 'cloudflare:workers'
import {isOwner,sameOrigin,privateHeaders} from '../../../lib/owner'
import {readPopup} from '../../../lib/popup-session'
import {currentPlayingLocation} from '../../../lib/playing-location-store'
import {playbackState,livePlayback} from '../../../lib/playback'
import {currentShow} from '../../../lib/show'
import {queuePopup,savePopupSettings,readSchedule,setEnabled,addGig,newGig,removeGig,runGigChecks,configured} from '../../../lib/gig-announcements'
export const dynamic='force-dynamic'
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:privateHeaders})
function config(){const e=env as unknown as {GIG_DISCORD_BOT_TOKEN?:string;GIG_DISCORD_CHANNEL_ID?:string};return {token:e.GIG_DISCORD_BOT_TOKEN,channel:e.GIG_DISCORD_CHANNEL_ID}}
export async function GET(){if(!await isOwner())return json({error:'Owner access required'},403);return json(await readSchedule(env.DB!,config()))}
export async function POST(req:Request){
 if(!await isOwner()||!sameOrigin(req))return json({error:'Owner access required'},403)
 const body=await req.json().catch(()=>null) as any;
 const c=config(),db=env.DB!;
 try{
  if(body?.action==='check'){
   const popup=await (async()=>{
    const [location,playback,show]=await Promise.all([currentPlayingLocation(),playbackState(),currentShow()]);
    const p=await readPopup(db,location,livePlayback(playback,show)&&!!playback?.songId);
    await queuePopup(db,c,p,new URL(req.url).origin);return p;
   })().catch(()=>null);
   await runGigChecks(db,c,Date.now(),popup?.id);return json(await readSchedule(db,c))
  }
  if(body?.action==='enable'&&typeof body.enabled==='boolean'){
   if(body.enabled&&!configured(c))return json({error:'Configure the bot token and channel first.'},400);
   await setEnabled(db,body.enabled);
  }else if(body?.action==='popup-settings'){await savePopupSettings(db,body)}else if(body?.action==='add'){await addGig(db,newGig(body,new URL(req.url).origin))}
  else if(body?.action==='remove'&&typeof body.id==='string'&&/^[a-f0-9]{64}$/.test(body.id)){await removeGig(db,body.id)}
  else return json({error:'Invalid action.'},400)
  return json(await readSchedule(db,c))
 }catch(e){return json({error:e instanceof Error&&/^(Enter|This gig|Remove old)/.test(e.message)?e.message:'Announcement check unavailable. Review delivery status before retrying.'},400)}
}
