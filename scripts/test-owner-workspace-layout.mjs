import assert from 'node:assert/strict';import fs from 'node:fs'
const s=fs.readFileSync('app/songbook-client.tsx','utf8'),css=fs.readFileSync('app/owner-dashboard.css','utf8')
assert.match(s,/<div className="owner-live-grid">/)
assert.ok(s.indexOf('<aside className="owner-live-side"')<s.indexOf('<section id="request-queue"'))
assert.doesNotMatch(css,/\.owner-live-grid\.(?:has-requests|no-requests)/)
assert.match(css,/\.owner-live-grid\{display:grid;grid-template-columns:minmax\(0,1fr\)/)
assert.match(css,/grid-template-areas:"now side" "queue side"/)
assert.match(css,/grid-template-areas:"now" "side" "queue"/)
assert.match(s,/owner-now-track/)
assert.match(s,/owner-now-strip[^]*?<MidiBardSync/)
assert.match(css,/max-width:1040px/)
assert.match(css,/html:has\(\.owner-dashboard\)\{scrollbar-gutter:stable\}/)
assert.match(s,/renderRequest\(queue\[0\],0\)/)
console.log('PASS: fixed queue layout across arrival/empty states; controls precede queue, scrollbar width reserved, next request retained.')

// Exercise the actual toggle handlers with an isolated UI state and no live APIs.
const handlers=s.slice(s.indexOf('  function toggleTools('),s.indexOf('  const [feedbackCount'));
const stateFactory=new Function(`let ownerView="live",queueVisible=true,browseAll=true;let focus=0,scroll=0;const searchRef={current:{focus:()=>focus++}},toolsRef={current:{scrollIntoView:()=>scroll++}},document={getElementById:()=>({scrollIntoView:()=>scroll++})};const requestAnimationFrame=f=>f(),setQueueVisible=v=>queueVisible=v,openTools=v=>ownerView=v,closeTools=()=>{ownerView="live";browseAll=false};`+handlers.replace('view:"songs"|"setup"|"comments"','view')+`return {toggleTools,toggleRequestPanel,state:()=>({ownerView,queueVisible,browseAll,focus,scroll})}`);
const ui=stateFactory();
for(const view of ['songs','setup','comments']){
 ui.toggleTools(view);assert.equal(ui.state().ownerView,view);
 ui.toggleTools(view);assert.equal(ui.state().ownerView,'live');
 assert.equal(ui.state().queueVisible,true);
}
ui.toggleRequestPanel();assert.equal(ui.state().queueVisible,false);
ui.toggleRequestPanel();assert.equal(ui.state().queueVisible,true);
ui.toggleTools('songs');ui.toggleTools('setup');assert.equal(ui.state().ownerView,'setup');
ui.toggleRequestPanel();assert.equal(ui.state().ownerView,'live');assert.equal(ui.state().queueVisible,true);
assert.match(s,/id="request-queue" hidden=\{!queueVisible\}/);
assert.match(s,/Requests\{queue.length>0/);
console.log('PASS: all four toolbar panels toggle open and closed; pending request count stays visible, switching tools works.');

assert.match(s,/owner-passport-link[^]*?target="_blank" rel="noopener noreferrer"/);
assert.match(css,/\.owner-dashboard \.owner-topbar \.topbar-actions\{flex-wrap:wrap\}/);
console.log('PASS: compact optional Passport shortcut opens separately, toolbar wraps.');
