import {passportOrigin} from '../../../lib/passport-config';
import {env} from 'cloudflare:workers';
import {getChatGPTUser} from '../../chatgpt-auth';
import {listenerData,listenerUserId} from '../../../lib/listener';
import {sameOrigin,privateHeaders} from '../../../lib/owner';
export const dynamic='force-dynamic';
const encode=(b:Uint8Array)=>{let s='';for(let i=0;i<b.length;i+=8192)s+=String.fromCharCode(...b.subarray(i,i+8192));return btoa(s).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')};
export async function POST(r:Request){
 if(!sameOrigin(r))return new Response('Invalid origin',{status:403,headers:privateHeaders});
 const user=await getChatGPTUser();
 if(!user||!await listenerUserId())return new Response('Create or sign in to your original Songbook listener profile first.',{status:401,headers:privateHeaders});
 const key=(env as unknown as {PASSPORT_LINK_KEY?:string}).PASSPORT_LINK_KEY;
 const state=String((await r.formData()).get('state')||'');
 if(!key||key.length<40||!/^[a-f0-9]{32}$/.test(state))return new Response('Link unavailable. Restart from Passport.',{status:400,headers:privateHeaders});
 const snapshot=await listenerData();
 if(!snapshot.enabled)return new Response('No listener profile found.',{status:404,headers:privateHeaders});
 const created=await env.DB!.prepare('SELECT created_at FROM listener_profiles WHERE user_id=?').bind(user.userId).first<{created_at:number}>();
 const utf=new TextEncoder();
 const payload=encode(utf.encode(JSON.stringify({uid:user.userId,state,sourceCreatedAt:created?.created_at,aud:'tramatic-passport',exp:Math.floor(Date.now()/1000)+300,snapshot})));
 const k=await crypto.subtle.importKey('raw',utf.encode(key),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const proof=payload+'.'+encode(new Uint8Array(await crypto.subtle.sign('HMAC',k,utf.encode(payload))));
 const nonce=crypto.randomUUID();
 const dest=passportOrigin();if(!dest)return new Response('Passport is not configured.',{status:503,headers:privateHeaders});
 return new Response('<!doctype html><meta name="viewport" content="width=device-width"><p>Returning to Passport…</p><form id="copy" method="post" action="'+dest+'/api/link"><input type="hidden" name="proof" value="'+proof+'"><button>Continue</button></form><script nonce="'+nonce+'">document.getElementById("copy").submit()</script>',{headers:{...privateHeaders,'Content-Type':'text/html; charset=utf-8','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+nonce+"'; form-action "+dest+"; frame-ancestors 'none'; base-uri 'none'"}});
}
