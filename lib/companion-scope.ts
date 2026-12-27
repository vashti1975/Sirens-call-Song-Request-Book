import { AsyncLocalStorage } from 'node:async_hooks';
import { env } from 'cloudflare:workers';

// The scope is derived by the trusted Worker from its fixed slot and registry
// generations, never from a header, query parameter, or JSON supplied by a client.
const scopes=new AsyncLocalStorage<string|undefined>();
const valid=/^[a-f0-9]{64}$/;
export function runWithCompanionScope<T>(scope:string|undefined,run:()=>T):T{
 return scopes.run(scope,run);
}
export function companionScopeRequired(){
 return (env as unknown as {SONGBOOK_AUTH_MODE?:string}).SONGBOOK_AUTH_MODE==='community-slot';
}
function prefix(){
 const scope=scopes.getStore();
 return typeof scope==='string'&&valid.test(scope)?'community-v1:'+scope+':':null;
}
export function scopeCompanionHash(hash:string){
 if(!valid.test(hash))throw new Error('Invalid companion hash');
 if(!companionScopeRequired())return hash;
 const current=prefix();
 if(!current)throw new Error('Community companion scope unavailable');
 return current+hash;
}
export function isCurrentCompanionHash(hash:string|null|undefined){
 if(typeof hash!=='string')return false;
 if(!companionScopeRequired())return valid.test(hash);
 const current=prefix();
 return !!current&&hash.startsWith(current)&&valid.test(hash.slice(current.length));
}
