import { z } from "zod";
import { env } from "cloudflare:workers";
import { getChatGPTUser } from "../../chatgpt-auth";
import { sameOrigin,privateHeaders } from "../../../lib/owner";
import { listenerData,listenerUserId } from "../../../lib/listener";
import { listenerThemes } from "../../../lib/listener-rewards";
import { catalog } from "../../../lib/catalog";
import {stickerAnchors,readStickerPlacements} from '../../../lib/listener-stickers';
import {specialReward,rewardAvailable} from '../../../lib/special-rewards';
import {stickerBookSchema} from '../../../lib/sticker-book';
import {rewardsEnabled} from "../../../lib/rewards-settings";
export const dynamic="force-dynamic";
const placementsSchema=z.array(z.object({id:z.string().min(1).max(100),anchor:z.enum(stickerAnchors),x:z.number().finite().min(0).max(1),y:z.number().finite().min(0).max(1)})).max(1000);
async function readSource(userId:string,allowed:Set<string>){
    const raw=await env.DB!.prepare('SELECT featured,placements FROM listener_profiles WHERE user_id=?').bind(userId).first<{featured:string;placements:string}>();
    let featured:string[]=[];try{featured=JSON.parse(raw?.featured||'[]').filter((id:unknown)=>typeof id==='string'&&allowed.has(id));}catch{}
    const current=readStickerPlacements(raw?.placements||'[]',featured);
    if(!raw)throw Error('Profile unavailable');
    return {raw,current};
}
function samePlacements(a:z.infer<typeof placementsSchema>,b:z.infer<typeof placementsSchema>){
 return a.length===b.length&&a.every((p,i)=>p.id===b[i].id&&p.anchor===b[i].anchor&&p.x===b[i].x&&p.y===b[i].y);
}
// A tab may still hold an older account's unsaved edits after another tab
// switches users. This tag only detects that change. Authentication still
// comes from the request, never from a supplied tag.
async function profileTag(userId:string){
 const bytes=new TextEncoder().encode('songbook-profile:'+userId);
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 return [...new Uint8Array(digest)].map(v=>v.toString(16).padStart(2,'0')).join('');
}
export async function GET(request?:Request){
 const summary=!!request&&new URL(request.url).searchParams.get('summary')==='1';
 const data=await listenerData({includeBook:!request,includeHistory:!summary});
 const user=data.signedIn?await getChatGPTUser():null;
 return Response.json(data,{headers:{...privateHeaders,'X-Songbook-Profile':user?await profileTag(user.userId):'guest'}});
}
export async function POST(request:Request){
 if(!sameOrigin(request))return Response.json({error:"Invalid origin"},{status:403,headers:privateHeaders});
 if(!await rewardsEnabled())return Response.json({error:"Listener rewards are turned off."},{status:403,headers:privateHeaders});
 const user=await getChatGPTUser();
 if(!user)return Response.json({error:"Sign in to use your listener profile."},{status:401,headers:privateHeaders});
 const expected=request.headers.get('X-Songbook-Profile');
 if(expected&&expected!==await profileTag(user.userId))return Response.json({error:'This browser changed profiles. Reopen your profile and try again.',code:'PROFILE_CHANGED'},{status:409,headers:privateHeaders});
 let raw;try{const text=await request.text();if(text.length>600000)return Response.json({error:'This profile update is too large.'},{status:413,headers:privateHeaders});raw=JSON.parse(text);}catch{return Response.json({error:"Invalid profile update"},{status:400,headers:privateHeaders});}
 const parsed=z.discriminatedUnion("action",[
  z.object({action:z.literal("create")}),
  z.object({action:z.literal("redeem"),rewardId:z.string().min(1).max(100)}),
  z.object({action:z.literal("favorite"),songId:z.string().min(1).max(100),favorite:z.boolean()}),
  z.object({action:z.literal('sticker-book'),book:stickerBookSchema}),
  z.object({action:z.literal('move-page-stickers'),book:stickerBookSchema,sourcePlacements:placementsSchema}),
  z.object({action:z.literal("profile"),name:z.string().trim().min(1).max(80).refine(s=>!/[\p{C}]/u.test(s)),theme:z.enum(listenerThemes),featured:z.array(z.string().max(100)).max(1000)}),
  z.object({action:z.literal("stickers"),placements:placementsSchema,sourcePlacements:placementsSchema.optional()})
 ]).safeParse(raw);
 if(!parsed.success)return Response.json({error:"Check your profile or book names, backgrounds and sticker positions."},{status:400,headers:privateHeaders});
 const body=parsed.data,now=Date.now();
 if(body.action==="create"){
  await env.DB!.prepare("INSERT OR IGNORE INTO listener_profiles (user_id,name,theme,featured,created_at,updated_at) VALUES (?,'Music lover','ocean','[]',?,?)").bind(user.userId,now,now).run();
 }else{
  if(!await listenerUserId())return Response.json({error:"Create your optional listener profile first."},{status:403,headers:privateHeaders});
  if(body.action==="redeem"){
   const reward=specialReward(body.rewardId);
   if(!reward)return Response.json({error:"That special reward is not available."},{status:404,headers:privateHeaders});
   const owned=await env.DB!.prepare("SELECT reward_id FROM listener_reward_purchases WHERE user_id=? AND reward_id=?").bind(user.userId,reward.id).first();
   if(owned)return Response.json(await listenerData(),{headers:privateHeaders});
   if(!rewardAvailable(reward,now))return Response.json({error:"This limited-time collection is closed. Stickers already collected stay yours."},{status:410,headers:privateHeaders});
   // One atomic statement checks the latest balance and buys once. Concurrent
   // exchanges cannot overspend, and retries never charge for an owned reward.
   await env.DB!.prepare("INSERT OR IGNORE INTO listener_reward_purchases (user_id,reward_id,cost,purchased_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM listener_note_awards WHERE user_id=?)-(SELECT COALESCE(SUM(cost),0) FROM listener_reward_purchases WHERE user_id=?)>=?").bind(user.userId,reward.id,reward.cost,now,user.userId,user.userId,reward.cost).run();
   const result=await listenerData();
   if(!result.ownedSpecialRewards?.includes(reward.id))return Response.json({error:`You need ${reward.cost} music notes for this chibi. Your balance is ${result.noteCount}.`},{status:409,headers:privateHeaders});
   return Response.json(result,{headers:privateHeaders});
  }else if(body.action==="favorite"){
   if(!(await catalog()).some(s=>s.id===body.songId))return Response.json({error:"Song not found"},{status:404,headers:privateHeaders});
   if(body.favorite)await env.DB!.prepare("INSERT OR IGNORE INTO listener_favorites (user_id,song_id,created_at) VALUES (?,?,?)").bind(user.userId,body.songId,now).run();
   else await env.DB!.prepare("DELETE FROM listener_favorites WHERE user_id=? AND song_id=?").bind(user.userId,body.songId).run();
  }else if(body.action==='sticker-book'||body.action==='move-page-stickers'){
   const own=await listenerData(),allowed=new Set(own.awards.map(award=>award.id));
   if(body.book.pages.some(page=>page.stickers.some(sticker=>!allowed.has(sticker.id))))return Response.json({error:'Only stickers in your collection can go in your book.'},{status:400,headers:privateHeaders});
   const {title,pages,revision}=body.book;
   if(body.action==='move-page-stickers'){
    const {raw,current}=await readSource(user.userId,allowed);
    if(!current.length||!samePlacements(current,body.sourcePlacements))return Response.json({error:'Your page decorations changed. Cancel editing and reopen the book to move the latest stickers.'},{status:409,headers:privateHeaders});
    const inBook=new Set(pages.flatMap(page=>page.stickers.map(sticker=>sticker.id)));
    if(current.some(sticker=>!inBook.has(sticker.id)))return Response.json({error:'Keep every transferred sticker in the book before saving.'},{status:400,headers:privateHeaders});
    const encoded=JSON.stringify(pages),guard="EXISTS(SELECT 1 FROM listener_profiles WHERE user_id=? AND featured=? AND placements=?)";
    const write=revision===0
     ?env.DB!.prepare('INSERT OR IGNORE INTO listener_sticker_books(user_id,title,pages,revision,updated_at) SELECT ?,?,?,1,? WHERE '+guard).bind(user.userId,title,encoded,now,user.userId,raw.featured,raw.placements)
     :env.DB!.prepare('UPDATE listener_sticker_books SET title=?,pages=?,revision=revision+1,updated_at=? WHERE user_id=? AND revision=? AND '+guard).bind(title,encoded,now,user.userId,revision,user.userId,raw.featured,raw.placements);
    // changes() refers to the immediately preceding book write in this D1 batch.
    // A competing save can have identical contents at revision + 1. Only this
    // transfer's successful write may clear the source decorations.
    const moved=await env.DB!.batch([write,env.DB!.prepare("UPDATE listener_profiles SET featured='[]',placements='[]',updated_at=? WHERE changes()=1 AND user_id=? AND featured=? AND placements=? AND EXISTS(SELECT 1 FROM listener_sticker_books WHERE user_id=? AND revision=? AND title=? AND pages=?)").bind(now,user.userId,raw.featured,raw.placements,user.userId,revision+1,title,encoded)]);
    if(moved.some(result=>result.meta.changes!==1))return Response.json({error:'Your book or page changed in another tab. Cancel editing and try again; your stickers stay collected.'},{status:409,headers:privateHeaders});
    return Response.json(await listenerData(),{headers:privateHeaders});
   }
   const result=revision===0
    ?await env.DB!.prepare('INSERT OR IGNORE INTO listener_sticker_books(user_id,title,pages,revision,updated_at) VALUES(?,?,?,1,?)').bind(user.userId,title,JSON.stringify(pages),now).run()
    :await env.DB!.prepare('UPDATE listener_sticker_books SET title=?,pages=?,revision=revision+1,updated_at=? WHERE user_id=? AND revision=?').bind(title,JSON.stringify(pages),now,user.userId,revision).run();
   if(result.meta.changes!==1)return Response.json({error:'Your book changed in another tab. Cancel editing to load the latest book before trying again.'},{status:409,headers:privateHeaders});
  }else{
   const own=await listenerData();
   const allowed=new Set(own.awards.map(a=>a.id));
   const ids=body.action==='stickers'?body.placements.map(p=>p.id):body.featured;
   if(ids.includes('music-notes'))return Response.json({error:"Music notes are a fixed reward balance and cannot be placed as a sticker."},{status:400,headers:privateHeaders});
   if(ids.some(id=>!allowed.has(id)))return Response.json({error:"Only awards you have earned can be placed on your page."},{status:400,headers:privateHeaders});
   if(body.action==='stickers'){
    if(new Set(ids).size!==ids.length)return Response.json({error:"Place each sticker once on your page."},{status:400,headers:privateHeaders});
    // Keep layout changes independent of name/theme edits. An older tab must
    // not undo a move into the book or overwrite a newer decoration layout.
    const {raw,current}=await readSource(user.userId,allowed);
    if(samePlacements(current,body.placements))return Response.json(own,{headers:privateHeaders});
    const conflict=()=>Response.json({error:'Your decorations changed in another tab. Reload your profile before editing again.'},{status:409,headers:privateHeaders});
    if(body.sourcePlacements&&!samePlacements(current,body.sourcePlacements))return conflict();
    const changed=await env.DB!.prepare("UPDATE listener_profiles SET featured=?,placements=?,updated_at=? WHERE user_id=? AND featured=? AND placements=?")
     .bind(JSON.stringify(ids),JSON.stringify(body.placements),now,user.userId,raw.featured,raw.placements).run();
    if(!changed.meta.changes)return conflict();
   }else await env.DB!.prepare("UPDATE listener_profiles SET name=?,theme=?,updated_at=? WHERE user_id=?").bind(body.name,body.theme,now,user.userId).run();
  }
 }
 return Response.json(await listenerData(),{headers:privateHeaders});
}
