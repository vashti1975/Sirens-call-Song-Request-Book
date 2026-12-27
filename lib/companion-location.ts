import {env} from 'cloudflare:workers';
import {z} from 'zod';
import {isCurrentCompanionHash} from './companion-scope';
import {hashToken} from './midibard';
import {textPlayingLocation} from './playing-location';
const field=(length:number)=>z.string().trim().min(1).max(length).refine(s=>!/[\u0000-\u001f\u007f]/.test(s));
export const gameLocationSchema=z.object({character:field(100),text:field(120)});
export const locationReportSchema=z.object({location:gameLocationSchema.nullable()});
type Snapshot=z.infer<typeof gameLocationSchema>;
export async function saveDetectedLocation(token:string,snapshot:Snapshot|null){
 const hash=await hashToken(token), db=env.DB!;
 const value=JSON.stringify({snapshot,receivedAt:Date.now(),hash});
 await db.prepare("INSERT INTO show_state(id,show_id) SELECT 'companion-location',? WHERE EXISTS(SELECT 1 FROM midibard_connection WHERE id='owner' AND token_hash=?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id").bind(value,hash).run();
}
export async function readDetectedLocation(){
 const row=await env.DB!.prepare("SELECT s.show_id AS value,c.token_hash AS hash FROM show_state s JOIN midibard_connection c ON c.id='owner' WHERE s.id='companion-location'").first<{value:string;hash:string}>();
 if(!row||!isCurrentCompanionHash(row.hash))return null;
 try{
  const saved=JSON.parse(row.value),now=Date.now();
  if(saved.hash!==row.hash||!Number.isFinite(saved.receivedAt)||saved.receivedAt>now||now-saved.receivedAt>30000)return null;
  const parsed=gameLocationSchema.safeParse(saved.snapshot);
  if(!parsed.success)return null;
  const {character,text}=parsed.data;
  const location={...textPlayingLocation(text),performanceType:'popup' as const};
  return {character,location,text,receivedAt:saved.receivedAt};
 }catch{return null}
}
