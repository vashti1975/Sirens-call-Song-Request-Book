import {env} from 'cloudflare:workers';
export async function passportAuthorized(r:Request){
 const key=(env as unknown as {PASSPORT_LINK_KEY?:string}).PASSPORT_LINK_KEY;
 const supplied=r.headers.get('authorization')?.replace(/^Bearer /,'')||'';
 if(!key||key.length<40||!supplied)return false;
 const utf=new TextEncoder();
 const [a,b]=await Promise.all([crypto.subtle.digest('SHA-256',utf.encode(key)),crypto.subtle.digest('SHA-256',utf.encode(supplied))]);
 const x=new Uint8Array(a),y=new Uint8Array(b);let diff=0;for(let i=0;i<x.length;i++)diff|=x[i]^y[i];
 return diff===0;
}
