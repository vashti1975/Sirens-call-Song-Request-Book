import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const code=ts.transpileModule(readFileSync('app/use-request-alert.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function harness(allowed){
 let cleanup;let tones=0;let closed=0;let current;
 const window=new EventTarget();
 const makeNode=()=>({connect(){},disconnect(){}});
 class AudioContext {
  constructor(){this.state='suspended';this.currentTime=0;this.destination={};current=this;}
  resume(){if(allowed){this.state='running';this.onstatechange?.();}return Promise.resolve();}
  close(){closed++;this.state='closed';return Promise.resolve();}
  createOscillator(){return {...makeNode(),frequency:{},start(){tones++;},stop(){}};}
  createGain(){return {...makeNode(),gain:{setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}}};}
 }
 const react={useRef:(current)=>({current}),useState:(initial)=>[initial,()=>{}],useCallback:(fn)=>fn,useEffect:(effect)=>{cleanup=effect();}};
 const exports={};
 vm.runInNewContext(code,{exports,require:(name)=>{assert.equal(name,'react');return react},window,AudioContext});
 const hook=exports.useRequestAlert();
 return {hook,window,allow:()=>{allowed=true},suspend:()=>{current.state='suspended';current.onstatechange?.()},tones:()=>tones,clean:()=>cleanup(),closed:()=>closed};
}
const wait=()=>new Promise(resolve=>setImmediate(resolve));
const normal=harness(true);
normal.hook.observe(['old']);assert.equal(normal.tones(),0,'no chime for existing requests');
normal.hook.observe(['old','new']);assert.equal(normal.tones(),3,'new request rings without manual enable');
normal.hook.observe(['old','new']);normal.hook.observe([]);normal.hook.observe(['old']);assert.equal(normal.tones(),3,'no replay for known requests');
normal.hook.test();assert.equal(normal.tones(),6,'test rings');
normal.suspend();normal.hook.observe(['another']);assert.equal(normal.tones(),9,'new requests rearm suspended audio');
normal.hook.observe(["another","third","fourth"]);assert.equal(normal.tones(),15,"two distinct arrivals both chime");
normal.clean();assert.equal(normal.closed(),1);
const blocked=harness(false);
blocked.hook.observe(['old']);blocked.hook.observe(['old','new']);assert.equal(blocked.tones(),0,'browser blocks audio');
blocked.hook.observe(['old','new','another']);
blocked.allow();blocked.window.dispatchEvent(new Event('pointerup'));await wait();assert.equal(blocked.tones(),6,'ordinary interaction unlocks pending alert');
blocked.window.dispatchEvent(new Event('keydown'));assert.equal(blocked.tones(),6,'no duplicate alert');
blocked.hook.observe(['old','new','next']);assert.equal(blocked.tones(),9,'future requests alert automatically');
blocked.clean();
console.log('PASS: always armed, autoplay unlock, no replay of previous requests, suspend recovery and clean shutdown.');
