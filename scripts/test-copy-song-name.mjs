import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'copy-title-'));
let status='idle',timer={current:null},written=[],fail=false;
globalThis.COPY_TEST_REACT={useState:()=>[status,value=>status=value],useRef:()=>timer,useEffect:()=>{}};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async value=>{if(fail)throw Error('denied');written.push(value)}}}});
try{
 await build({entryPoints:['app/copy-song-name.tsx'],bundle:true,platform:'node',format:'esm',jsx:'automatic',outfile:join(dir,'component.mjs'),plugins:[{name:'mocks',setup(b){
 b.onResolve({filter:/^(react|react\/jsx-runtime|lucide-react)$/},a=>({path:a.path,namespace:'mock'}));
 b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='react'?'export const {useState,useRef,useEffect}=globalThis.COPY_TEST_REACT':a.path==='lucide-react'?'export const Copy=()=>null,Check=()=>null':'export const jsx=(type,props)=>({type,props}),jsxs=jsx'}));
 }}]});
 const {default:CopySongName}=await import(join(dir,'component.mjs'));
 const title='Close My Eyes Forever';
 const button=CopySongName({title});assert.equal(button.props.type,'button');
 await button.props.onClick();assert.deepEqual(written,[title]);assert.equal(status,'copied');
 fail=true;await CopySongName({title}).props.onClick();assert.equal(status,'failed');assert.deepEqual(written,[title]);
 console.log('Passed: copies exact song title, reports successful copy, and reports clipboard failure.');
}finally{clearTimeout(timer.current);rmSync(dir,{recursive:true,force:true});}
