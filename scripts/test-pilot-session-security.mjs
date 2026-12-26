import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Miniflare} from 'miniflare';
import {claimSlot,hashOwnerKey} from '../lib/community-pilot/registry.mjs';
import {slotOwnerContext} from '../lib/community-pilot/slot-owner.mjs';
import {communityAuth} from '../lib/community-auth.ts';
const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("local only")}}',compatibilityDate:'2026-05-15',d1Databases:['REGISTRY','BAND1','BAND2']});
try {
 const db=await mf.getD1Database('REGISTRY');
 await db.prepare(await readFile(new URL('../lib/community-pilot/schema.sql',import.meta.url),'utf8')).run();
 // Migrate a pre-existing claimed row as well as brand-new ones.
 const legacyHash=await hashOwnerKey('4'.repeat(64));
 await db.prepare("INSERT INTO slots(id,origin,enabled,name,name_key,owner_hash,claimed_at) VALUES(3,'https://legacy.example.test',1,'Legacy test','legacy test',?,100)").bind(legacyHash).run();
 for(const sql of (await readFile(new URL('../lib/community-pilot/002-session-generations.sql',import.meta.url),'utf8')).split('-- statement-breakpoint'))await db.prepare(sql.trim()).run();
 for(const sql of (await readFile(new URL('../lib/community-pilot/003-owner-recovery.sql',import.meta.url),'utf8')).split('-- statement-breakpoint'))await db.prepare(sql.trim()).run();
 const legacy=await db.prepare('SELECT * FROM slots WHERE id=3').first();
 assert.equal(legacy.owner_hash,legacyHash);assert.equal(legacy.claimed_at,100);
 assert.match(legacy.claim_generation,/^[a-f0-9]{64}$/);assert.match(legacy.owner_generation,/^[a-f0-9]{64}$/);
 const origins=['https://slot-1.example.test','https://slot-2.example.test'],keys=['1'.repeat(64),'2'.repeat(64)],secrets=['a'.repeat(64),'b'.repeat(64)];
 for(let i=0;i<2;i++)await db.prepare('INSERT INTO slots(id,origin,enabled) VALUES(?,?,1)').bind(i+1,origins[i]).run();
 const env=(i)=>({REGISTRY:db,SLOT_ID:String(i+1),SLOT_ORIGIN:origins[i],SLOT_SESSION_SECRET:secrets[i]});
 const login=(i,key,origin=origins[i])=>new Request(origins[i]+'/signin-with-chatgpt',{method:'POST',headers:{origin},body:new URLSearchParams({key})});
 const gate=async(i,req)=>{const c=await slotOwnerContext(req,env(i));return c?communityAuth(req,c.sessionSecret,c.verifyOwner,c.ownerSessionSecret):new Response('Unavailable',{status:503})};
 assert.equal((await gate(0,login(0,keys[0]))).status,503);
 for(let i=0;i<2;i++)assert.equal((await claimSlot(db,'Test Band '+i,keys[i])).id,i+1);
 const cookies=[];
 for(let i=0;i<2;i++){
  assert.equal((await gate(i,login(i,keys[1-i]))).status,401);
  assert.equal((await gate(i,login(i,secrets[i]))).status,401);
  assert.equal((await gate(i,login(i,keys[i],origins[1-i]))).status,403);
  const r=await gate(i,login(i,keys[i]));assert.equal(r.status,303);cookies.push(r.headers.get('set-cookie').split(';')[0]);
  const spoof=await gate(i,new Request(origins[i]+'/',{headers:{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@songbook.invalid'}}));assert.equal(spoof.headers.get('oai-authenticated-user-id'),null);
 }
 for(let i=0;i<2;i++){
  const accepted=await gate(i,new Request(origins[i]+'/',{headers:{cookie:cookies[i]}}));
  assert.equal(accepted.headers.get('oai-authenticated-user-id'),'owner');
  const rejected=await gate(i,new Request(origins[i]+'/',{headers:{cookie:cookies[1-i]}}));
  assert.equal(rejected.headers.get('oai-authenticated-user-id'),null);
  assert.equal((await gate(i,new Request(origins[1-i]+'/'))).status,503);
 }
 const listener=await gate(0,new Request(origins[0]+'/signin-with-chatgpt?return_to=%2Frequests',{method:'POST',headers:{origin:origins[0]},body:new URLSearchParams()}));
 const lc=listener.headers.get('set-cookie').split(';')[0];
 const l=await gate(0,new Request(origins[0]+'/requests',{headers:{cookie:lc}}));assert.match(l.headers.get('oai-authenticated-user-id'),/^listener-/);
 const other=await gate(1,new Request(origins[1]+'/requests',{headers:{cookie:lc}}));assert.equal(other.headers.get('oai-authenticated-user-id'),null);
 await db.prepare('UPDATE slots SET enabled=0 WHERE id=1').run();
 assert.equal((await gate(0,new Request(origins[0]+'/',{headers:{cookie:cookies[0]}}))).status,503);
 assert.equal((await gate(1,new Request(origins[1]+'/',{headers:{cookie:cookies[1]}}))).headers.get('oai-authenticated-user-id'),'owner');
 // Resume the same claim: pausing alone is not a reassignment.
 await db.prepare('UPDATE slots SET enabled=1 WHERE id=1').run();
 const request=(cookie,path='/')=>new Request(origins[0]+path,{headers:{cookie}});
 const identity=(r)=>r.headers.get('oai-authenticated-user-id');
 assert.equal(identity(await gate(0,request(cookies[0]))),'owner');
 const before=await db.prepare('SELECT claim_generation,owner_generation,claimed_at FROM slots WHERE id=1').first();
 // Credential recovery/rotation must revoke all old owner sessions, but not
 // listener profiles or the separate band's sessions. Rotation back must not resurrect cookies.
 const rotatedKey='3'.repeat(64);
 await db.prepare('UPDATE slots SET owner_hash=? WHERE id=1').bind(await hashOwnerKey(rotatedKey)).run();
 const after=await db.prepare('SELECT claim_generation,owner_generation FROM slots WHERE id=1').first();
 assert.equal(after.claim_generation,before.claim_generation);
 assert.notEqual(after.owner_generation,before.owner_generation);
 assert.equal(identity(await gate(0,request(cookies[0]))),null);
 assert.match(identity(await gate(0,request(lc,'/requests'))),/^listener-/);
 assert.equal((await gate(0,login(0,keys[0]))).status,401);
 const rotated=await gate(0,login(0,rotatedKey));assert.equal(rotated.status,303);
 const rotatedCookie=rotated.headers.get('set-cookie').split(';')[0];
 assert.equal(identity(await gate(0,request(rotatedCookie))),'owner');
 await db.prepare('UPDATE slots SET owner_hash=? WHERE id=1').bind(await hashOwnerKey(keys[0])).run();
 assert.equal(identity(await gate(0,request(cookies[0]))),null);
 assert.equal(identity(await gate(0,request(rotatedCookie))),null);
 const latest=(await gate(0,login(0,keys[0]))).headers.get('set-cookie').split(';')[0];
 // A genuine release/reclaim must invalidate both owner and listener sessions,
 // even with the same key and identical timestamp; a new registry generation is random.
 await db.prepare('UPDATE slots SET enabled=0,name=NULL,name_key=NULL,owner_hash=NULL,claimed_at=NULL WHERE id=1').run();
 const cleared=await db.prepare('SELECT claim_generation,owner_generation FROM slots WHERE id=1').first();
 assert.equal(cleared.claim_generation,null);assert.equal(cleared.owner_generation,null);
 await db.prepare('UPDATE slots SET enabled=1 WHERE id=1').run();
 assert.equal((await claimSlot(db,'Reassigned band',keys[0],before.claimed_at)).status,201);
 assert.equal(identity(await gate(0,request(latest))),null);
 assert.equal(identity(await gate(0,request(lc,'/requests'))),null);
 assert.equal(identity(await gate(1,new Request(origins[1]+'/',{headers:{cookie:cookies[1]}}))),'owner');
 const newCookie=(await gate(0,login(0,keys[0]))).headers.get('set-cookie').split(';')[0];
 assert.equal(identity(await gate(0,request(newCookie))),'owner');
 // Missing migration data must fail closed, not revert to the static root key.
 await db.prepare('UPDATE slots SET owner_generation=NULL WHERE id=1').run();
 assert.equal((await gate(0,request(newCookie))).status,503);
 console.log('PASS: cross-band and spoof rejection; pause/resume; owner rotation and rotation-back revocation; listener continuity during recovery; full claim recycling revocation; missing generation fails closed.');
}finally{await mf.dispose()}
