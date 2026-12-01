import {build} from 'esbuild';
import {Miniflare,Response as OutboundResponse} from 'miniflare';
import assert from 'node:assert/strict';

const compiled=await build({stdin:{resolveDir:process.cwd(),contents:`
import {callMidiBard} from './lib/midibard-api.ts';
export default {async fetch(request){
 try{
  if(new URL(request.url).pathname==='/old-mode'){
   await fetch('https://runtime-test.trycloudflare.com/api/v1/status',{redirect:'error'});
   return Response.json({unexpected:true});
  }
  return Response.json(await callMidiBard({url:'https://runtime-test.trycloudflare.com',token:'dummy-worker-token'},'/api/v1/status'));
 }catch(error){return Response.json({error:error.message},{status:502});}
}};
`},bundle:true,write:false,platform:'browser',format:'esm'});
let upstreamStatus=200;
const outbound=[];
const worker=new Miniflare({modules:true,script:compiled.outputFiles[0].text,compatibilityDate:'2026-05-15',outboundService:async request=>{
 outbound.push({url:request.url,authorization:request.headers.get('Authorization')});
 assert.equal(new URL(request.url).hostname,'runtime-test.trycloudflare.com','no request reaches a redirect target');
 return upstreamStatus===200?new OutboundResponse(JSON.stringify({connected:true}),{headers:{'Content-Type':'application/json'}}):new OutboundResponse(null,{status:upstreamStatus,headers:{Location:'https://untrusted.example/collect'}});
}});
try{
 const old=await worker.dispatchFetch('http://test/old-mode');
 assert.equal(old.status,502);
 assert.match((await old.json()).error,/Invalid redirect value/);
 assert.equal(outbound.length,0,'the previous option failed before sending a network request');
 const fixed=await worker.dispatchFetch('http://test/current-mode');
 assert.equal(fixed.status,200);assert.deepEqual(await fixed.json(),{connected:true});
 assert.equal(outbound.length,1);assert.equal(outbound[0].authorization,'Bearer dummy-worker-token');
 for(const status of [301,302,303,307,308]){
  upstreamStatus=status;const before=outbound.length;
  const response=await worker.dispatchFetch('http://test/current-mode');
  assert.equal(response.status,502);assert.match((await response.json()).error,/address returned a redirect/);
  assert.equal(outbound.length,before+1,'redirect rejection cannot issue another authenticated request');
 }
}finally{await worker.dispose();}
console.log('Passed: actual Worker reproduces the deployed redirect error; fixed API requests connect; redirects never forward credentials.');
