import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'match-attention-'));
let slots=[],cursor=0,effects=[],tree,poll;
globalThis.MATCH_HOOKS={
 useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],next=>slots[i]=typeof next==='function'?next(slots[i]):next]},
 useRef(initial){const i=cursor++;if(!(i in slots))slots[i]={current:initial};return slots[i]},
 startPolling(load){poll=load;void load();return ()=>{}},
 useEffect(effect,deps){const i=cursor++;const old=slots[i];if(!old||deps.some((v,j)=>v!==old[j])){slots[i]=deps;effects.push(effect)}}
};
let pending=[];const posts=[];const saved={fetch:globalThis.fetch,setInterval:globalThis.setInterval,clearInterval:globalThis.clearInterval};
globalThis.setInterval=fn=>{poll=fn;return 1};globalThis.clearInterval=()=>{};
globalThis.fetch=async(_url,options)=>{
 if(options?.method==='POST'){const body=JSON.parse(options.body);posts.push(body);pending=pending.filter(item=>item.id!==body.id);return Response.json({ok:true})}
 return Response.json({connection:{paired:1},unmatched:pending,matches:[{fileKey:'saved',file:'Saved.mid',songId:'a'}],ignored:[],matchedSongCount:1});
};
try{
 await build({entryPoints:['app/midibard-sync.tsx'],bundle:true,platform:'node',format:'esm',jsx:'automatic',outfile:join(dir,'panel.mjs'),plugins:[{name:'mocks',setup(b){
 b.onResolve({filter:/^(react|react\/jsx-runtime|lucide-react|\.\.\/lib\/adaptive-poll|\.\/midibard-api|\.\/copy-status-command)$/},a=>({path:a.path,namespace:'mock'}));
 b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='react'?'export const {useState,useRef,useEffect}=globalThis.MATCH_HOOKS':a.path==='../lib/adaptive-poll'?'export const startPolling=globalThis.MATCH_HOOKS.startPolling; export const fetchWithTimeout=(...args)=>fetch(...args)':a.path==='react/jsx-runtime'?'export const jsx=(type,props)=>({type,props}),jsxs=jsx,Fragment=Symbol.for("fragment")':a.path==='lucide-react'?'export const Radio="Radio",RadioTower="RadioTower",WifiOff="WifiOff",AlertCircle="AlertCircle",Music2="Music2",RefreshCw="RefreshCw",Settings2="Settings2"':'export default function Stub(){return null}'}));
 }}]});
 const {default:Panel}=await import(join(dir,'panel.mjs'));
 const props={songs:[{id:'a',title:'Song',artist:'Artist',set:'Rock'}],onChange:()=>{},connectionStatus:{state:'working',source:'companion',label:'Companion connected'}};
 function render(){cursor=0;effects=[];tree=Panel(props);for(const effect of effects)effect()}
 async function settle(){for(let i=0;i<6;i++){await new Promise(resolve=>setImmediate(resolve));render()}}
 function nodes(node){if(!node||typeof node!=='object')return [];if(Array.isArray(node))return node.flatMap(nodes);return [node,...nodes(node.props?.children)]}
 function text(node){if(node==null||typeof node==='boolean')return '';if(typeof node!=='object')return String(node);return Array.isArray(node)?node.map(text).join(''):text(node.props?.children)}
 const alert=()=>nodes(tree).find(node=>node.props?.className==='match-attention');
 const button=(label)=>{const found=nodes(alert()).find(node=>node.type==='button'&&text(node)===label);assert(found,label);return found};
 render();await settle();assert.equal(alert(),undefined,'no alert for saved matches alone');
 const hub=()=>nodes(tree).find(node=>node.props?.id==='owner-connection-controls');
 const toggle=()=>nodes(tree).find(node=>node.props?.className==='connection-hub-toggle');
 assert(hub().props.hidden,'connection controls closed by default');
 assert(text(toggle()).includes('Companion connected'),'status accessible when closed');
 assert.equal(toggle().props['aria-label'],'Companion connected — connection settings');
 const indicator=()=>nodes(toggle()).find(node=>typeof node.props?.className==='string'&&node.props.className.startsWith('connection-indicator '));
 assert.equal(indicator().props.className,'connection-indicator ready');
 props.connectionStatus={state:'disconnected',source:'companion',label:'Disconnected'};render();
 assert.equal(indicator().props.className,'connection-indicator offline');
 props.connectionStatus={state:'working',source:'companion',label:'Companion connected'};props.connectionStale=true;render();
 assert.equal(indicator().props.className,'connection-indicator waiting','stale status must not look green');
 props.connectionStale=false;render();

 toggle().props.onClick();render();assert(!hub().props.hidden,'one click opens all connection controls');
 toggle().props.onClick();render();assert(hub().props.hidden,'one click closes controls again');
 pending=[{id:'new',file:'Unrecognized Octet.mid'},{id:'solo',file:'Solo.mid'}];await poll();await settle();
 assert(hub().props.hidden,'unmatched song does not open connections');assert(!nodes(hub()).includes(alert()),'match alert remains outside collapsed connection controls');
 assert.equal(alert().type,'details');assert(!alert().props.open,'never opens itself over the request queue');
 assert(text(alert()).includes('2 songs need matching'));assert(text(alert()).includes('Unrecognized Octet.mid'));
 assert(nodes(tree).find(node=>node.props?.id==='owner-companion-settings').props.hidden,'normal settings stay closed');
 nodes(alert()).find(node=>node.type==='select'&&node.props.id==='match-new').props.onChange({target:{value:'a'}});render();
 button('Link to song').props.onClick();await settle();assert.equal(posts[0].action,'match');assert.equal(posts[0].songId,'a');assert(text(alert()).includes('1 song needs matching'));
 button('Not in my Songbook').props.onClick();await settle();assert.deepEqual(posts[1],{action:'ignore',id:'solo'});assert.equal(alert(),undefined,'resolved alert disappears');
 assert.equal(posts.length,2,'no automatic mutations');
 console.log('Passed: hidden when none, automatic detection, compact collapsed alert, match/ignore, automatic disappearance.');
}finally{Object.assign(globalThis,saved);delete globalThis.MATCH_HOOKS;rmSync(dir,{recursive:true,force:true})}
