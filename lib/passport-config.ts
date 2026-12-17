import {env} from 'cloudflare:workers';
// Optional deployment-specific Passport destination. Keep unconfigured in the starter.
export function passportOrigin(){
 const raw=(env as unknown as {PASSPORT_ORIGIN?:string}).PASSPORT_ORIGIN;
 try{const url=new URL(raw||'');return url.protocol==='https:'&&url.pathname==='/'&&!url.search&&!url.hash?url.origin:null}catch{return null}
}
