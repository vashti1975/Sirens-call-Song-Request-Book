import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {Miniflare} from 'miniflare';
import {claimSlot,hashOwnerKey} from '../lib/community-pilot/registry.mjs';
const base=fileURLToPath(new URL('../',import.meta.url));
const origins=['https://pilot-one.example.test','https://pilot-two.example.test'];
const keys=['1'.repeat(64),'2'.repeat(64)];
const moduleRoot=path.join(base,'dist/server');
const modules=[{type:'ESModule',path:path.join(moduleRoot,'index.js')},...(await readdir(moduleRoot,{recursive:true})).filter(f=>f.endsWith('.js')&&f!=='index.js').map(f=>({type:'ESModule',path:path.join(moduleRoot,f)}))];
const workers=origins.map((origin,i)=>({
 name:'slot'+(i+1),routes:[new URL(origin).hostname+'/*'],modules,
 modulesRoot:moduleRoot,
 compatibilityDate:'2026-05-15',compatibilityFlags:['nodejs_compat'],
 d1Databases:{DB:'local-band-'+(i+1),REGISTRY:'local-registry'},
 bindings:{SONGBOOK_AUTH_MODE:'community-slot',SLOT_ID:String(i+1),SLOT_ORIGIN:origin,SLOT_SESSION_SECRET:String(i+5).repeat(64)}
}));
const mf=new Miniflare({workers});
try {
 const db=await mf.getD1Database('REGISTRY','slot1');
 await db.prepare(await readFile(new URL('../lib/community-pilot/schema.sql',import.meta.url),'utf8')).run();
 for(const sql of (await readFile(new URL('../lib/community-pilot/002-session-generations.sql',import.meta.url),'utf8')).split('-- statement-breakpoint'))await db.prepare(sql.trim()).run();
 for(const sql of (await readFile(new URL('../lib/community-pilot/003-owner-recovery.sql',import.meta.url),'utf8')).split('-- statement-breakpoint'))await db.prepare(sql.trim()).run();
 for(let i=0;i<2;i++){
  const dbi=await mf.getD1Database('DB','slot'+(i+1));
  for(const file of (await readdir(path.join(base,'drizzle'))).filter(f=>f.endsWith('.sql')).sort()){
   const sql=await readFile(path.join(base,'drizzle',file),'utf8');
   const commands=sql.split(/--> statement-breakpoint|;\s*(?:\r?\n|$)/).map(s=>s.trim()).filter(s=>s&&!/^--[^\n]*$/.test(s));
   for(const command of commands)await dbi.prepare(command).run();
  }
  await db.prepare('INSERT INTO slots(id,origin,enabled) VALUES(?,?,1)').bind(i+1,origins[i]).run();
 }
 const call=(i,p,init)=>mf.dispatchFetch(origins[i]+p,init);
 assert.equal((await call(0,'/api/catalog')).status,503);
 for(let i=0;i<2;i++)assert.equal((await claimSlot(db,'Band '+i,keys[i])).id,i+1);
 const cookies=[];
 for(let i=0;i<2;i++){
  const response=await call(i,'/signin-with-chatgpt',{method:'POST',headers:{origin:origins[i]},body:new URLSearchParams({key:keys[i]}),redirect:'manual'});
  assert.equal(response.status,303);cookies[i]=response.headers.get('set-cookie').split(';')[0];
  assert.equal((await call(i,'/api/manage',{headers:{cookie:cookies[i]}})).status,200);
 }
 assert.equal((await call(1,'/api/manage',{headers:{cookie:cookies[0]}})).status,403);
 const post=await call(0,'/api/manage',{method:'POST',headers:{origin:origins[0],cookie:cookies[0],'Content-Type':'application/json'},body:JSON.stringify({title:'Pilot isolation check',artist:'Test fixture',set:'Rock/Metal',note:''})});
 assert.equal(post.status,200,await post.clone().text());
 const a=await (await call(0,'/api/catalog')).json(),b=await (await call(1,'/api/catalog')).json();
 assert.equal(a.songs.length,1);assert.equal(b.songs.length,0);
 assert.equal((await call(1,'/api/manage',{headers:{'oai-authenticated-user-id':'owner','oai-authenticated-user-email':'owner@songbook.invalid'}})).status,403);
 const pair=async(i,cookie)=>{const response=await call(i,'/api/midibard/manage',{method:'POST',headers:{origin:origins[i],cookie,'Content-Type':'application/json'},body:JSON.stringify({action:'pair'})});assert.equal(response.status,200,await response.clone().text());return (await response.json()).token;};
 const heartbeat=(i,token)=>call(i,'/api/midibard',{headers:{Authorization:'Bearer '+token}});
 const token=await pair(0,cookies[0]),token2=await pair(1,cookies[1]);
 assert.equal((await heartbeat(0,token)).status,200);
 assert.equal((await heartbeat(1,token2)).status,200);
 assert.equal((await heartbeat(1,token)).status,401);
 const listener=await call(0,'/signin-with-chatgpt?return_to=%2Frequests',{method:'POST',headers:{origin:origins[0]},body:new URLSearchParams(),redirect:'manual'});
 assert.equal(listener.status,303);const lc=listener.headers.get('set-cookie').split(';')[0];
 const rotatedKey='3'.repeat(64);
 await db.prepare('UPDATE slots SET owner_hash=? WHERE id=1').bind(await hashOwnerKey(rotatedKey)).run();
 assert.equal((await call(0,'/api/manage',{headers:{cookie:cookies[0]}})).status,403);
 assert.equal((await heartbeat(0,token)).status,401);
 assert.equal((await heartbeat(1,token2)).status,200);
 const listenerCheck=await call(0,'/signin-with-chatgpt?return_to=%2Frequests',{headers:{cookie:lc},redirect:'manual'});
 assert.equal(listenerCheck.status,303);
 assert.equal((await call(1,'/api/manage',{headers:{cookie:cookies[1]}})).status,200);
 const newLogin=await call(0,'/signin-with-chatgpt',{method:'POST',headers:{origin:origins[0]},body:new URLSearchParams({key:rotatedKey}),redirect:'manual'});
 assert.equal(newLogin.status,303);
 const newCookie=newLogin.headers.get('set-cookie').split(';')[0];
 assert.equal((await call(0,'/api/manage',{headers:{cookie:newCookie}})).status,200);
 const replacement=await pair(0,newCookie);
 assert.equal((await heartbeat(0,replacement)).status,200);
 assert.equal((await heartbeat(0,token)).status,401);
 await db.prepare('UPDATE slots SET enabled=0,name=NULL,name_key=NULL,owner_hash=NULL,claimed_at=NULL WHERE id=1').run();
 assert.equal((await call(0,'/api/manage',{headers:{cookie:newCookie}})).status,503);
 await db.prepare('UPDATE slots SET enabled=1 WHERE id=1').run();
 assert.equal((await claimSlot(db,'Reassigned synthetic band',rotatedKey)).status,201);
 assert.equal((await call(0,'/api/manage',{headers:{cookie:newCookie}})).status,403);
 assert.equal((await call(1,'/api/manage',{headers:{cookie:cookies[1]}})).status,200);
 assert.equal((await heartbeat(0,replacement)).status,401);
 assert.equal((await heartbeat(1,token2)).status,200);
 console.log('PASS: companion keys are scoped and revoked across owner rotation/reassignment, listener continuity preserved, separate band unchanged at built Worker API.');
 console.log('PASS: owner rotation and reassignment invalidate old cookies at actual built Worker API; other slot unaffected.');
 console.log('PASS: built Worker routes, two migrated independent databases, registered owner login, cross-band cookie denial, catalog isolation, spoof rejection.');
}finally{await mf.dispose()}
