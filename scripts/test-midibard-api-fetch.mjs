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
  // Model the deployed Worker, which rejects redirect:error before networking.
  if(options.redirect==='error')throw new TypeError('Invalid redirect value, must be one of "follow" or "manual" ("error" won\'t be implemented since it does not make sense at the edge; use "manual" and check the response status code).');
  if('cache' in options)throw Error("The 'cache' field on 'RequestInitializerDict' is not implemented.");
  call={url:String(url),options};
  return Response.json({ready:true});
 };
 assert.deepEqual(await callMidiBard(connection,'/api/v1/status'),{ready:true});
 assert.equal(call.options.method,'GET');
 assert.equal(call.options.headers.Authorization,'Bearer '+connection.token);
 assert.equal(call.options.headers['Cache-Control'],'no-cache, no-store');
 assert.equal(call.options.redirect,'manual');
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
 globalThis.fetch=async()=>{throw new TypeError('Invalid redirect value, must be one of "follow" or "manual"');};
 await assert.rejects(callMidiBard(connection,'/api/v1/status'),/hosting service rejected/);
 assert.equal(failures.at(-1)[1].reason,'runtime','unsupported redirect option must not blame the tunnel address');
 for(const status of [300,301,302,303,304,307,308]){
  let requests=0;
  globalThis.fetch=async(url,options)=>{requests++;assert.equal(options.redirect,'manual');return new Response(null,{status,headers:{Location:'https://untrusted.example/collect'}});};
  await assert.rejects(callMidiBard(connection,'/api/v1/status'),/address returned a redirect/);
  assert.equal(requests,1,'redirect response never triggers another request or credential forwarding');
 }
 const count=failures.length;
 for(const status of [502,503,504,521,522,523,524,530]){
  globalThis.fetch=async()=>new Response('upstream unavailable',{status});
  await assert.rejects(callMidiBard(connection,'/api/v1/status'),/tunnel is unavailable.*game update/);
 }
 globalThis.fetch=async()=>Response.json({error:connection.token},{status:401});
 await assert.rejects(callMidiBard(connection,'/api/v1/status'),/did not accept the API token/);
 assert.equal(failures.length,count,'HTTP authentication failures stay distinct from transport failures');
 globalThis.fetch=async()=>new Response('<html>'+connection.token+'</html>',{headers:{'Content-Type':'text/html'}});
 await assert.rejects(callMidiBard(connection,'/api/v1/playlist?playlistId=1'),error=>/unreadable playlist data.*web page instead of song data/.test(error.message)&&!error.message.includes(connection.token));
 globalThis.fetch=async()=>new Response('{broken '+connection.token,{headers:{'Content-Type':'application/json'}});
 await assert.rejects(callMidiBard(connection,'/api/v1/playlist?playlistId=1'),error=>/unreadable playlist data/.test(error.message)&&!error.message.includes(connection.token));
 globalThis.fetch=async()=>new Response(null,{status:204});
 assert.equal(await callMidiBard(connection,'/api/v1/playback/stop',{}),null);
}finally{globalThis.fetch=realFetch;console.error=realError;}
console.log('Passed: deployed Worker redirect compatibility, no redirect following or credential forwarding, uncached requests, Bearer privacy, playback request payloads, safe diagnostics, authentication errors and no-content responses.');
