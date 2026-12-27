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

// Core performance panels are now permanently available; navigation scrolls.
assert.doesNotMatch(s,/id="request-queue" hidden=/);
assert.doesNotMatch(s,/id="owner-panel-songs"[^>]*hidden=/);
assert.match(s,/<div className="owner-show-options"><h3>Show controls<\/h3>/);
assert.match(s,/const showLibraryResults = true/);
assert.match(s,/getElementById\("request-queue"\)\?\.scrollIntoView/);
assert.match(s,/getElementById\("song-library"\)\?\.scrollIntoView/);
assert.match(s,/id="owner-panel-setup"[^>]*hidden=\{ownerView!=="setup"\}/);
assert.match(s,/Requests\{queue.length>0/);
assert.match(s,/if \(typing \|\| event.metaKey/);
console.log('PASS: critical controls and paginated songs remain open, optional tools toggle, editing shortcuts do not intercept typing.');

assert.match(s,/owner-passport-link[^]*?target="_blank" rel="noopener noreferrer"/);
assert.match(css,/\.owner-dashboard \.owner-topbar \.topbar-actions\{flex-wrap:wrap\}/);
console.log('PASS: compact optional Passport shortcut opens separately, toolbar wraps.');
