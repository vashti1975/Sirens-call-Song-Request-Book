// Tab-scoped drafts survive refresh without putting credentials in localStorage
// or the database. Restoring a draft never connects or starts playback.
const key='songbook-midibard-api-session';
export type ApiDraft={url:string;token:string};
export function readApiDraft():ApiDraft|null{
 try{
  const raw=sessionStorage.getItem(key);
  if(!raw)return null;
  const value=JSON.parse(raw);
  if(!value||typeof value.url!=='string'||typeof value.token!=='string'||value.url.length>500||value.token.length>1024)return null;
  return {url:value.url,token:value.token};
 }catch{return null;}
}
export function saveApiDraft(value:ApiDraft):boolean{
 try{sessionStorage.setItem(key,JSON.stringify(value));return true;}catch{return false;}
}
export function clearApiDraft():boolean{
 try{sessionStorage.removeItem(key);return true;}catch{return false;}
}
