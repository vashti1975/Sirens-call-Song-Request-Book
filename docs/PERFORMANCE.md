# Performance and reliability update — December 8, 2026

Listener catalogs use a revision identifier: unchanged polls omit the song list while updating playback, request availability and holiday settings. Location shares that refresh. Profiles refresh every 30 seconds, history loads when the profile opens, and sticker-book pages download only when the book opens. Picker images render in groups of 24. Saved collections, placements and ownership are preserved.

Inactive listener tabs refresh less often. Failed polls back off, one request runs at a time, and focus refreshes immediately. Owner polling stays active in the background for request sounds. API playback polling remains active so its connection lease can be renewed.

Read-only requests reuse catalog reads inside that request only. Private data never enters a cross-user shared cache. New request indexes cover show, pending state, time and song. Table creation moved from live polls into a migration that preserves existing Alpha API rows. Slow/error request logs contain only path, status and duration.

Performance mode is a device-local preference. It disables the animated background and expensive visual effects, follows data-saving/reduced-motion preferences initially, and preserves saved stickers and layouts.

Companion v1.3.6 adds a bounded read-only keepalive between songs. Successful playback contact postpones redundant keepalives. Existing keys stay valid. Connection diagnostics identify token rejection, timeouts, unreachable tunnels and unexpected API responses without recording credentials or private URLs. Recovery and polling never start music.

Private daily backups, retention, downloads and a verified local restore tool are documented in [DAILY-BACKUPS.md](DAILY-BACKUPS.md).

## Synthetic workload

A local comparison used 100 simultaneous listener identities over a simulated minute, 250 songs, 50 requests and 30 sticker-book pages per listener. It exercised actual route handlers with isolated authentication and SQLite transactions.

| Measure | Previous | Updated | Reduction |
| --- | ---: | ---: | ---: |
| Background requests | 4,800 | 2,600 | 46% |
| Response bytes | 92,580,348 | 28,860,228 | 69% |
| Database statements | 55,204 | 33,404 | 39% |

Both runs returned zero errors. Updated polling executed zero schema statements. These results exclude image downloads, internet latency and hosting limits; they are not a measured live audience ceiling. The test is reproducible with `node scripts/test-performance.mjs` after fetching the repository history (`git fetch --unshallow` for a shallow clone); `SONGBOOK_BASELINE_REF` can select an available earlier source revision.

Validation covers request-local cache isolation, background-owner refresh, listener throttling, outage recovery, API fallback/manual-only playback, owned-only books, transfer transactions, backup authentication/checksums/retention and full record-for-record restore into a separate database. In-game heartbeat and chat behavior still require checking after maintenance.
