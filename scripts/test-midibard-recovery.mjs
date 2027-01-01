// The real Songbook routes and schema, an in-memory database and synthetic
// reports in the formats emitted by the companion and the Remote Control API.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {randomUUID} from 'node:crypto'
import {build} from 'esbuild'
import {readFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {after} from 'node:test'

const dir=mkdtempSync(join(tmpdir(),'songbook-recovery-'))
after(()=>rmSync(dir,{recursive:true,force:true}))
const owner={email:'owner@example.test'}
globalThis.TEST_ENV={SONGBOOK_OWNER_EMAIL:owner.email}
const routes=['manage','request','midibard','midibard/manage','midibard/native']
await build({stdin:{resolveDir:process.cwd(),contents:routes.map((p,i)=>
 "export * as route"+i+" from './app/api/"+p+"/route.ts';"
).join('\n')},bundle:true,platform:'node',format:'esm',outfile:join(dir,'routes.mjs'),plugins:[{name:'independent-worker',setup(b){
 b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'workers',namespace:'fixture'}))
 b.onResolve({filter:/chatgpt-auth$/},()=>({path:'identity',namespace:'fixture'}))
 b.onLoad({filter:/.*/,namespace:'fixture'},({path})=>({contents:path==='workers'?'export const env=globalThis.TEST_ENV':'export const getChatGPTUser=async()=>globalThis.TEST_USER'}))
}}]})
const apiRoutes=await import(join(dir,'routes.mjs'))
const origin='https://songbook.test'
const connection={url:'https://fixture.trycloudflare.com',token:'test-only'}
const file=song=>song.title+' - '+song.artist+'.mid'

async function fixture(t,{initial=false}={}){
 const db=new DatabaseSync(':memory:')
 t.after(()=>db.close())
 for(const name of readdirSync('drizzle').filter(n=>n.endsWith('.sql')).sort())db.exec(readFileSync('drizzle/'+name,'utf8'))
 function prepare(sql,args=[]){
  return {bind(...v){return prepare(sql,v)},
   async run(){const stmt=db.prepare(sql);return stmt.columns().length?{results:stmt.all(...args)}:{meta:stmt.run(...args)}},
   async first(){return db.prepare(sql).get(...args)??null},
   async all(){return {results:db.prepare(sql).all(...args)}}}
 }
 const DB=globalThis.TEST_ENV.DB={prepare,async batch(statements){
  db.exec('BEGIN')
  try{const out=[];for(const stmt of statements)out.push(await stmt.run());db.exec('COMMIT');return out}
  catch(error){db.exec('ROLLBACK');throw error}
 }}
 // Simulate an already initialized site, optionally missing its first show row.
 db.exec("INSERT INTO show_state(id,show_id) VALUES('request-history-reset-2026-11-11','0'),('request-totals-reset-2026-11-14','0')")
 if(!initial)await DB.prepare("INSERT INTO show_state(id,show_id) VALUES('current','show')").run()
 let now=Date.now(),seq=0
 t.mock.method(Date,'now',()=>now)
 const remote={state:'idle',nowPlaying:null}
 const controls={canLoad:false,canPlay:false,canPause:false,canStop:false,canPrevious:false,canNext:false,canStartEnsemble:false}
 let hold
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(init.method,'GET')
  assert.equal(String(url),connection.url+'/api/v1/status')
  assert.equal(init.headers.Authorization,'Bearer '+connection.token)
  const snapshot=Response.json({latestEventSequence:seq++,playback:remote,controls})
  if(hold){const stop=hold;hold=null;stop.seen.resolve();await stop.resume.promise}
  return snapshot
 })
 const delayed=()=>hold={seen:Promise.withResolvers(),resume:Promise.withResolvers()}
 const call=async(path,body,method=body?'POST':'GET',user=owner,headers={},expected=200)=>{
  const request=new Request(origin+'/api/'+path,{method,headers:{origin,'content-type':'application/json',...headers},body:JSON.stringify(body)})
  globalThis.TEST_USER=user
  const response=await apiRoutes['route'+routes.indexOf(path)][method](request)
  const data=await response.json()
  assert.equal(response.status,expected,path+' '+(data.error||''))
  return data
 }
 const add=async(title,durationSeconds)=>{
  const song={title,artist:'Fixture',set:'Game',durationSeconds}
  return {...song,id:(await call('manage',song)).id}
 }
 const a=await add('Audit One'),b=await add('Audit Two',232)
 const pair=()=>call('midibard/manage',{action:'pair'})
 let key
 const companion=async(song,eventId,options={},expected=200)=>{
  key??=(await pair()).token
  return call('midibard',{eventId,file:file(song),action:'start',showId:initial?'initial':'show',playing:true,positionSeconds:1,startedAt:now,...options},'POST',null,{authorization:'Bearer '+key},expected)
 }
 const api=(action='status',expected)=>call('midibard/native',{action,connection},'POST',owner,{},expected)
 const play=(song,opts={})=>Object.assign(remote,{state:'playing',nowPlaying:{playbackId:randomUUID(),fileName:file(song),positionMs:1000,durationMs:130220,...opts}})
 const tell=song=>call('request',{songId:song.id,id:randomUUID(),source:'tell',requesterName:'Test Requester'})
 const records=async()=>(await DB.prepare('SELECT * FROM midibard_events ORDER BY rowid').all()).results
 const manage=()=>call('manage')
 const patch=body=>call('manage',body,'PATCH')
 return {a,b,call,api,play,remote,companion,tell,records,manage,patch,delayed,tick:ms=>{now+=ms}}
}

test('a fresh Songbook accepts the first paired start, applies its request and supports refresh without a reset',async t=>{
 const {a,tell,companion,manage,records,call,tick}=await fixture(t,{initial:true})
 await tell(a)
 const event=randomUUID()
 const start=await companion(a,event)
 assert.equal(start.matched,true)
 assert.equal((await records()).length,1)
 assert.equal((await manage()).queue.length,0)
 assert.equal((await manage()).statuses[a.id].playing,true)
 await call('midibard/manage',{action:'refresh'})
 tick(6000)
 const next=await companion(a,event,{action:'state',positionSeconds:7})
 assert.match(next.announcement,/Test Requester/)
 assert.equal((await records()).length,1)
})

test('a valid companion duration fills only a missing length and counts for a late one-hour switch',async t=>{
 const {a,b,companion,manage,patch,tick}=await fixture(t)
 await companion(a,randomUUID(),{durationSeconds:225.2})
 tick(300000)
 await companion(b,randomUUID(),{durationSeconds:400})
 await patch({action:'set-hour-limit',enabled:true})
 const state=await manage()
 assert.equal(state.showBudget.unknownPlayed,0)
 assert.equal(state.showBudget.playedSeconds,226+232)
 assert.equal(state.showBudget.remainingSeconds,3300-226-232)
 assert.equal(state.songs.find(s=>s.id===b.id).durationSeconds,232)
})

test('invalid optional telemetry never rejects a play or supplies a made-up duration',async t=>{
 const {a,companion,manage}=await fixture(t)
 for(const durationSeconds of [null,-2,0,99999,'invalid',1]){
  await companion(a,randomUUID(),{positionSeconds:9,durationSeconds})
 }
 const state=await manage()
 assert.equal(state.songs.find(s=>s.id===a.id).durationSeconds,null)
 assert.equal(state.showBudget.unknownPlayed,6)
})

test('a matched API start uses the full duration rather than elapsed time',async t=>{
 const {a,api,play,manage}=await fixture(t)
 await api('connect')
 play(a)
 await api()
 const status=await manage()
 assert.equal(status.showBudget.playedSeconds,131)
 assert.equal(status.showBudget.unknownPlayed,0)
})

test('identical frozen API polls expire even without a companion, then recover without replaying',async t=>{
 const {a,api,play,remote,manage,records,tick}=await fixture(t)
 await api('connect')
 play(a)
 await api()
 for(let n=0;n<7;n++){tick(5000);await api()}
 const state=await manage()
 assert.equal(state.connectionStatus.state,'reconnecting')
 assert.equal(state.statuses[a.id].playing,false)
 remote.nowPlaying.positionMs=39000
 await api()
 assert.equal((await manage()).statuses[a.id].playing,true)
 assert.equal((await records()).length,1)
})

test('the second filename starts even when a loaded playback ID persists and the first poll is past 3 seconds',async t=>{
 const {a,b,api,play,remote,manage,records,tick,tell}=await fixture(t)
 await api('connect')
 play(a,{positionMs:65000})
 await api()
 await tell(b)
 tick(5000)
 play(b,{playbackId:remote.nowPlaying.playbackId,positionMs:4100})
 await api()
 assert.deepEqual((await records()).map(e=>e.song_id),[a.id,b.id])
 const state=await manage()
 assert.equal(state.statuses[a.id].playing,false)
 assert.equal(state.statuses[b.id].playing,true)
 assert.equal(state.queue.length,0)
})

test('a late idle poll cannot stop a newer performance or make its next update count twice',async t=>{
 const {a,api,play,remote,manage,records,delayed}=await fixture(t)
 await api('connect')
 const gate=delayed(),old=api()
 await gate.seen.promise
 play(a)
 await api()
 gate.resume.resolve()
 await old
 assert.equal((await manage()).statuses[a.id].playing,true)
 remote.nowPlaying.positionMs=7100
 await api()
 assert.equal((await records()).length,1)
})

test('a replay after a different song can reuse an earlier player ID without disappearing or consuming a later request twice',async t=>{
 const {a,b,api,play,remote,tell,manage,records,tick}=await fixture(t)
 await api('connect')
 play(a)
 const original=remote.nowPlaying.playbackId
 await api()
 tick(180000)
 play(b)
 await api()
 tick(1000)
 await tell(a)
 tick(300000)
 play(a,{playbackId:original})
 await api()
 assert.deepEqual((await records()).map(e=>e.song_id),[a.id,b.id,a.id])
 assert.equal((await manage()).queue.length,0)
 tick(1000)
 await tell(a)
 remote.nowPlaying.positionMs=8000
 await api()
 assert.equal((await manage()).queue.length,1)
})

test('a controller repeatedly reporting playing without a track cannot block paired playback indefinitely',async t=>{
 const {a,api,call,remote,tick,companion,manage}=await fixture(t)
 await api('connect')
 remote.state='playing'
 for(let n=0;n<7;n++){tick(5000);await api()}
 await companion(a,randomUUID(),{durationSeconds:132,positionSeconds:8})
 const state=await manage()
 assert.equal(state.connectionStatus.source,'companion')
 assert.equal(state.statuses[a.id].playing,true)
 assert.equal((await call('midibard/native')).active,false)
})

test('same paired playback handed across a healthy API and back keeps one play, respects the names switch and ignores later requests',async t=>{
 const {a,api,play,companion,tell,manage,records,patch,tick,remote}=await fixture(t)
 await tell(a)
 const event=randomUUID()
 const first=await companion(a,event,{durationSeconds:192})
 assert.equal(first.announcement,null)
 play(a)
 await api('connect')
 tick(1000)
 await tell(a)
 await patch({action:'set-say-requester-names',includeNames:false})
 tick(6000)
 remote.nowPlaying.positionMs=8000
 await api()
 const viaApi=await companion(a,event,{action:'state',positionSeconds:8})
 assert.equal(viaApi.announcement,'By Request ♪ Audit One — Fixture ♪')
 await api('disconnect')
 const direct=await companion(a,event,{action:'state',positionSeconds:9,durationSeconds:300})
 assert.equal(direct.announcement,viaApi.announcement)
 assert.equal((await manage()).queue.length,1)
 assert.equal((await manage()).showBudget.playedSeconds,192)
 assert.equal((await records()).length,1)
})

test('ready snapshots between songs still allow a genuine replay with a previous player ID',async t=>{
 const {a,b,api,play,remote,records,tick}=await fixture(t)
 await api('connect')
 const original=randomUUID()
 for(const [song,playbackId] of [[a,original],[b,randomUUID()],[a,original]]){
  play(song,{playbackId,positionMs:0})
  remote.state='ready'
  await api()
  remote.state='playing'
  remote.nowPlaying.positionMs=4000
  await api()
  tick(180000)
 }
 assert.deepEqual((await records()).map(e=>e.song_id),[a.id,b.id,a.id])
})

test('a pause with no loaded-track details resumes on the first advancing clock without a second start',async t=>{
 const {a,api,play,remote,records,manage,tick}=await fixture(t)
 await api('connect')
 play(a,{positionMs:8000})
 const original=remote.nowPlaying
 await api()
 remote.state='paused'
 remote.nowPlaying=null
 await api()
 assert.equal((await manage()).statuses[a.id].playing,false)
 tick(20000)
 remote.state='playing'
 remote.nowPlaying={...original,positionMs:9000}
 await api()
 assert.equal((await manage()).statuses[a.id].playing,true)
 assert.equal((await records()).length,1)
})

test('paused time is not counted toward the announcement delay',async t=>{
 const {a,companion,tick}=await fixture(t)
 const event=randomUUID()
 await companion(a,event)
 tick(12000)
 const resumed=await companion(a,event,{action:'state',positionSeconds:2})
 assert.equal(resumed.announcement,null)
 tick(3000)
 const progressed=await companion(a,event,{action:'state',positionSeconds:5})
 assert.match(progressed.announcement,/Audit One/)
})

test('matching a past performance only completes earlier requests, and reset reopens them',async t=>{
 const {a,call,tick,companion,tell,manage}=await fixture(t)
 await tell(a)
 tick(1000)
 const id=randomUUID()
 await companion(a,id,{file:'Unmapped.mid'})
 tick(3000)
 await tell(a)
 await call('midibard/manage',{action:'match',id,songId:a.id})
 assert.equal((await manage()).queue.length,1)
 await call('midibard/manage',{action:'reset-match',fileKey:'unmapped'})
 assert.equal((await manage()).queue.length,2)
 assert.equal((await manage()).statuses[a.id].playing,false)
})

test('a smaller arrangement does not overwrite the performance catalog with an unrelated length',async t=>{
 const {a,companion,manage,call}=await fixture(t)
 const id=randomUUID(),file='Smaller Solo.mid'
 await companion(a,id,{file})
 await call('midibard/manage',{action:'match',id,songId:a.id})
 await companion(a,randomUUID(),{file,durationSeconds:42})
 assert.equal((await manage()).songs.find(s=>s.id===a.id).durationSeconds,null)
})

test('an idle API still answering polls yields to sustained companion playback exactly once',async t=>{
 const {a,api,companion,tell,records,manage,tick}=await fixture(t)
 await tell(a)
 await api('connect')
 const id=randomUUID()
 assert.equal((await companion(a,id)).deliveryOnly,true)
 for(let i=1;i<=6;i++){
  tick(5000)
  await api()
  const result=await companion(a,id,{action:'state',positionSeconds:1+i*5})
  if(i<6){
   assert.equal(result.deliveryOnly,true)
   assert.equal((await records()).length,0)
  }else assert.match(result.announcement,/Test Requester/)
 }
 tick(5000)
 // The companion deduplicates chat locally. A lost response is retryable
 // by the same event without adding another play or request completion.
 const retry=await companion(a,id,{action:'state',positionSeconds:36})
 assert.match(retry.announcement,/Test Requester/)
 const state=await manage()
 assert.equal(state.statuses[a.id].playing,true)
 assert.equal(state.queue.length,0)
 assert.deepEqual((await records()).map(r=>r.song_id),[a.id])
})

test('frozen, interrupted or unrelated companion reports cannot take over an idle API',async t=>{
 const {a,api,companion,tick,manage,records}=await fixture(t)
 await api('connect')
 const id=randomUUID()
 await companion(a,id)
 for(let i=0;i<14;i++){
  tick(5000)
  await api()
  const r=await companion(a,i<10?id:randomUUID(),{action:'state',playing:i!==6,positionSeconds:i<4?1:i*5})
  assert.equal(r.deliveryOnly,true)
 }
 assert.equal((await manage()).connectionStatus.source,'api')
 assert.equal((await records()).length,0)
})

test('an explicit reconnect restarts the idle check and genuine API playback retains control',async t=>{
 const {a,api,companion,tick,manage,records,play}=await fixture(t)
 await api('connect')
 const id=randomUUID()
 await companion(a,id)
 for(let i=1;i<=8;i++){
  tick(5000)
  await api(i===5?'connect':'status')
  assert.equal((await companion(a,id,{action:'state',positionSeconds:i*5})).deliveryOnly,true)
 }
 play(a)
 await api()
 assert.equal((await manage()).connectionStatus.source,'api')
 assert.deepEqual((await records()).map(r=>r.song_id),[a.id])
})

test('connecting mid-song stays silent but a new file on the same player counts once across simultaneous polls',async t=>{
 const {a,b,api,play,remote,manage,records,tick,tell}=await fixture(t)
 play(a,{positionMs:65000})
 const playbackId=remote.nowPlaying.playbackId
 await api('connect')
 tick(5000)
 // A path, case or extension change alone is still the same song.
 play(a,{playbackId,fileName:'folder/AUDIT ONE - Fixture.midi',positionMs:70000})
 await api()
 assert.equal((await records()).length,0)
 await tell(b)
 tick(5000)
 play(b,{playbackId,positionMs:4100})
 await Promise.all([api(),api()])
 const state=await manage()
 assert.equal(state.statuses[b.id].playing,true)
 assert.equal(state.queue.length,0)
 assert.equal(state.showBudget.playedSeconds,232)
 tick(1000)
 await tell(b)
 remote.nowPlaying.positionMs=5100
 await api()
 assert.equal((await manage()).queue.length,1)
 assert.deepEqual((await records()).map(row=>row.song_id),[b.id])
})

test('an idle reconnect can reuse a playback ID for another track or a genuine replay',async t=>{
 const {a,b,api,play,remote,records,manage,tick,tell}=await fixture(t)
 const playbackId=randomUUID()
 for(const song of [a,b,b]){
  await api('connect')
  await tell(song)
  tick(5000)
  play(song,{playbackId,positionMs:4100})
  await api()
  assert.equal((await manage()).queue.length,0)
  tick(150000)
  remote.state='idle'
  remote.nowPlaying=null
  await api()
  await api('disconnect')
 }
 assert.deepEqual((await records()).map(row=>row.song_id),[a.id,b.id,b.id])
})

test('a late response from a previous connection cannot start a song after an identical idle reconnect',async t=>{
 const {a,b,api,play,remote,delayed,records,tell,manage}=await fixture(t)
 await api('connect')
 await tell(a)
 play(a)
 const gate=delayed(),old=api()
 await gate.seen.promise
 remote.state='idle'
 remote.nowPlaying=null
 await api('disconnect')
 await api('connect')
 gate.resume.resolve()
 await old
 assert.equal((await records()).length,0)
 assert.equal((await manage()).queue.length,1)
 play(b)
 await api()
 assert.deepEqual((await records()).map(row=>row.song_id),[b.id])
})

test('a new track first seen paused waits for playback while resuming an existing one never adds a play',async t=>{
 const {a,b,api,play,remote,records,manage,tick,tell}=await fixture(t)
 await api('connect')
 play(a,{positionMs:18000})
 await api()
 remote.state='paused'
 await api()
 tick(6000)
 remote.state='playing'
 remote.nowPlaying.positionMs=21000
 await api()
 assert.deepEqual((await records()).map(r=>r.song_id),[a.id])
 await tell(b)
 play(b,{positionMs:500})
 remote.state='paused'
 for(let n=0;n<2;n++){tick(5000);await api()}
 assert.deepEqual((await records()).map(r=>r.song_id),[a.id])
 assert.equal((await manage()).queue.length,1)
 tick(5000)
 remote.state='playing'
 remote.nowPlaying.positionMs=5300
 await api()
 assert.deepEqual((await records()).map(r=>r.song_id),[a.id,b.id])
 assert.equal((await manage()).queue.length,0)
})

test('a silent connection to an already paused track stays silent on resume',async t=>{
 const {a,api,play,remote,records,manage,tick,tell}=await fixture(t)
 await tell(a)
 play(a,{positionMs:5000})
 remote.state='paused'
 await api('connect')
 await api()
 tick(5000)
 remote.state='playing'
 remote.nowPlaying.positionMs=9000
 await api()
 assert.equal((await records()).length,0)
 assert.equal((await manage()).queue.length,1)
})
