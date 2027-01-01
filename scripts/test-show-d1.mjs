// Validate the actual queue query against Workerd's D1 limits as well as Node SQLite.
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {Miniflare} from 'miniflare';
import {build} from 'esbuild';
import {readFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';

const directory=mkdtempSync(join(tmpdir(),'songbook-d1-'));
const runtime=new Miniflare({modules:true,script:'export default {fetch(){return new Response("test")}}',d1Databases:['DB'],compatibilityDate:'2026-05-15'});
const schema=new DatabaseSync(':memory:');
try {
  const DB=await runtime.getD1Database('DB');
  // Let SQLite parse the migration files, including multi-line trigger bodies.
  for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort()){
    schema.exec(readFileSync('drizzle/'+name,'utf8'));
  }
  const definitions=schema.prepare("SELECT sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY type!='table',rowid").all();
  for(let i=0;i<definitions.length;i+=25)await DB.batch(definitions.slice(i,i+25).map(row=>DB.prepare(row.sql)));
  globalThis.TEST_ENV={DB,SONGBOOK_OWNER_EMAIL:'owner@example.test'};
  const outfile=join(directory,'fixtures.mjs');
  await build({stdin:{contents:`
    export * as manage from './app/api/manage/route.ts';
    export * as catalog from './app/api/catalog/route.ts';
    export * as requests from './app/api/request/route.ts';`,resolveDir:process.cwd()},
    bundle:true,platform:'node',format:'esm',outfile,
    plugins:[{name:'fixtures',setup(b){
      b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'env',namespace:'fixture'}));
      b.onResolve({filter:/chatgpt-auth$/},()=>({path:'auth',namespace:'fixture'}));
      b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path==='env'
        ?'export const env=globalThis.TEST_ENV'
        :'export const getChatGPTUser=async()=>globalThis.TEST_USER'}));
    }}]});
  const {manage,catalog,requests}=await import(pathToFileURL(outfile).href);
  const post=(body,method='POST')=>new Request('https://local.test/api/'+(body.songId&&!body.action?'request':'manage'),
    {method,headers:{Origin:'https://local.test','Content-Type':'application/json'},body:JSON.stringify(body)});
  const change=async body=>assert.equal((await manage.PATCH(post(body,'PATCH'))).status,200);
  assert.deepEqual((await (await catalog.GET()).json()).songs,[]);
  globalThis.TEST_USER={email:'owner@example.test'};
  const ids=[];
  for(const durationSeconds of [2640,480,181,180]){
    const data={title:'Sample '+durationSeconds,artist:'Test',set:'Game',creationId:crypto.randomUUID(),durationSeconds};
    for(let i=0;i<2;i++)assert.equal((await (await manage.POST(post(data))).json()).id,data.creationId);
    ids.push(data.creationId);
  }
  await change({action:'set-holiday',holiday:'Normal music',enabled:false});
  assert.equal((await (await catalog.GET()).json()).songs.length,0);
  await change({action:'set-holiday',holiday:'Game',enabled:true,onlyRegular:true});
  assert.equal((await (await catalog.GET()).json()).songs.length,4);
  const set=(holiday,enabled,extra={})=>change({action:'set-holiday',holiday,enabled,...extra});
  const mix=async()=> (await (await manage.GET()).json()).holidays;
  await set('Christmas',true);
  await set('Game',false);
  assert.equal((await mix())['Normal music'],false);
  // Reproduce an old saved combination where every regular genre was off.
  await DB.prepare("UPDATE show_state SET show_id='on' WHERE id='holiday-Normal music'").run();
  assert.equal((await mix())['Normal music'],false);
  assert.equal((await (await catalog.GET()).json()).songs.length,0);
  await set('Normal music',true);
  assert.equal((await (await catalog.GET()).json()).songs.length,4);
  assert.equal((await mix()).Anime,true);
  assert.equal((await mix()).Christmas,true);
  assert.equal((await mix()).Halloween,false);
  await set('Game',false);
  await set('Normal music',false);
  await set('Normal music',true);
  assert.equal((await mix()).Game,false,'restoring a partial mix keeps the selected genres');
  const invalid=post({action:'set-holiday',holiday:'Game',enabled:true,allRegular:true},'PATCH');
  assert.equal((await manage.PATCH(invalid)).status,400);
  await set('Normal music',true,{allRegular:true});
  assert.equal((await mix()).Game,true);
  assert.equal((await mix()).Christmas,true);
  assert.equal((await mix()).Halloween,false);
  assert.equal((await (await catalog.GET()).json()).songs.length,4);
  await change({action:'mark-song-played',songId:ids[0]});
  const tell={source:'tell',songId:ids[1],id:crypto.randomUUID(),requesterName:'Sample visitor'};
  assert.equal((await requests.POST(post(tell))).status,200);
  await change({action:'set-hour-limit',enabled:true});
  const owner=await (await manage.GET()).json();
  assert.equal(owner.queue.length,1);
  assert.equal(owner.showBudget.remainingSeconds,180);
  globalThis.TEST_USER=null;
  assert.equal((await requests.POST(post(tell))).status,403);
  const request=async songId=>(await requests.POST(post({id:crypto.randomUUID(),songId}))).status;
  assert.equal(await request(ids[2]),409);
  assert.equal(await request(ids[3]),200);
  const view=await (await catalog.GET()).json();
  assert.equal(view.showLimit.remainingSeconds,0);
  assert.equal(JSON.stringify(view).includes('Sample visitor'),false);
  console.log('PASS: clean D1 catalog, duration retries, sections, owner tell, late switch and 55-minute cutoff.');
} finally {
  schema.close();
  delete globalThis.TEST_ENV;
  delete globalThis.TEST_USER;
  await runtime.dispose();
  rmSync(directory,{recursive:true,force:true});
}
