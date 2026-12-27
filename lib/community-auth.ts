// Independent Cloudflare deployment. Caller-supplied identity headers are never trusted.
const cookieName='__Host-songbook-session';
const ownerEmail='owner@songbook.invalid';
const enc=new TextEncoder();
const hex=(bytes:ArrayBuffer|Uint8Array)=>Array.from(new Uint8Array(bytes instanceof Uint8Array?bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer:bytes),b=>b.toString(16).padStart(2,'0')).join('');
const equal=(a:string,b:string)=>{if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0};
async function sign(secret:string,value:string){const k=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,enc.encode(value)));}
type Identity={id:string;email:string};
function safeReturn(value:string|null){
 if(value && /^\/passport-link\?state=[a-f0-9]{32}$/.test(value))return value;
 return value?.startsWith('/requests')?'/requests#my-profile':'/';
}
const cookie=(value:string,age:number)=>cookieName+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+age;
const redirect=(to:string,value?:string,age=0)=>new Response(null,{status:303,headers:{Location:to,'Cache-Control':'no-store',...(value!==undefined?{'Set-Cookie':cookie(value,age)}:{})}});
const error=(msg:string,status:number)=>new Response(msg,{status,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'}});
async function issue(secret:string,id:string,seconds:number){const value=id+'.'+(Math.floor(Date.now()/1000)+seconds);return value+'.'+await sign(secret,value);}
async function identity(request:Request,secret:string,ownerSessionSecret:string):Promise<Identity|null>{
 const token=request.headers.get('cookie')?.match(/(?:^|;\s*)__Host-songbook-session=([^;]+)/)?.[1]||'';
 const [id,expiry,signature,...rest]=token.split('.');
 if(rest.length||!id||!expiry||!signature||!/^(owner|listener-[a-f0-9-]{36})$/.test(id)||!/^\d{10}$/.test(expiry)||Number(expiry)<=Date.now()/1000)return null;
 if(!equal(signature,await sign(id==='owner'?ownerSessionSecret:secret,id+'.'+expiry)))return null;
 return {id,email:id==='owner'?ownerEmail:id+'@songbook.invalid'};
}
export async function communityAuth(request:Request,secret:string|undefined,verifyOwner?:(key:string)=>Promise<boolean>,ownerSessionSecret=secret):Promise<Request|Response>{
 const url=new URL(request.url),headers=new Headers(request.headers);
 for(const key of [...headers.keys()])if(key.startsWith('oai-authenticated-user-'))headers.delete(key);
 if(!secret||secret.length<32||!ownerSessionSecret||ownerSessionSecret.length<32)return error('Songbook setup incomplete: configure a random owner secret of at least 32 characters.',503);
 const current=await identity(request,secret,ownerSessionSecret);
 if(url.pathname==='/signin-with-chatgpt'){
  const back=safeReturn(url.searchParams.get('return_to')),listener=back.startsWith('/requests');
  // A new browser identity cannot recover a collection from another browser.
  // Keep the validated Passport state intact without asking fans for an owner key.
  if(back.startsWith('/passport-link?')){
   if(request.method!=='GET')return error('Open the original Passport link to continue.',405);
   if(current)return redirect(back);
   return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Link your collection</title>
    <main><h1>Open your original Songbook profile</h1>
    <p>This collection belongs to the browser where you created your Songbook profile. Open the Passport link in that same browser and device.</p>
    <p><a href="${back}">Try the Passport link again</a></p></main></html>`,
    {headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"}});
  }
  if(request.method==='GET'){
   if(current&&(listener||current.id==='owner'))return redirect(back);
   const body=listener?'Create a private profile for this browser. Clearing your browser cookies or changing devices loses access.':'Enter your Songbook owner key.';
   const field=listener?'':'<label>Owner key <input name="key" type="password" autocomplete="current-password" required maxlength="512"></label>';
   return new Response('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Songbook sign in</title><style>body{background:#18202d;color:#f6f7fb;font:16px system-ui;padding:24px}main{max-width:360px;margin:10vh auto}input,button{font:inherit;display:block;margin:12px 0;padding:10px;width:100%;box-sizing:border-box}a{color:#a7e3dc}</style><main><h1>Songbook '+(listener?'profile':'owner sign in')+'</h1><p>'+body+'</p><form method="post">'+field+'<button>Continue</button></form><a href="/requests">Song requests</a></main></html>',{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none';style-src 'unsafe-inline';form-action 'self';frame-ancestors 'none'"}});
  }
  if(request.method!=='POST'||request.headers.get('origin')!==url.origin)return error('Invalid sign-in request.',403);
  if(Number(request.headers.get('content-length')||0)>4096)return error('Form too large.',413);
  if(listener){if(current)return redirect(back);const age=365*86400;return redirect(back,await issue(secret,'listener-'+crypto.randomUUID(),age),age);}
  const form=await request.formData().catch(()=>null);
  const key=form?.get('key');if(typeof key!=='string'||key.length>512||!(verifyOwner?await verifyOwner(key):equal(await sign(secret,key),await sign(secret,secret))))return error('Incorrect owner key. Return to the sign-in page and try again.',401);
  const age=12*3600;return redirect('/',await issue(ownerSessionSecret,'owner',age),age);
 }
 if(url.pathname==='/signout-with-chatgpt')return redirect('/requests','',0);
 if(current){headers.set('oai-authenticated-user-id',current.id);headers.set('oai-authenticated-user-email',current.email);}
 return new Request(request,{headers});
}
