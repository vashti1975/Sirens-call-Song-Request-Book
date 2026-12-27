import type {PopupStart} from './popup-session';
// Server-only schedule and idempotency store. Uses the existing independent
// Songbook show_state table; no private Tramatic data or service is required.
const prefix='gig-announcement:';
const toggle='gig-announcements-enabled';
export const startWindow=15*60_000;
type PopupConfig={band:string;crosspost:boolean};
const popupSettings='popup-announcement-settings';
type State='scheduled'|'working'|'sent'|'uncertain'|'failed';
export type Gig={id:string;band:string;title:string;location:string;start:number;end:number;crosspost:boolean;songbook:string;state:State;followers?:string;messageId?:string;retryAt?:number;popupId?:string};
type Config={token?:string;channel?:string};
const short=(v:unknown,n:number)=>typeof v==='string'?v.trim().slice(0,n):'';
export function configured(c:Config){return !!c.token&&/^\d{17,22}$/.test(c.channel||'')}
export function newGig(v:any,origin:string,now=Date.now()):Gig{
 const band=short(v.band,100),title=short(v.title,160),location=short(v.location,480);
 const start=Number(v.start),end=Number(v.end);
 if(!band||!title||!location||!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<now||end<=start||start>now+366*86400000||end-start>86400000)throw Error('Enter a band, gig, location and valid future start/end times.');
 return {id:crypto.randomUUID(),band,title,location,start,end,crosspost:v.crosspost===true,songbook:new URL('/requests',origin).href,state:'scheduled'};
}
export function due(g:Gig,now:number){return g.state==='scheduled'&&now>=g.start&&now<g.end&&now-g.start<startWindow&&now>=(g.retryAt||0)}
export function announcement(g:Gig){
 return {content:[`**${g.band} is starting now!**`,g.title,g.location,`<t:${Math.floor(g.start/1000)}:F>`,g.songbook].join('\n'),allowed_mentions:{parse:[]}};
}
type Row={id:string;show_id:string};
async function rows(db:D1Database){return (await db.prepare("SELECT id,show_id FROM show_state WHERE id LIKE 'gig-announcement:%'").all<Row>()).results}
async function enabled(db:D1Database){return (await db.prepare('SELECT show_id FROM show_state WHERE id=?').bind(toggle).first<Row>())?.show_id==='on'}
async function cas(db:D1Database,id:string,raw:string,next:Gig){
 return (await db.prepare('UPDATE show_state SET show_id=? WHERE id=? AND show_id=?').bind(JSON.stringify(next),id,raw).run()).meta.changes===1;
}
export async function readPopupSettings(db:D1Database):Promise<PopupConfig>{
 const row=await db.prepare('SELECT show_id FROM show_state WHERE id=?').bind(popupSettings).first<Row>();
 try{const p=JSON.parse(row?.show_id||'{}');return {band:short(p.band,100),crosspost:p.crosspost===true}}catch{return {band:'',crosspost:false}}
}
export async function savePopupSettings(db:D1Database,v:unknown){
 const p=v as Partial<PopupConfig>;
 const settings={band:short(p?.band,100),crosspost:p?.crosspost===true};
 await db.prepare('INSERT INTO show_state(id,show_id) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id').bind(popupSettings,JSON.stringify(settings)).run();
}
export async function queuePopup(db:D1Database,c:Config,popup:PopupStart|null,origin:string,now=Date.now()){
 if(!popup||!configured(c)||!await enabled(db))return;
 const settings=await readPopupSettings(db);if(!settings.band)return;
 const existing=(await rows(db)).map(r=>JSON.parse(r.show_id) as Gig);
 // A scheduled performance takes precedence, including already-sent starts.
 if(existing.some(g=>!g.popupId&&now>=g.start&&now<g.end))return;
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('popup:'+popup.id));
 const id=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
 const g:Gig={id,popupId:popup.id,band:settings.band,title:'Pop-up performance',location:popup.location,start:now,end:now+startWindow,crosspost:settings.crosspost,songbook:new URL('/requests',origin).href,state:'scheduled'};
 await db.prepare('INSERT OR IGNORE INTO show_state(id,show_id) VALUES(?,?)').bind(prefix+id,JSON.stringify(g)).run();
}
export async function readSchedule(db:D1Database,c:Config){
 const data=(await rows(db)).map(r=>JSON.parse(r.show_id) as Gig).sort((a,b)=>a.start-b.start);
 // Only public announcement fields and delivery status, no credentials.
 return {configured:configured(c),enabled:await enabled(db),popup:await readPopupSettings(db),gigs:data.map(({messageId,retryAt,...g})=>g)};
}
export async function setEnabled(db:D1Database,on:boolean){
 await db.prepare('INSERT INTO show_state(id,show_id) VALUES(?,?) ON CONFLICT(id) DO UPDATE SET show_id=excluded.show_id').bind(toggle,on?'on':'off').run();
}
export async function addGig(db:D1Database,g:Gig){
 // Identical scheduled gig submissions do not create duplicate jobs.
 const existing=(await rows(db)).map(r=>JSON.parse(r.show_id) as Gig);
 if(existing.some(x=>x.start===g.start&&x.band.toLowerCase()===g.band.toLowerCase()&&x.title.toLowerCase()===g.title.toLowerCase()))throw Error('This gig is already scheduled.');
 if(existing.length>=100)throw Error('Remove old gigs before adding more.');
 // Deterministic key prevents simultaneous duplicate submissions across tabs.
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify([g.start,g.band.toLowerCase(),g.title.toLowerCase()])));
 g.id=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
 const r=await db.prepare('INSERT OR IGNORE INTO show_state(id,show_id) VALUES(?,?)').bind(prefix+g.id,JSON.stringify(g)).run();
 if(!r.meta.changes)throw Error('This gig is already scheduled.');
}
export async function removeGig(db:D1Database,id:string,now=Date.now()){
 const key=prefix+id,r=await db.prepare('SELECT show_id FROM show_state WHERE id=?').bind(key).first<Row>();
 if(!r)return;
 const g=JSON.parse(r.show_id) as Gig;
 if(g.popupId&&now<g.start+3600000)throw Error('This gig is still in its pop-up delivery window.');
 if(g.state==='working'||(g.state!=='scheduled'&&now<g.start+startWindow))throw Error('This gig has already started; wait until its delivery window ends.');
 await db.prepare('DELETE FROM show_state WHERE id=? AND show_id=?').bind(key,r.show_id).run();
}
async function discord(c:Config,path:string,method:string,body?:unknown){
 return fetch('https://discord.com/api/v10/channels/'+c.channel+path,{method,headers:{Authorization:'Bot '+c.token,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{}),redirect:'error',signal:AbortSignal.timeout(8000)});
}
export async function runGigChecks(db:D1Database,c:Config,now=Date.now(),popupId?:string){
 if(!configured(c)||!await enabled(db))return;
 const all=await rows(db);
 const activeScheduled=all.some(row=>{const g=JSON.parse(row.show_id) as Gig;return !g.popupId&&now>=g.start&&now<g.end});
 for(const row of all){
  const g=JSON.parse(row.show_id) as Gig;
  if(!due(g,now)||g.popupId&&(g.popupId!==popupId||activeScheduled))continue;
  const working={...g,state:'working' as const};
  const raw=JSON.stringify(working);
  if(!await cas(db,row.id,row.show_id,working))continue;
  if(!await enabled(db)){await cas(db,row.id,raw,g);continue}
  let result:Response;
  try{result=await discord(c,'/messages','POST',announcement(g))}
  catch{await cas(db,row.id,raw,{...g,state:'uncertain'});continue}
  if(result.status===429){
   const wait=Number(result.headers.get('Retry-After')||60);
   await cas(db,row.id,raw,{...g,retryAt:now+Math.max(1000,Number.isFinite(wait)?wait*1000:60000)});return;
  }
  if(!result.ok){await cas(db,row.id,raw,{...g,state:result.status>=500?'uncertain':'failed'});continue}
  const response=await result.json().catch(()=>null) as {id?:string;flags?:number}|null;
  if(!response?.id||!/^\d{17,22}$/.test(response.id)){await cas(db,row.id,raw,{...g,state:'uncertain'});continue}
  const sent:Gig={...g,state:'sent',messageId:response.id,followers:g.crosspost?'pending':'off'};
  if(!await cas(db,row.id,raw,sent))continue;
  if(g.crosspost){
   // Persist the original message first. Only this claimant publishes it;
   // uncertain cross-posts are not re-sent as new messages.
   let followers='unconfirmed';
   try{
    if(Number(response.flags)&1)followers='published';
    else{const p=await discord(c,'/messages/'+response.id+'/crosspost','POST');if(p.ok)followers='published'}
   }catch{}
   await cas(db,row.id,JSON.stringify(sent),{...sent,followers});
  }
 }
}
