import {env} from 'cloudflare:workers'
import {isOwner,sameOrigin,privateHeaders} from '../../../lib/owner'
import {readSchedule,setEnabled,addGig,newGig,removeGig,runGigChecks,configured} from '../../../lib/gig-announcements'
export const dynamic='force-dynamic'
const json=(body:unknown,status=200)=>Response.json(body,{status,headers:privateHeaders})
function config(){const e=env as unknown as {GIG_DISCORD_BOT_TOKEN?:string;GIG_DISCORD_CHANNEL_ID?:string};return {token:e.GIG_DISCORD_BOT_TOKEN,channel:e.GIG_DISCORD_CHANNEL_ID}}
export async function GET(){if(!await isOwner())return json({error:'Owner access required'},403);return json(await readSchedule(env.DB!,config()))}
export async function POST(req:Request){
 if(!await isOwner()||!sameOrigin(req))return json({error:'Owner access required'},403)
 const body=await req.json().catch(()=>null) as any;
 const c=config(),db=env.DB!;
 try{
  if(body?.action==='check'){await runGigChecks(db,c);return json(await readSchedule(db,c))}
  if(body?.action==='enable'&&typeof body.enabled==='boolean'){
   if(body.enabled&&!configured(c))return json({error:'Configure the bot token and channel first.'},400);
   await setEnabled(db,body.enabled);
  }else if(body?.action==='add'){await addGig(db,newGig(body,new URL(req.url).origin))}
  else if(body?.action==='remove'&&typeof body.id==='string'&&/^[a-f0-9]{64}$/.test(body.id)){await removeGig(db,body.id)}
  else return json({error:'Invalid action.'},400)
  return json(await readSchedule(db,c))
 }catch(e){return json({error:e instanceof Error&&/^(Enter|This gig|Remove old)/.test(e.message)?e.message:'Announcement check unavailable. Review delivery status before retrying.'},400)}
}
