import {build} from 'esbuild';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const dir=mkdtempSync(join(tmpdir(),'poll-safety-'));
try{
 await build({stdin:{contents:"export * from './lib/adaptive-poll.ts';export * from './lib/read-cache.ts';",resolveDir:process.cwd()},outfile:join(dir,'test.mjs'),bundle:true,platform:'node',format:'esm'});
 const {startPolling,withReadCache,readOnce}=await import(join(dir,'test.mjs'));
 const windowMock=new EventTarget(),documentMock=new EventTarget();documentMock.visibilityState='visible';globalThis.window=windowMock;globalThis.document=documentMock;
 const realSet=setTimeout,realClear=clearTimeout;const timers=new Map();let id=0;globalThis.setTimeout=(callback,delay)=>{const key=++id;timers.set(key,{callback,delay});return key;};globalThis.clearTimeout=key=>timers.delete(key);
 const settle=async()=>{for(let i=0;i<12;i++)await Promise.resolve();};
 const tick=async()=>{assert.equal(timers.size,1);const [key,value]=[...timers][0];timers.delete(key);value.callback();await settle();};
 let calls=0,ok=true;let stop=startPolling(async()=>{calls++;return ok;});await settle();assert.equal(calls,1);assert.equal([...timers.values()][0].delay,5000);
 documentMock.visibilityState='hidden';await tick();assert.equal([...timers.values()][0].delay,60000,'inactive listener tabs refresh less often');documentMock.visibilityState='visible';documentMock.dispatchEvent(new Event('visibilitychange'));await settle();assert.equal([...timers.values()][0].delay,5000);
 ok=false;await tick();assert.equal([...timers.values()][0].delay,10000);await tick();assert.equal([...timers.values()][0].delay,20000);ok=true;await tick();assert.equal([...timers.values()][0].delay,5000,'recovery resets outage delay');stop();assert.equal(timers.size,0);
 documentMock.visibilityState='hidden';stop=startPolling(async()=>true,{background:true});await settle();assert.equal([...timers.values()][0].delay,5000,'owner request sounds keep refreshing while the game has focus');stop();
 let resolve;calls=0;stop=startPolling(()=>{calls++;return new Promise(done=>resolve=done);});windowMock.dispatchEvent(new Event('focus'));windowMock.dispatchEvent(new Event('focus'));assert.equal(calls,1,'focus cannot overlap an active poll');stop();resolve(true);await settle();assert.equal(timers.size,0,'stopped polls cannot restart after an outstanding response');globalThis.setTimeout=realSet;globalThis.clearTimeout=realClear;
 let reads=0;await withReadCache(async()=>{const [a,b]=await Promise.all([readOnce('same',async()=>{reads++;return 'alice';}),readOnce('same',async()=>{reads++;return 'wrong';})]);assert.equal(a,'alice');assert.equal(b,'alice');});assert.equal(reads,1);
 const [alice,bob]=await Promise.all(['alice','bob'].map(user=>withReadCache(async()=>readOnce('profile',async()=>{await Promise.resolve();return user;}))));assert.deepEqual([alice,bob],['alice','bob'],'request caches cannot share private state');assert.equal(await readOnce('same',async()=>'fresh'),'fresh','work outside a GET context is not cached');
 console.log('PASS: inactive listener throttling, immediate focus recovery, outage backoff/reset, owner background refresh, no overlap or restarts after cleanup, request-local reuse and concurrent account isolation.');
}finally{delete globalThis.window;delete globalThis.document;rmSync(dir,{recursive:true,force:true});}
