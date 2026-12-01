import {build} from 'esbuild';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const dir=mkdtempSync(join(tmpdir(),'midibard-session-'));
try{
 await build({entryPoints:['lib/midibard-session.ts'],bundle:true,platform:'node',format:'esm',outfile:join(dir,'session.mjs')});
 const {readApiDraft,saveApiDraft,clearApiDraft}=await import(join(dir,'session.mjs'));
 assert.equal(readApiDraft(),null,'server rendering needs no browser storage');
 assert.equal(saveApiDraft({url:'',token:''}),false);
 const values=new Map();
 globalThis.sessionStorage={getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
 Object.defineProperty(globalThis,'localStorage',{configurable:true,get(){throw Error('persistent storage must not be accessed');}});
 const draft={url:'https://offline-test.trycloudflare.com',token:'test-session-token'};
 assert.equal(saveApiDraft(draft),true);
 assert.deepEqual(readApiDraft(),draft,'a fresh read after reload retains the draft');
 assert.equal(saveApiDraft({...draft,token:''}),true);
 assert.equal(readApiDraft().token,'','editing can clear the token');
 assert.equal(saveApiDraft(draft),true);
 assert.equal(clearApiDraft(),true);assert.equal(readApiDraft(),null);
 for(const value of ['{','null','42',JSON.stringify({url:3,token:[]}),JSON.stringify({...draft,token:'x'.repeat(1025)}),JSON.stringify({...draft,url:'x'.repeat(501)})]){
  values.set('songbook-midibard-api-session',value);assert.equal(readApiDraft(),null,'corrupt data is ignored');
 }
 globalThis.sessionStorage={getItem(){throw Error('disabled');},setItem(){throw Error('full');},removeItem(){throw Error('disabled');}};
 assert.equal(readApiDraft(),null);assert.equal(saveApiDraft(draft),false);assert.equal(clearApiDraft(),false);
 console.log('Passed: tab-session drafts survive refresh, edits/clear work, malformed and blocked storage are safe, no persistent browser storage.');
}finally{delete globalThis.sessionStorage;delete globalThis.localStorage;rmSync(dir,{recursive:true,force:true});}
