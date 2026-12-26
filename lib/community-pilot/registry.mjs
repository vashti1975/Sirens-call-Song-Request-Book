const enc = new TextEncoder();
const keyPattern = /^[a-f0-9]{64}$/;
const hex = bytes => Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const key = () => hex(crypto.getRandomValues(new Uint8Array(32)));
export async function hashOwnerKey(value) {
  if (typeof value !== 'string' || !keyPattern.test(value)) throw new Error('Invalid recovery key.');
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(value))));
}
function validOrigin(value) {
  try { const u=new URL(value); return u.protocol==='https:' && u.origin===value && !u.username && !u.password; } catch { return false; }
}
function normalizeName(raw) {
  if (typeof raw !== 'string') return null;
  const name=raw.normalize('NFKC').trim().replace(/\s+/gu,' ');
  if(name.length<2||name.length>64||/[\p{C}<>]/u.test(name))return null;
  return {name,nameKey:name.toLowerCase()};
}
// No administrative API token is held by the public Worker. A slot is pre-provisioned
// and verified before enabling it. The single conditional UPDATE allocates it atomically.
export async function claimSlot(db,rawName,ownerKey,now=Date.now()) {
  const label=normalizeName(rawName);
  if(!label || !keyPattern.test(ownerKey))return {status:400,error:'Enter a band name and valid owner key.'};
  const hash=await hashOwnerKey(ownerKey);
  const existing=await db.prepare('SELECT id,origin,name FROM slots WHERE owner_hash=? AND name_key=? AND enabled=1').bind(hash,label.nameKey).first();
  if(existing)return validOrigin(existing.origin)?{status:200,...existing}:{status:503,error:'Slot not ready.'};
  const row=await db.prepare(`UPDATE slots SET name=?,name_key=?,owner_hash=?,claimed_at=?
    WHERE id=(SELECT id FROM slots WHERE enabled=1 AND owner_hash IS NULL ORDER BY id LIMIT 1)
    AND enabled=1 AND owner_hash IS NULL
    AND NOT EXISTS(SELECT 1 FROM slots WHERE name_key=? OR owner_hash=?)
    RETURNING id,origin,name`).bind(label.name,label.nameKey,hash,now,label.nameKey,hash).first();
  if(row && validOrigin(row.origin))return {status:201,...row};
  if(row)return {status:503,error:'Slot not ready.'};
  const retry=await db.prepare('SELECT id,origin,name FROM slots WHERE owner_hash=? AND name_key=? AND enabled=1').bind(hash,label.nameKey).first();
  if(retry && validOrigin(retry.origin))return {status:200,...retry};
  const exists=await db.prepare('SELECT id FROM slots WHERE name_key=? OR owner_hash=?').bind(label.nameKey,hash).first();
  return exists?{status:409,error:'Name or owner key is already in use.'}:{status:503,error:'The free pilot is full. No payment or upgrade is required; try again when registration reopens.'};
}
// Only used by the corresponding slot Worker through an internal service binding
// or a read-only registry binding; never expose this object to a public response.
export async function readSlot(db,slotId,origin) {
  if(!Number.isInteger(slotId)||slotId<1||slotId>5||!validOrigin(origin))return null;
  return db.prepare('SELECT id,name,owner_hash,claim_generation,owner_generation FROM slots WHERE id=? AND origin=? AND enabled=1 AND owner_hash IS NOT NULL').bind(slotId,origin).first();
}
const escape=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x]);
const headers={'Cache-Control':'no-store','Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src https://challenges.cloudflare.com; frame-src https://challenges.cloudflare.com; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
function page(title,body,status=200) {
 return new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escape(title)}</title><style>:root{color-scheme:dark;font:16px system-ui;background:#101520;color:#eef4f5}body{margin:0}main{max-width:560px;margin:8vh auto;padding:24px}h1{color:#81dfd1;font-size:1.8rem}label{display:block;margin:18px 0 8px}input,button{display:block;width:100%;font:inherit;padding:12px;box-sizing:border-box;border-radius:8px;border:1px solid #526175;background:#1d293b;color:#fff}button,.primary{display:block;margin-top:16px;background:#7ee5d6;color:#10262b;padding:12px;border-radius:8px;text-decoration:none;font-weight:700;text-align:center}a{color:#9fe3db}p{line-height:1.6}code{overflow-wrap:anywhere}input[readonly]{font-family:monospace;font-size:14px}</style></head><body><main><h1>${escape(title)}</h1>${body}</main></body></html>`,{status,headers});
}
async function readForm(req) {
 if(!req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded')||!req.body)return null;
 const reader=req.body.getReader();const decoder=new TextDecoder();let bytes=0,text='';
 try{while(true){const part=await reader.read();if(part.done)break;bytes+=part.value.byteLength;if(bytes>16384){await reader.cancel();return null;}text+=decoder.decode(part.value,{stream:true});}text+=decoder.decode();return new URLSearchParams(text);}finally{reader.releaseLock();}
}
async function verifyTurnstile(env,token,host) {
 if(!env.TURNSTILE_SECRET||!token||token.length>2048)return false;
 try {
  const r=await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify',{method:'POST',body:new URLSearchParams({secret:env.TURNSTILE_SECRET,response:token}),signal:AbortSignal.timeout(5000)});
  const x=await r.json();return x.success===true&&x.hostname===host&&x.action==='register';
 } catch{return false;}
}
function registrationForm(env,ownerKey,name='',message='',status=200) {
 return page("Create your band's Songbook",`${message?'<p role="alert">'+escape(message)+'</p>':''}<p>Use your browser on Windows, Mac or Linux. No website installer or separate hosting account.</p><form method="post" action="/register"><label for="band">Band name</label><input id="band" name="name" maxlength="64" required value="${escape(name)}"><label for="owner">Your private owner/recovery key</label><input id="owner" name="owner" value="${escape(ownerKey)}" autocomplete="off" spellcheck="false" required pattern="[a-f0-9]{64}" maxlength="64"><p>Save this private key in your password manager before continuing. It lets you sign in on other computers. Never share it with listeners. If retrying, paste your previously saved key here.</p><script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer></script><div class="cf-turnstile" data-sitekey="${escape(env.TURNSTILE_SITE_KEY)}" data-action="register"></div><button>Create Songbook</button></form>`,status);
}
export function createRegistry(verify=verifyTurnstile) {
 return {async fetch(req,env) {
  const url=new URL(req.url);
  if(!env.REGISTRY||env.REGISTRATION_OPEN!=='true'||!env.TURNSTILE_SITE_KEY||!env.TURNSTILE_SECRET)return page('Registration paused','<p>The free pilot is not accepting registrations yet.</p>',503);
  if(req.method==='GET'&&url.pathname==='/')return registrationForm(env,key());
  if(req.method!=='POST'||url.pathname!=='/register')return page('Not found','<p>Return to the registration page.</p>',404);
  if(req.headers.get('origin')!==url.origin)return page('Request refused','<p>Open the registration page directly.</p>',403);
  try {
   const form=await readForm(req);if(!form)return page('Invalid form','<p>Return to registration and try again.</p>',400);
   const owner=form.get('owner')||'',name=form.get('name')||'';
   if(!keyPattern.test(owner)||!normalizeName(name))return page('Invalid input','<p>Return to registration and enter a valid band name.</p>',400);
   if(!await verify(env,form.get('cf-turnstile-response'),url.hostname))return registrationForm(env,owner,name,'Verification expired. Please try again.');
   const result=await claimSlot(env.REGISTRY,name,owner);
   if(result.status>=400)return registrationForm(env,owner,name,result.error,result.status);
   return page('Your Songbook is ready',`<p><strong>${escape(result.name)}</strong></p><a class="primary" href="${escape(result.origin)}">Open owner Songbook</a><p>Listener link: <a href="${escape(result.origin)}/requests">${escape(result.origin)}/requests</a></p><p>Sign in using the private key you saved. Install only the SongbookSync companion through Dalamud, then follow the website's pairing instructions.</p>`,result.status);
  }catch{return page('Registration temporarily unavailable','<p>Please try again later using your saved owner key. No paid plan will be activated.</p>',503);}
 }};
}
export default createRegistry();
