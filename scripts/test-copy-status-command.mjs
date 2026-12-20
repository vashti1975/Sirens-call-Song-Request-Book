import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'copy-status-'));
let status='idle',written=[],fail=false;
globalThis.STATUS_TEST_REACT={useState:()=>[status,value=>status=value]};
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async value=>{if(fail)throw Error('denied');written.push(value)}}}});
try{
 await build({entryPoints:['app/copy-status-command.tsx'],bundle:true,platform:'node',format:'esm',jsx:'automatic',outfile:join(dir,'component.mjs'),plugins:[{name:'mocks',setup(b){
 b.onResolve({filter:/^(react|react\/jsx-runtime)$/},a=>({path:a.path,namespace:'mock'}));
 b.onLoad({filter:/.*/,namespace:'mock'},a=>({contents:a.path==='react'?'export const {useState}=globalThis.STATUS_TEST_REACT':'export const jsx=(type,props)=>({type,props}),jsxs=jsx'}));
 }}]});
 const {default:CopyStatusCommand}=await import(join(dir,'component.mjs'));
 const tree=CopyStatusCommand();assert.equal(tree.props.children[0].type,'code');
 assert.equal(tree.props.children[0].props.children,'/tramaticsync status');
 const button=tree.props.children[1];assert.equal(button.props.type,'button');
 await button.props.onClick();assert.deepEqual(written,['/tramaticsync status']);assert.equal(status,'copied');
 fail=true;await CopyStatusCommand().props.children[1].props.onClick();assert.equal(status,'failed');assert.equal(written.length,1);
 console.log('Passed: visible exact status command, copy and manual fallback.');
}finally{delete globalThis.STATUS_TEST_REACT;rmSync(dir,{recursive:true,force:true});}
