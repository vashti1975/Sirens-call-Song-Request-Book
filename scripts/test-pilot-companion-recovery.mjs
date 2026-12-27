import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {build} from 'esbuild';
import {claimSlot} from '../lib/community-pilot/registry.mjs';
import {recoverOwner} from '../lib/community-pilot/recovery.mjs';
import {slotOwnerContext} from '../lib/community-pilot/slot-owner.mjs';
const registry=new DatabaseSync(':memory:'),band=new DatabaseSync(':memory:');
function db(sql){
 function prepare(text,args=[]){return {bind(...values){return prepare(text,values)},async run(){return sql.prepare(text).run(...args)},async first(){return sql.prepare(text).get(...args)||null},async all(){return {results:sql.prepare(text).all(...args)}}}}
 return {prepare,async batch(items){sql.exec('BEGIN');try{const results=[];for(const item of items)results.push(await item.run());sql.exec('COMMIT');return results}catch(e){sql.exec('ROLLBACK');throw e}}};
}
registry.exec(readFileSync('lib/community-pilot/schema.sql','utf8'));
for(const f of ['002-session-generations.sql','003-owner-recovery.sql'])registry.exec(readFileSync('lib/community-pilot/'+f,'utf8'));
for(const f of readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort())band.exec(readFileSync('drizzle/'+f,'utf8'));
const origin='https://band.example.test',second='https://second.example.test',k=n=>n.toString(16).padStart(64,'0');
registry.prepare('INSERT INTO slots (id,origin,enabled) VALUES (1,?,1),(2,?,1)').run(origin,second);
const registryDb=db(registry);
assert.equal((await claimSlot(registryDb,'Fixture Band',k(1),100,k(2))).status,201);
assert.equal((await claimSlot(registryDb,'Other Band',k(3),101,k(4))).status,201);
const context=async(o=origin)=>slotOwnerContext(new Request(o+'/'),{REGISTRY:registryDb,SLOT_ID:o===origin?'1':'2',SLOT_ORIGIN:o,SLOT_SESSION_SECRET:'test-only-root-'.repeat(4)});
const before=await context(),other=await context(second);
assert.notEqual(before.companionScope,other.companionScope);
assert.notEqual(before.companionScope,before.ownerSessionSecret);
globalThis.TEST_ENV={DB:db(band),SONGBOOK_AUTH_MODE:'community-slot'};
globalThis.TEST_USER={email:'owner@songbook.invalid'};
const dir=mkdtempSync(join(tmpdir(),'community-pair-recovery-'));
try{
 await build({stdin:{resolveDir:process.cwd(),contents:"export * as midi from './app/api/midibard/route'; export * as manage from './app/api/midibard/manage/route'; export * as location from './app/api/midibard/location/route'; export {runWithCompanionScope,isCurrentCompanionHash} from './lib/companion-scope'; export {hashToken} from './lib/midibard'; export {readConnectionState} from './lib/connection-state';"},bundle:true,platform:'node',format:'esm',outfile:join(dir,'test.mjs'),plugins:[{name:'mocks',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'env',namespace:'env'}));b.onLoad({filter:/.*/,namespace:'env'},()=>({contents:'export const env=globalThis.TEST_ENV'}));b.onResolve({filter:/chatgpt-auth$/},()=>({path:'auth',namespace:'auth'}));b.onLoad({filter:/.*/,namespace:'auth'},()=>({contents:'export const getChatGPTUser=async()=>globalThis.TEST_USER'}));}}]});
 const m=await import(join(dir,'test.mjs'));
 const run=(c,fn)=>m.runWithCompanionScope(c?.companionScope,fn);
 const req=(path,token,body)=>new Request(origin+path,{method:body===undefined?'GET':'POST',headers:{Origin:origin,...(token?{Authorization:'Bearer '+token}:{}),'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const manage=async(c,action)=>run(c,()=>m.manage.POST(req('/api/midibard/manage',null,{action})));
 const status=async(c)=>run(c,()=>m.readConnectionState());
 const heartbeat=async(c,key)=>run(c,()=>m.midi.GET(req('/api/midibard',key)));
 const loc=async(c,key)=>run(c,()=>m.location.POST(req('/api/midibard/location',key,{location:{character:'Fixture Lead',text:'Fixture World, Fixture Zone'}})));
 const detected=async(c)=>(await (await run(c,()=>m.location.GET())).json()).detected;
 const initial=(await (await manage(before,'pair')).json()).token;
 assert.match(initial,/^[a-f0-9]{64}$/);
 assert.equal((await heartbeat(before,initial)).status,200);
 assert.equal((await loc(before,initial)).status,200);
 assert.equal((await status(before)).state,'working');
 assert.equal((await heartbeat(other,initial)).status,401);
 assert.equal((await heartbeat(undefined,initial)).status,401);
 assert.equal((await heartbeat(before,'x'.repeat(64))).status,401);
 assert.equal((await run(before,()=>m.midi.GET(new Request(origin+'/api/midibard',{headers:{Authorization:initial}})))).status,401);
 assert.ok(await detected(before));
 // A caller supplied scope header cannot create a trusted scope.
 assert.equal((await m.midi.GET(new Request(origin+'/api/midibard',{headers:{Authorization:'Bearer '+initial,'x-songbook-companion-scope':before.companionScope}}))).status,401);
 // Concurrent contexts cannot bleed across requests.
 const results=await Promise.all([heartbeat(before,initial),heartbeat(other,initial),heartbeat(undefined,initial)]);
 assert.deepEqual(results.map(r=>r.status),[200,401,401]);
 assert.equal((await recoverOwner(registryDb,'Fixture Band',k(2),k(5),k(6))).status,200);
 const after=await context();
 assert.equal(before.sessionSecret,after.sessionSecret,'listener sessions unchanged');
 assert.notEqual(before.companionScope,after.companionScope);
 assert.equal(other.companionScope,(await context(second)).companionScope);
 assert.equal((await heartbeat(after,initial)).status,401);
 assert.equal((await run(after,()=>m.midi.POST(req('/api/midibard',initial,{})))).status,401);
 assert.equal((await loc(after,initial)).status,401);
 assert.equal(await detected(after),null);
 assert.equal((await status(after)).state,'disconnected');
 const settings=await (await run(after,()=>m.manage.GET())).json();
 assert.equal(settings.connection.paired,0);
 assert.equal(settings.connection.lastSeen,null);
 assert.ok(!JSON.stringify(settings).includes(before.companionScope));
 assert.equal((await manage(after,'refresh')).status,409);
 const replacement=(await (await manage(after,'pair')).json()).token;
 assert.notEqual(initial,replacement);
 assert.equal((await status(after)).state,'waiting');
 assert.equal((await heartbeat(after,initial)).status,401);
 assert.equal((await heartbeat(after,replacement)).status,200);
 assert.equal((await status(after)).state,'working');
 // An upgraded slot deliberately rejects any legacy unscoped pairing. Standalone
 // owner-key mode retains its existing SHA256 digest and can continue normally.
 globalThis.TEST_ENV.SONGBOOK_AUTH_MODE='standalone';
 const legacy=await m.hashToken(k(7));
 assert.match(legacy,/^[a-f0-9]{64}$/);
 band.prepare("UPDATE midibard_connection SET token_hash=? WHERE id='owner'").run(legacy);
 assert.equal((await heartbeat(undefined,k(7))).status,200);
 globalThis.TEST_ENV.SONGBOOK_AUTH_MODE='community-slot';
 assert.equal((await heartbeat(after,k(7))).status,401);
 console.log('PASS: actual companion GET/POST/location routes, registry recovery revokes old keys; status and location hidden; new pairing works; standalone preserved; no cross-scope/header spoof or concurrent context leakage.');
}finally{registry.close();band.close();rmSync(dir,{recursive:true,force:true});delete globalThis.TEST_ENV;delete globalThis.TEST_USER}
