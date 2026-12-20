import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const dir=mkdtempSync(join(tmpdir(),'midibard-ui-'));
const saved={fetch:globalThis.fetch,setInterval:globalThis.setInterval,clearInterval:globalThis.clearInterval};
let slots=[],cursor=0,effects=[],tree,timer,dashboard=false,settingsVisible=true,quickAccess=false;
const hooks={
 useState(initial){const i=cursor++;if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial;return [slots[i],next=>{slots[i]=typeof next==='function'?next(slots[i]):next;}];},
 useRef(initial){const i=cursor++;return slots[i]??=( {current:initial} );},
 useEffect(effect,deps){const i=cursor++,old=slots[i];if(!old||!deps||deps.some((v,j)=>v!==old.deps?.[j])){slots[i]={deps,cleanup:old?.cleanup};effects.push(()=>{slots[i].cleanup?.();slots[i].cleanup=effect();});}}
};
globalThis.UI_TEST_HOOKS=hooks;
let draft=JSON.stringify({url:'https://ui-test.trycloudflare.com',token:'fixture-token'});
globalThis.sessionStorage={getItem:()=>draft,setItem(_key,value){draft=value;},removeItem(){draft=null;}};
globalThis.setInterval=callback=>{timer=callback;return 1;};globalThis.clearInterval=()=>{timer=null;};
const calls=[];
let pendingStatus=null,failImport=false,failPlaylist=false,loadStarted='ensemble',statusFailure=null;
const status={latestEventSequence:1,playback:{state:'idle',nowPlaying:null},controls:{canLoad:true}};
const playlist={id:1,name:'octets',songs:[{songId:1,name:'Example',artist:'Artist',fileName:'example.mid',durationMs:180000,isValid:true}]};
globalThis.fetch=async(_url,options)=>{
 if(!options)return Response.json({active:false});
 const {action}=JSON.parse(options.body);calls.push(action);
 if(action==='status'&&pendingStatus)return pendingStatus;
 if(action==='status'&&statusFailure)return Response.json(statusFailure,{status:statusFailure.code?409:502});
 if(action==='disconnect')return Response.json({ok:true});
 if(action==='status'||action==='connect')return Response.json(status);
 if(action==='playlists')return Response.json({playlists:[{id:1,name:'octets',songCount:221}]});
 if(action==='playlist')return failPlaylist?Response.json({error:'Playlist could not be read.'},{status:502}):Response.json(playlist);
 if(action==='import-lengths')return failImport?Response.json({error:'Song length import failed.'},{status:502}):Response.json({matched:1,issues:[]});
 if(action==='load-song')return Response.json({playbackId:crypto.randomUUID(),fileName:'example.mid',durationMs:180000,started:loadStarted});
 throw Error('Unexpected request '+action);
};
try{
 await build({entryPoints:['app/midibard-api.tsx'],bundle:true,platform:'node',format:'esm',jsx:'automatic',outfile:join(dir,'panel.mjs'),plugins:[{name:'hooks',setup(b){b.onResolve({filter:/^react\/jsx-runtime$/},()=>({path:'jsx',namespace:'jsx'}));b.onLoad({filter:/.*/,namespace:'jsx'},()=>({contents:'export const jsx=(type,props)=>({type,props});export const jsxs=jsx;export const Fragment=Symbol.for("test.fragment");'}));b.onResolve({filter:/^react$/},()=>({path:'hooks',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export const {useState,useRef,useEffect}=globalThis.UI_TEST_HOOKS;'}));}}]});
 const {default:Panel}=await import(join(dir,'panel.mjs'));
 function render(){cursor=0;effects=[];tree=Panel({onChange:()=>{},dashboard,settingsVisible,quickAccess,onOpenSetup:()=>{settingsVisible=true;}});for(const effect of effects)effect();}
 async function settle(){for(let i=0;i<8;i++){await new Promise(resolve=>setImmediate(resolve));render();}}
 function nodes(node){if(!node||typeof node!=='object')return [];if(Array.isArray(node))return node.flatMap(child=>nodes(child));return [node,...nodes(node.props?.children)];}
 function label(node){if(node==null||typeof node==='boolean')return '';if(typeof node!=='object')return String(node);if(Array.isArray(node))return node.map(label).join('');return label(node.props?.children);}
 function button(text){const found=nodes(tree).find(node=>node.type==='button'&&label(node)===text);assert(found,'button '+text);return found;}
 const text=()=>label(tree);
 render();await settle();button('Connect API').props.onClick();await settle();
 assert(text().includes('API connected'));
 let finishPoll;pendingStatus=new Promise(resolve=>{finishPoll=resolve;});timer();
 const select=nodes(tree).find(node=>node.type==='select');select.props.onChange({target:{value:'1'}});await settle();
 assert.equal(calls.filter(action=>action==='playlist').length,0,'selection waits for an in-flight status check');
 assert(button('Working…').props.disabled,'pending action stays visibly busy');
 finishPoll(Response.json(status));pendingStatus=null;await settle();
 assert.equal(calls.filter(action=>action==='playlist').length,1,'selection is never silently dropped by background polling');
 assert.equal(button('Load song lengths').props.disabled,false);
 assert(text().includes('1 songs loaded from octets'));
 failImport=true;button('Load song lengths').props.onClick();await settle();assert(text().includes('Song length import failed.'));
 timer();await settle();assert(text().includes('Song length import failed.'),'successful polling cannot erase an import error');
 assert.equal(button('Load song lengths').props.disabled,false,'import failure leaves a usable retry');
 failImport=false;button('Load song lengths').props.onClick();await settle();assert(text().includes('1 song lengths loaded from octets.'));assert(!text().includes('Song length import failed.'));
 failPlaylist=true;select.props.onChange({target:{value:'1'}});await settle();assert(text().includes('Playlist could not be read.'));assert.equal(button('Retry playlist').props.disabled,false);
 timer();await settle();assert(text().includes('Playlist could not be read.'),'successful polling cannot erase a playlist error');
 failPlaylist=false;button('Retry playlist').props.onClick();await settle();assert.equal(button('Load song lengths').props.disabled,false);assert(!text().includes('Playlist could not be read.'));
 dashboard=true;settingsVisible=false;render();
 assert(nodes(tree).find(node=>node.props?.id==='owner-connection-settings').props.hidden,'connection tools are hidden in the live view');
 assert(text().includes('API connected'));
 const connects=calls.filter(action=>action==='connect').length;
 timer();await settle();assert.equal(calls.at(-1),'status','live updates continue with setup hidden');
 settingsVisible=true;render();assert.equal(nodes(tree).find(node=>node.props?.id==='owner-connection-settings').props.hidden,false);
 assert.equal(button('Load song lengths').props.disabled,false,'selected playlist survives changing sections');
 settingsVisible=false;render();assert.equal(calls.filter(action=>action==='connect').length,connects,'changing sections never reconnects or starts music');
 assert(!calls.some(action=>['play','load-song','ready-check'].includes(action)),'connection, polling, selection and imports cannot start music');
 settingsVisible=true;render();
 const songSelect=nodes(tree).filter(node=>node.type==='select')[1];songSelect.props.onChange({target:{value:'1'}});render();
 button('Play selected song').props.onClick();await settle();
 assert(text().includes('Ensemble ready check started; waiting for the band.'),'Alpha ensemble loading must not claim music is already playing');
 loadStarted='solo';button('Play selected song').props.onClick();await settle();
 assert(text().includes('Selected song started.'));
 loadStarted=null;button('Play selected song').props.onClick();await settle();
 assert(text().includes('Use Play / resume when ready.'));
 const automaticPlayCount=calls.filter(action=>['play','load-song','ready-check'].includes(action)).length;
 statusFailure={error:'Tunnel temporarily unavailable.'};timer();await settle();
 assert(text().includes('Retrying automatically.'));
 assert(!nodes(tree).some(node=>node.type==='button'&&label(node)==='Connect API'),'a brief interruption keeps the selected API connection');
 statusFailure=null;timer();await settle();assert(text().includes('API connected'));assert(!text().includes('Tunnel temporarily unavailable.'));
 statusFailure={error:'API updates have returned to your paired companion.',code:'API_INACTIVE'};timer();await settle();
 assert(text().includes('API updates have returned to your paired companion.'));
 assert.equal(button('Connect API').props.disabled,false);
 assert.equal(JSON.parse(draft).token,'fixture-token','automatic fallback keeps the token in this tab');
 const afterFallback=calls.length;if(timer)timer();await settle();assert.equal(calls.length,afterFallback,'fallback stops API polling and never silently reconnects');
 statusFailure=null;button('Connect API').props.onClick();await settle();
 button('Disconnect API').props.onClick();await settle();
 assert.equal(JSON.parse(draft).token,'fixture-token','manual API stop keeps connection details too');
 assert.equal(button('Connect API').props.disabled,false);
 assert.equal(calls.filter(action=>['play','load-song','ready-check'].includes(action)).length,automaticPlayCount,'recovery and reconnection cannot start music');
 const beforeBrowse=calls.length;
 button('Import lengths only').props.onClick();await settle();
 assert.deepEqual(calls.slice(beforeBrowse),['playlists'],'read-only mode never activates API playback');
 assert(!timer,'read-only mode never polls or reserves live playback');
 nodes(tree).find(node=>node.type==='select').props.onChange({target:{value:'1'}});await settle();
 button('Load song lengths').props.onClick();await settle();
 assert.deepEqual(calls.slice(beforeBrowse),['playlists','playlist','import-lengths']);
 button('Close playlist tools').props.onClick();await settle();
 assert.equal(button('Connect API').props.disabled,false);
 // Owner quick controls remain accessible while advanced settings are closed.
 quickAccess=true;settingsVisible=false;render();
 assert(nodes(tree).find(node=>node.props?.id==='owner-connection-settings').props.hidden);
 assert.equal(button('Connect API').props.disabled,false);
 const beforeQuick=calls.length;button('Connect API').props.onClick();await settle();
 assert.deepEqual(calls.slice(beforeQuick),['connect','playlists'],'one click reconnects from the saved token');
 assert(!nodes(tree).some(node=>node.props?.['aria-label']==='MidiBard playback controls'),'quick owner panel does not expose game playback controls');
 assert(nodes(tree).find(node=>node.props?.id==='owner-connection-settings').props.hidden,'reconnection keeps advanced settings closed');
 button('Stop API updates').props.onClick();await settle();
 assert.equal(JSON.parse(draft).token,'fixture-token','switching to companion keeps the saved tunnel details');
 settingsVisible=true;render();button('Forget details').props.onClick();await settle();assert.equal(draft,null);
 settingsVisible=false;render();const beforeMissing=calls.length;button('Connect API').props.onClick();render();
 assert.equal(calls.length,beforeMissing,'missing credentials open settings without making a request');
 assert.equal(nodes(tree).find(node=>node.props?.id==='owner-connection-settings').props.hidden,false);
 console.log('Passed: one-click quick API connection, stop, saved credentials and settings opening.');
 console.log('Passed: playlist selection waits for polling, retries retain errors, imports survive navigation, automatic work never starts music, and explicit play distinguishes Alpha ensemble/solo/loaded responses; temporary failures retry, fallback stops polling, and saved details survive switching modes.');
}finally{
 for(const slot of slots)slot?.cleanup?.();
 Object.assign(globalThis,saved);delete globalThis.UI_TEST_HOOKS;delete globalThis.sessionStorage;rmSync(dir,{recursive:true,force:true});
}
