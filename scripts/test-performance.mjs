// Synthetic SQLite workload, not a production capacity claim.
import {build} from 'esbuild';
import {DatabaseSync} from 'node:sqlite';
import {AsyncLocalStorage} from 'node:async_hooks';
import {execFileSync} from 'node:child_process';
import {readFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,relative} from 'node:path';
import assert from 'node:assert/strict';
const baselineRef=process.env.SONGBOOK_BASELINE_REF||'1b6ae93c51909e74f2164ec07ab0487630a0041f';
const listeners=Number(process.env.SONGBOOK_LOAD_LISTENERS||100),ticks=12;
const dir=mkdtempSync(join(tmpdir(),'songbook-performance-'));
globalThis.PERF_AUTH=new AsyncLocalStorage();
function setup(label){
 const sql=new DatabaseSync(':memory:');for(const file of readdirSync('drizzle').filter(x=>x.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+file,'utf8'));
sql.exec("INSERT INTO show_state(id,show_id) VALUES('listener-rewards','on')");
 const metrics={queries:0,ddl:0,requests:0,bytes:0,errors:0};
 function statement(text,args=[]){return {bind(...values){return statement(text,values);},async run(){metrics.queries++;if(/^CREATE|^ALTER/i.test(text))metrics.ddl++;const r=sql.prepare(text).run(...args);return {success:true,meta:{changes:r.changes}};},async first(){metrics.queries++;return sql.prepare(text).get(...args)||null;},async all(){metrics.queries++;return {success:true,results:sql.prepare(text).all(...args)};}};}
 // SQL statements are synchronous; serialize batches to model D1 transaction isolation.
 let batches=Promise.resolve();const DB={prepare:statement,batch(items){const work=batches.then(async()=>{sql.exec('BEGIN');try{const result=[];for(const item of items)result.push(await item.run());sql.exec('COMMIT');return result;}catch(error){sql.exec('ROLLBACK');throw error;}});batches=work.catch(()=>{});return work;}};
 const now=Date.now();sql.exec("INSERT OR REPLACE INTO show_state VALUES('current','load-show'),('request-history-reset-2026-11-11','0'),('request-totals-reset-2026-11-14','0')");
 const fixtureSongs=Array.from({length:250},(_,i)=>({id:'fixture-'+i,title:'Fixture Song '+i,artist:'Fixture Artist '+i,set:'Rock/Metal',durationSeconds:180}));
 const insertSong=sql.prepare('INSERT INTO song_edits(id,title,artist,song_set,note,updated_at) VALUES(?,?,?,?,?,?)'),insertLength=sql.prepare('INSERT INTO song_durations VALUES(?,?,?)');
 for(const song of fixtureSongs){insertSong.run(song.id,song.title,song.artist,song.set,'',now);insertLength.run(song.id,180,now);}
 const profile=sql.prepare('INSERT INTO listener_profiles(user_id,name,created_at,updated_at) VALUES(?,?,?,?)'),book=sql.prepare('INSERT INTO listener_sticker_books VALUES(?,?,?,?,?)'),request=sql.prepare('INSERT INTO listener_requests(id,song_id,visitor,created_at,played_at,show_id,user_id) VALUES(?,?,?,?,?,?,?)'),note=sql.prepare('INSERT INTO listener_note_awards VALUES(?,?,?,?)');
 for(let i=0;i<listeners;i++){const id='load-listener-'+i;profile.run(id,'Listener '+i,now,now);book.run(id,'Private book',JSON.stringify(Array.from({length:30},(_,p)=>({id:'page-'+p,name:'Page '+p,background:'stars',stickers:[1,5,10,15,20,25,30,35,40,45,50].map((n,j)=>({id:'request:'+n,x:(j%4)/4,y:Math.floor(j/4)/4,size:.2}))}))),1,now);for(let j=0;j<50;j++){const requestId=id+'-'+j,songId='fixture-'+((i+j)%250);request.run(requestId,songId,id,now-60000+j,j<49?now-10000:null,'load-show',id);if(j<49)note.run(requestId,id,songId,now-10000);}}
 globalThis[label+'_ENV']={DB,SONGBOOK_OWNER_EMAIL:'owner@example.test'};return {sql,metrics,fixtureSongs};
}
try{
 const before=setup('BEFORE'),after=setup('AFTER');
 for(const [label,state] of [['BEFORE',before],['AFTER',after]]){
  const old=label==='BEFORE';
  await build({stdin:{contents:"export * as catalog from './app/api/catalog/route.ts';export * as profile from './app/api/listener/route.ts';export * as queue from './app/api/listener/queue/route.ts';export * as location from './app/api/location/current/route.ts';export {withReadCache} from './lib/read-cache.ts';",resolveDir:process.cwd()},outfile:join(dir,label+'.mjs'),bundle:true,platform:'node',format:'esm',plugins:[{name:'fixture',setup(b){
   b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'env',namespace:'env'}));b.onLoad({filter:/.*/,namespace:'env'},()=>({contents:'export const env=globalThis.'+label+'_ENV;'}));
   b.onResolve({filter:/chatgpt-auth$/},()=>({path:'auth',namespace:'auth'}));b.onLoad({filter:/.*/,namespace:'auth'},()=>({contents:'export const getChatGPTUser=async()=>globalThis.PERF_AUTH.getStore()??null;'}));
   b.onLoad({filter:/\.(ts|tsx)$/},args=>{const path=relative(process.cwd(),args.path).replaceAll('\\','/');if(path.startsWith('node_modules/'))return;let source=readFileSync(args.path,'utf8');if(old){try{source=execFileSync('git',['show',baselineRef+':'+path],{encoding:'utf8',stdio:['ignore','pipe','ignore']});}catch{if(path==='lib/read-cache.ts')source='export const withReadCache=work=>work();';else throw Error('Baseline source unavailable: '+path);}}
    if(path==='lib/songs.ts')source=source.replace(/export const songs: Song\[\] =[\s\S]*?(?=export const normalize)/,'export const songs: Song[] = [];\n');return {contents:source,loader:path.endsWith('.tsx')?'tsx':'ts'};});
  }}]});
  const api=await import(join(dir,label+'.mjs')),revisions=Array(listeners).fill('');const started=performance.now();
  for(let tick=0;tick<ticks;tick++)for(let start=0;start<listeners;start+=25)await Promise.all(Array.from({length:Math.min(25,listeners-start)},async(_,offset)=>{
   const i=start+offset,user={userId:'load-listener-'+i,email:'listener'+i+'@example.test'};
   const calls=[['catalog',old?'https://test/api/catalog':'https://test/api/catalog?mode=live&revision='+revisions[i]],['queue','https://test/api/listener/queue']];
   if(old||tick%6===0)calls.push(['profile',old?'https://test/api/listener':'https://test/api/listener?summary=1']);if(old)calls.push(['location','https://test/api/location/current']);
   for(const [name,url] of calls)await globalThis.PERF_AUTH.run(user,()=>api.withReadCache(async()=>{const response=await api[name].GET(new Request(url));const text=await response.text();state.metrics.requests++;state.metrics.bytes+=Buffer.byteLength(text);if(!response.ok){state.metrics.errors++;throw Error(name+' status '+response.status);}const data=JSON.parse(text);if(name==='catalog'&&!old){if(tick>0)assert(!('songs' in data),'unchanged catalogs omit song data');revisions[i]=data.catalogRevision;}if(name==='profile'&&!old)assert(!('stickerBook' in data),'summary never downloads book pages');if(name==='queue')assert(data.entries.every(entry=>!('requesterName' in entry)));}));
  }));
  state.metrics.durationMs=Math.round(performance.now()-started);state.sql.close();
 }
 assert.equal(after.metrics.errors,0);assert.equal(after.metrics.ddl,0,'live polling never performs schema work');assert(after.metrics.requests<before.metrics.requests);assert(after.metrics.bytes<before.metrics.bytes*.6,'payload reduction must be material');assert(after.metrics.queries<before.metrics.queries);
 console.log(JSON.stringify({listeners,simulatedSeconds:60,scope:'Synthetic SQLite routes, 250 songs, 50 requests and 30 book pages per listener. Excludes assets, networks and real Cloudflare limits.',before:before.metrics,after:after.metrics,reduction:{requestsPercent:Math.round((1-after.metrics.requests/before.metrics.requests)*100),bytesPercent:Math.round((1-after.metrics.bytes/before.metrics.bytes)*100),queriesPercent:Math.round((1-after.metrics.queries/before.metrics.queries)*100)}},null,2));
}finally{delete globalThis.PERF_AUTH;delete globalThis.BEFORE_ENV;delete globalThis.AFTER_ENV;rmSync(dir,{recursive:true,force:true});}
