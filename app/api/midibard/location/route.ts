import {isOwner,privateHeaders} from '../../../../lib/owner';
import {authorized} from '../../../../lib/midibard';
import {locationReportSchema,readDetectedLocation,saveDetectedLocation} from '../../../../lib/companion-location';
export const dynamic='force-dynamic';
const json=(data:unknown,status=200)=>Response.json(data,{status,headers:privateHeaders});
export async function GET(){
 if(!await isOwner())return json({error:'Owner access required'},403);
 return json({detected:await readDetectedLocation()});
}
export async function POST(req:Request){
 if(!await authorized(req))return json({error:'Invalid companion key'},401);
 let body;try{body=await req.json()}catch{return json({error:'Invalid location'},400)}
 const parsed=locationReportSchema.safeParse(body);
 if(!parsed.success)return json({error:'Invalid location'},400);
 await saveDetectedLocation(req.headers.get('authorization')!.slice(7),parsed.data.location);
 return json({ok:true});
}
