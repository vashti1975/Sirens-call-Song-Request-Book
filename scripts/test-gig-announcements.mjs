import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {newGig,due,announcement,addGig,setEnabled,readSchedule,removeGig,runGigChecks} from '../lib/gig-announcements.ts'
const conn=new DatabaseSync(':memory:')
conn.exec('CREATE TABLE show_state(id TEXT PRIMARY KEY,show_id TEXT NOT NULL)')
const db={prepare(sql){let args=[];return {bind(...a){args=a;return this},async all(){return {results:conn.prepare(sql).all(...args)}},async first(){return conn.prepare(sql).get(...args)||null},async run(){return {meta:conn.prepare(sql).run(...args)}}}}}
const now=Date.now(),origin='https://example.invalid',cfg={token:'test-token',channel:'111111111111111111'}
const g=newGig({band:'Example Band',title:'Venue night',location:'World · Ward 3 · Plot 4',start:now+60000,end:now+3600000,crosspost:true},origin,now)
assert.equal(due(g,now),false)
assert.equal(due(g,g.start),true)
assert.equal(due(g,g.start+15*60000),false)
assert.match(announcement(g).content,/World · Ward 3/)
assert.match(announcement(g).content,/example.invalid\/requests/)
assert.deepEqual(announcement(g).allowed_mentions,{parse:[]})
await addGig(db,g)
await assert.rejects(addGig(db,{...g,id:'other'}),/already scheduled/)
const old=globalThis.fetch;let posts=0,crossposts=0
globalThis.fetch=async(url,init)=>{
 assert.ok(url.startsWith('https://discord.com/api/v10/'))
 assert.equal(init.headers.Authorization,'Bot test-token')
 if(url.endsWith('/crosspost'))crossposts++;else posts++;
 return Response.json({id:'222222222222222222'})
}
try{
 await runGigChecks(db,cfg,g.start)
 assert.equal(posts,0)
 await setEnabled(db,true)
 await Promise.all([runGigChecks(db,cfg,g.start),runGigChecks(db,cfg,g.start)])
 assert.equal(posts,1);assert.equal(crossposts,1)
 await runGigChecks(db,cfg,g.start+60000)
 assert.equal(posts,1)
 let state=await readSchedule(db,cfg)
 assert.equal(state.gigs[0].state,'sent');assert.equal(state.gigs[0].followers,'published')
 assert.ok(!JSON.stringify(state).includes('test-token'))
 const cancel=newGig({band:'Example Band',title:'Cancelled',location:'Other venue',start:g.start,end:g.end},origin,now)
 await addGig(db,cancel);await removeGig(db,cancel.id,now);await runGigChecks(db,cfg,g.start);assert.equal(posts,1)
 const ambiguous=newGig({band:'Example Band',title:'Outage',location:'Other venue',start:g.start,end:g.end},origin,now)
 await addGig(db,ambiguous);globalThis.fetch=async()=>{posts++;throw Error('Ambiguous network failure')}
 await runGigChecks(db,cfg,g.start);await runGigChecks(db,cfg,g.start+60000)
 state=await readSchedule(db,cfg);assert.equal(state.gigs.find(x=>x.title==='Outage').state,'uncertain');assert.equal(posts,2)
}finally{globalThis.fetch=old;conn.close()}
console.log('Gig announcements: schedule, timing, cancellation, privacy, concurrent delivery, followers and ambiguous failure passed.')
