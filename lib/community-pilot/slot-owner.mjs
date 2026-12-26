import {hashOwnerKey,readSlot} from './registry.mjs';
// Each Songbook deployment gets exactly one fixed SLOT_ID, fixed SLOT_ORIGIN,
// unique cookie signing secret, and its own DB binding. The public request
// cannot select a slot. Use the existing generic Songbook companion pairing.
// The registry hash is never the cookie signing secret.
export async function slotOwnerContext(request,env) {
 const slotId=Number(env.SLOT_ID);
 if(!env.REGISTRY||typeof env.SLOT_ORIGIN!=='string'||new URL(request.url).origin!==env.SLOT_ORIGIN||
    typeof env.SLOT_SESSION_SECRET!=='string'||env.SLOT_SESSION_SECRET.length<32)return null;
 const claim=await readSlot(env.REGISTRY,slotId,env.SLOT_ORIGIN);
 if(!claim)return null;
 return {name:claim.name,sessionSecret:env.SLOT_SESSION_SECRET,verifyOwner:async(value)=>{
  try{
   const actual=await hashOwnerKey(value),expected=claim.owner_hash;
   if(typeof expected!=='string'||expected.length!==actual.length)return false;
   let diff=0;for(let i=0;i<actual.length;i++)diff|=actual.charCodeAt(i)^expected.charCodeAt(i);
   return diff===0;
  }catch{return false;}
 }};
}
