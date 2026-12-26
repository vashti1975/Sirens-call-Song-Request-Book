# Community pilot session revocation (development only)

The production Tramatic Songbook and the invited Mac tester are intentionally unchanged. This patch is for the next hosted community pilot revision, not the automatic deployment branch.

## Problem and fix

The hosted test showed that a previously authenticated owner cookie could be accepted after a slot was disabled, unclaimed and assigned to another band. A unique Worker secret alone isolates different Workers, not successive claims of the same Worker.

The registry migration adds random **claim generation** and **owner generation** values. Database triggers initialize them for new claims (including manual invitations), clear them on release, and rotate the owner generation when the key hash changes. Re-claiming a released slot creates fresh generations even if the name, key or timestamp is reused. A credential rotation within the same claim does not change the listener generation. Temporary disable/re-enable alone is a pause, not a release. A name-only edit does not revoke a session.

The Worker derives domain-separated HMAC signing keys from its existing private runtime secret, fixed slot/origin and registry generation. Owner signing additionally binds the owner generation and owner key hash. Neither raw secret nor derived signing keys are returned to clients or stored in D1. Missing/invalid generation data fails closed. Standalone Songbook owner-key mode and Sites authentication remain unchanged.

## Deployment gates

1. Keep registration paused. Do not deploy to the active Mac tester while she is testing.
2. Back up the registry and verify all slots and claims before applying the additive, one-time `lib/community-pilot/002-session-generations.sql` migration to **the registry only**. Never run against band data. For a new registry, apply the original `schema.sql` first. Use a transactional migration/session, verify both columns and both triggers, and verify all claimed rows have valid independent generations. Do not reapply the migration blindly.
3. Review the one-time session cutover: previous static-root cookies no longer work, including legacy listener cookies. Inform affected testers and verify the migration/transition of any existing profile access before production; do not silently strand real listener collections. Test data only until this is resolved.
4. Stage on an unused disposable pilot slot, verify earlier owner and listener sessions rejected, check request/catalog and pairing isolation, and verify unchanged active slot. Smoke test in-game independently. Do not deploy an old static-cookie Worker as rollback onto a reused slot. Pause the affected slot and use a verified safe rollback.
5. **Never reassign a populated band database**: revocation is not data erase. A retired band must export/restore its data and consent to a verified isolated replacement/clean database, including removal/revocation of prior pairing keys. Drain in-flight requests while disabled. Companion and visitor/request tokens are not revoked by this browser-cookie change.
6. Owner-key rotation with an independent recovery proof must be designed next. The current owner key is the only recovery credential; we have not implemented lost-key self-service. An offline independently generated recovery code (hash only, single-use atomic rotation plus replacement code), explicit ownership verification, same-origin form, bot protection/rate limits, no email-based identity guesses, no paid service. Preserve the band claim and listener session generation when rotating its owner key. A lost owner and recovery code requires a documented manual proof process, not an automatic takeover.

No deploy, registry migration, billing change, or public signup change is performed by these source edits. No companion release/version change is needed for browser session derivation.

## Local checks

`npm run typecheck`, `npm run test:core`, `npm run build`, and disposable Miniflare D1 regression tests. These do not certify live Cloudflare or FFXIV behavior.
