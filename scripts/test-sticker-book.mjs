import {build} from 'esbuild';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const sql=new DatabaseSync(':memory:');
for(const name of readdirSync('drizzle').filter(name=>name.endsWith('.sql')).sort())sql.exec(readFileSync('drizzle/'+name,'utf8'));
sql.exec("INSERT INTO show_state(id,show_id) VALUES('listener-rewards','on')");
function statement(text,args=[]){return {bind(...values){return statement(text,values);},async run(){const result=sql.prepare(text).run(...args);return {success:true,meta:{changes:result.changes}};},async first(){return sql.prepare(text).get(...args)||null;},async all(){return {results:sql.prepare(text).all(...args)};}};}
globalThis.TEST_ENV={SONGBOOK_OWNER_EMAIL:'owner@example.test',DB:{prepare:statement,async batch(items){sql.exec('BEGIN');try{const result=[];for(const item of items)result.push(await item.run());sql.exec('COMMIT');return result;}catch(error){sql.exec('ROLLBACK');throw error;}}}};
globalThis.TEST_USER=null;
const dir=mkdtempSync(join(tmpdir(),'sticker-book-'));
try{
 await build({stdin:{contents:"export * as profile from './app/api/listener/route.ts';export * from './lib/sticker-book.ts';",resolveDir:process.cwd()},bundle:true,platform:'node',format:'esm',outfile:join(dir,'test.mjs'),plugins:[{name:'environment',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'env',namespace:'mock'}));b.onLoad({filter:/.*/,namespace:'mock'},()=>({contents:'export const env=globalThis.TEST_ENV;'}));b.onResolve({filter:/chatgpt-auth$/},()=>({path:'auth',namespace:'auth-mock'}));b.onLoad({filter:/.*/,namespace:'auth-mock'},()=>({contents:'export const getChatGPTUser=async()=>globalThis.TEST_USER;'}));}}]});
 const {profile,emptyStickerBook,bookStickerPosition,transferPageStickers}=await import(join(dir,'test.mjs'));
 const as=id=>{globalThis.TEST_USER=id?{userId:id,email:id+'@example.test'}:null;};
 const post=(body,origin='https://test')=>profile.POST(new Request('https://test/api/listener',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}));
 const read=async()=>await (await profile.GET()).json();
 const save=(book,extra={})=>post({action:'sticker-book',book,...extra});
 assert.equal((await save(emptyStickerBook())).status,401);assert(!('stickerBook' in await read()));
 as('no-profile');assert.equal((await save(emptyStickerBook())).status,403);
 as('alice');await post({action:'create'});
 const legacy=[{id:'request:1',anchor:'page',x:.1,y:.3}];
 sql.prepare('UPDATE listener_profiles SET sticker_unlock_through=10,featured=?,placements=? WHERE user_id=?').run('["request:1"]',JSON.stringify(legacy),'alice');
 sql.prepare('INSERT INTO listener_reward_purchases VALUES(?,?,?,?)').run('alice','christmas:moogle',0,1);
 let data=await read();assert.deepEqual(data.stickerBook,emptyStickerBook());
 const beforeProfile=sql.prepare('SELECT * FROM listener_profiles WHERE user_id=?').get('alice');
 const beforePurchases=sql.prepare('SELECT * FROM listener_reward_purchases WHERE user_id=?').all('alice');
 const book={title:'  Alice’s scrapbook  ',revision:0,pages:[{id:'favorites',name:'My favorites',background:'stars',stickers:[{id:'request:1',x:0,y:1,size:.24}]},{id:'winter',name:'Christmas memories',background:'snow',stickers:[{id:'christmas:moogle',x:.8,y:.2,size:.4},{id:'request:1',x:1,y:0,size:.1}]}]};
 assert.equal((await post({action:'sticker-book',book},'https://elsewhere')).status,403);
 let response=await save(book,{userId:'bob'});assert.equal(response.status,200);
 data=await response.json();assert.equal(data.stickerBook.title,'Alice’s scrapbook');assert.equal(data.stickerBook.revision,1);assert.deepEqual(data.stickerBook.pages,book.pages);
 assert.deepEqual(data.profile.placements,legacy);assert.deepEqual(sql.prepare('SELECT * FROM listener_profiles WHERE user_id=?').get('alice'),beforeProfile);assert.deepEqual(sql.prepare('SELECT * FROM listener_reward_purchases WHERE user_id=?').all('alice'),beforePurchases);
 const current=structuredClone(data.stickerBook);
 assert.equal((await save(book)).status,409,'a stale first save cannot replace the book');
 for(const altered of [
  {...current,title:' '}, {...current,title:'bad\nname'}, {...current,pages:[]},
  {...current,pages:[{...current.pages[0],background:'https://untrusted.example/image.jpg'}]},
  {...current,pages:[{...current.pages[0],name:''}]},
  {...current,pages:[current.pages[0],current.pages[0]]},
  {...current,pages:[{...current.pages[0],stickers:[{id:'request:100',x:0,y:0,size:.2}]}]},
  {...current,pages:[{...current.pages[0],stickers:[{id:'music-notes',x:0,y:0,size:.2}]}]},
  ...[-.1,1.1].map(x=>({...current,pages:[{...current.pages[0],stickers:[{id:'request:1',x,y:0,size:.2}]}]})),
  ...[.01,.5].map(size=>({...current,pages:[{...current.pages[0],stickers:[{id:'request:1',x:0,y:0,size}]}]})),
  {...current,pages:[{...current.pages[0],stickers:[current.pages[0].stickers[0],current.pages[0].stickers[0]]}]},
 ])assert.equal((await save(altered)).status,400);
 assert.deepEqual((await read()).stickerBook,current,'invalid data never alters a saved book');
 as('bob');await post({action:'create'});assert.deepEqual((await read()).stickerBook,emptyStickerBook());assert.equal((await save({...current,revision:0})).status,400,'another listener cannot use Alice’s stickers');assert.equal((await save(emptyStickerBook(),{userId:'alice'})).status,200);as('alice');assert.deepEqual((await read()).stickerBook,current);
 const competing=await Promise.all([save({...current,title:'First save'}),save({...current,title:'Stale save'})]);assert.deepEqual(competing.map(response=>response.status).sort(),[200,409],'concurrent edits cannot silently overwrite each other');
 data=await read();assert.equal(data.stickerBook.title,'First save');assert.equal(data.stickerBook.revision,2);
 const restarted=await import(join(dir,'test.mjs')+'?restart');assert.deepEqual((await (await restarted.profile.GET()).json()).stickerBook,data.stickerBook);
 assert.equal((await save({...data.stickerBook,pages:[data.stickerBook.pages[1]]})).status,200,'a collected seasonal sticker remains usable when moving or deleting book pages');
 for(const width of [280,320,390,560])for(const size of [.1,.24,.4])for(const x of [0,.5,1])for(const y of [0,.5,1]){
  const pos=bookStickerPosition({id:'request:1',x,y,size});const left=parseFloat(pos.left)/100*width,top=parseFloat(pos.top)/100*width*1.25,side=width*size;
  assert(left>=0&&left+side<=width+1e-8);assert(top>=0&&top+side<=width*1.25+1e-8,'stickers fit phone and desktop pages at every size');
 }
 // Bulk transfer commits the book and removal in one transaction.
 as('alice');
 const layout=[{id:'request:1',anchor:'page',x:.2,y:.4},{id:'request:5',anchor:'header',x:.8,y:.1},{id:'christmas:moogle',anchor:'page',x:.5,y:.7}];
 sql.prepare('UPDATE listener_profiles SET featured=?,placements=? WHERE user_id=?').run(JSON.stringify(layout.map(item=>item.id)),JSON.stringify(layout),'alice');
 const initial=await read(),transferred=transferPageStickers(initial.stickerBook,layout.map(item=>item.id),null,'My page collection');
 const move=(book,sourcePlacements=layout)=>post({action:'move-page-stickers',book,sourcePlacements});
 assert.equal((await move(transferred,layout.slice(0,1))).status,409,'stale or partial source layouts cannot clear the page');
 assert.equal((await move({...transferred,revision:transferred.revision-1})).status,409,'a stale book revision cannot clear the original decorations');
 assert.deepEqual((await read()).profile.placements,layout);assert.deepEqual((await read()).stickerBook,initial.stickerBook,'a failed transfer cannot partially change the book');
 assert.equal((await move({...transferred,pages:initial.stickerBook.pages})).status,400,'every moved sticker must be saved in the book');
 let moved=await move(transferred);assert.equal(moved.status,200);
 const completed=await moved.json();assert.deepEqual(completed.profile.placements,[]);assert.deepEqual(completed.profile.featured,[]);
 assert.deepEqual(completed.stickerBook.pages,transferred.pages);assert.equal(completed.noteCount,initial.noteCount);assert.deepEqual(completed.awards,initial.awards);
 assert.equal((await move(transferred)).status,409,'a repeated transfer cannot duplicate stickers');assert.equal((await read()).stickerBook.pages.length,completed.stickerBook.pages.length);
 // A style change from an older client must leave the currently saved layout alone.
 const style={action:'profile',name:'Fixture',theme:'ember'};
 assert.equal((await post({...style,featured:layout.map(item=>item.id)})).status,200);
 assert.deepEqual((await read()).profile.placements,[]);
 assert.equal((await post({action:'stickers',placements:layout})).status,200);
 assert.equal((await post({...style,featured:[]})).status,200);
 assert.equal((await post({...style,theme:'ocean'})).status,200);
 assert.deepEqual((await read()).profile.placements,layout);
 assert.equal((await read()).profile.theme,'ocean');

 // Tab A saves unchanged contents. A move in tab B has an identical destination
 // but an outdated revision, so both records must stay untouched on conflict.
 assert.equal((await save(completed.stickerBook)).status,200);
 const untouched=await read();
 assert.equal((await move(completed.stickerBook)).status,409);
 assert.deepEqual(await read(),untouched);
 assert.equal((await move(untouched.stickerBook)).status,200);
 assert.deepEqual((await read()).profile.placements,[]);

 const samePage=transferPageStickers(completed.stickerBook,['request:1','request:5'],completed.stickerBook.pages.at(-1).id);
 assert.equal(samePage.pages.at(-1).stickers.length,completed.stickerBook.pages.at(-1).stickers.length,'existing destination stickers are not duplicated');
 for(const count of [74,77,78]){
  const pageName='A'.repeat(count)+'🎵';
  const split=transferPageStickers(emptyStickerBook(),Array.from({length:65},(_,i)=>'item-'+i),null,pageName);
  assert.equal(split.pages[1].name,pageName);
  assert.equal(split.pages[2].name,(count===74?pageName:'A'.repeat(count))+' 2');
 }
 const many=transferPageStickers(emptyStickerBook(),Array.from({length:130},(_,i)=>'sticker-'+i),null,'Large collection');
 assert.equal(many.pages.length,4);assert.equal(many.pages.slice(1).reduce((n,page)=>n+page.stickers.length,0),130);
 assert.equal(new Set(many.pages.slice(1).flatMap(page=>page.stickers.map(sticker=>sticker.id))).size,130);
 console.log('Passed: atomic bulk transfer, stale layout and book protection, no partial clearing, owned-only complete transfer, retry safety, destination deduplication and automatic extra pages for large collections.');
 as(null);assert(!('stickerBook' in await read()));
 console.log('Passed: named multipage books, backgrounds, owned art only, private accounts, origin checks, persistent layouts, unchanged page decorations and balances, safe concurrent edits, restart persistence and phone/desktop geometry.');
}finally{rmSync(dir,{recursive:true,force:true});delete globalThis.TEST_ENV;delete globalThis.TEST_USER;sql.close();}
