import {hashOwnerKey,readSlot} from './registry.mjs';
// Each Songbook deployment gets exactly one fixed SLOT_ID, fixed SLOT_ORIGIN,
// unique cookie signing secret, and its own DB binding. The public request
// cannot select a slot. Use the existing generic Songbook companion pairing.
// The runtime root remains a Worker secret. Registry generations are nonsecret
// revocation inputs; never use a database value by itself as a signing key.
const encoder=new TextEncoder();
const validGeneration=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
async function derive(root,fields) {
 const key=await crypto.subtle.importKey('raw',encoder.encode(root),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const bytes=await crypto.subtle.sign('HMAC',key,encoder.encode(JSON.stringify(fields)));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function slotOwnerContext(request,env) {
 const slotId=Number(env.SLOT_ID);
 if(!env.REGISTRY||typeof env.SLOT_ORIGIN!=='string'||new URL(request.url).origin!==env.SLOT_ORIGIN||
    typeof env.SLOT_SESSION_SECRET!=='string'||env.SLOT_SESSION_SECRET.length<32)return null;
 const claim=await readSlot(env.REGISTRY,slotId,env.SLOT_ORIGIN);
 if(!claim||!validGeneration(claim.claim_generation)||!validGeneration(claim.owner_generation)||!validGeneration(claim.owner_hash))return null;
 const scope=['songbook-community-session-v2',slotId,env.SLOT_ORIGIN,claim.claim_generation];
 const [sessionSecret,ownerSessionSecret,companionScope]=await Promise.all([
  derive(env.SLOT_SESSION_SECRET,[...scope,'listener']),
  derive(env.SLOT_SESSION_SECRET,[...scope,'owner',claim.owner_generation,claim.owner_hash]),
  derive(env.SLOT_SESSION_SECRET,[...scope,'companion',claim.owner_generation,claim.owner_hash])
 ]);
 return {name:claim.name,sessionSecret,ownerSessionSecret,companionScope,verifyOwner:async(value)=>{
  try{
   const actual=await hashOwnerKey(value),expected=claim.owner_hash;
   if(typeof expected!=='string'||expected.length!==actual.length)return false;
   let diff=0;for(let i=0;i<actual.length;i++)diff|=actual.charCodeAt(i)^expected.charCodeAt(i);
   return diff===0;
  }catch{return false;}
 }};
}
