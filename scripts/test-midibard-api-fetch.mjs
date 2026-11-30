import {build} from 'esbuild';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';

const dir=mkdtempSync(join(tmpdir(),'midibard-fetch-'));
await build({entryPoints:['lib/midibard-api.ts'],bundle:true,platform:'node',format:'esm',outfile:join(dir,'api.mjs')});
const {callMidiBard}=await import(join(dir,'api.mjs'));
const connection={url:'https://unit-test.trycloudflare.com',token:'dummy-secret-token-for-redaction'};
const realFetch=globalThis.fetch,realError=console.error;
const failures=[];
console.error=(...args)=>failures.push(args);
try{
 let call;
 globalThis.fetch=async(url,options)=>{
  // Model a Worker runtime that rejects RequestInit.cache.
  if('cache' in options)throw Error("The 'cache' field on 'RequestInitializerDict' is not implemented.");
  call={url:String(url),options};
  return Response.json({ready:true});
 };
 assert.deepEqual(await callMidiBard(connection,'/api/v1/status'),{ready:true});
 assert.equal(call.options.method,'GET');
 assert.equal(call.options.headers.Authorization,'Bearer '+connection.token);
 assert.equal(call.options.headers['Cache-Control'],'no-cache, no-store');
 assert.equal(call.options.redirect,'error');
 assert.equal(call.options.signal.aborted,false);
 assert(!call.url.includes(connection.token));
 await callMidiBard(connection,'/api/v1/playback/play',{playbackId:'test'});
 assert.equal(call.options.method,'POST');
 assert.deepEqual(JSON.parse(call.options.body),{playbackId:'test'});
 globalThis.fetch=async()=>{throw new TypeError('Failed to fetch '+connection.url+' Bearer '+connection.token);};
 await assert.rejects(callMidiBard(connection,'/api/v1/status'),/Could not reach MidiBard/);
 assert.equal(failures.at(-1)[1].reason,'network');
 assert(!JSON.stringify(failures).includes(connection.token));
 assert(!JSON.stringify(failures).includes(connection.url));
 globalThis.fetch=async()=>{const error=new Error('Timed out');error.name='TimeoutError';throw error;};
 await assert.rejects(callMidiBard(connection,'/api/v1/status'),/did not respond within 10 seconds/);
 assert.equal(failures.at(-1)[1].reason,'timeout');
 globalThis.fetch=async()=>{throw new Error('redirect rejected');};
 await assert.rejects(callMidiBard(connection,'/api/v1/status'),/address redirected/);
 globalThis.fetch=async()=>{throw new Error('RequestInitializerDict option is not implemented');};
 await assert.rejects(callMidiBard(connection,'/api/v1/status'),/hosting service rejected/);
 const count=failures.length;
 globalThis.fetch=async()=>Response.json({error:connection.token},{status:401});
 await assert.rejects(callMidiBard(connection,'/api/v1/status'),/did not accept the API token/);
 assert.equal(failures.length,count,'HTTP authentication failures stay distinct from transport failures');
 globalThis.fetch=async()=>new Response(null,{status:204});
 assert.equal(await callMidiBard(connection,'/api/v1/playback/stop',{}),null);
}finally{globalThis.fetch=realFetch;console.error=realError;}
console.log('Passed: Worker-compatible uncached requests, Bearer privacy, playback request payloads, safe transport diagnostics, timeout/redirect/runtime distinction, authentication errors and no-content responses.');
