import assert from 'node:assert/strict';import fs from 'node:fs'
const s=fs.readFileSync('app/songbook-client.tsx','utf8'),css=fs.readFileSync('app/owner-dashboard.css','utf8')
assert.match(s,/<div className="owner-live-grid">/)
assert.ok(s.indexOf('<aside className="owner-live-side"')<s.indexOf('<section id="request-queue"'))
assert.doesNotMatch(css,/\.owner-live-grid\.(?:has-requests|no-requests)/)
assert.match(css,/\.owner-live-grid\{display:grid;grid-template-columns:minmax\(0,1fr\)/)
assert.match(css,/html:has\(\.owner-dashboard\)\{scrollbar-gutter:stable\}/)
assert.match(s,/renderRequest\(queue\[0\],0\)/)
console.log('PASS: fixed queue layout across arrival/empty states; controls precede queue, scrollbar width reserved, next request retained.')
