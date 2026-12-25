import {isOwner,sameOrigin,privateHeaders} from '../../../lib/owner';
import {rewardsEnabled,setRewardsEnabled} from '../../../lib/rewards-settings';
export const dynamic='force-dynamic';
export async function GET(){return Response.json({enabled:await rewardsEnabled()},{headers:privateHeaders});}
export async function POST(request:Request){
 if(!sameOrigin(request)||!await isOwner())return Response.json({error:'Owner access required.'},{status:403,headers:privateHeaders});
 const body=await request.json().catch(()=>null) as {enabled?:unknown}|null;
 if(typeof body?.enabled!=='boolean')return Response.json({error:'Choose on or off.'},{status:400,headers:privateHeaders});
 await setRewardsEnabled(body.enabled);
 return Response.json({enabled:await rewardsEnabled()},{headers:privateHeaders});
}
