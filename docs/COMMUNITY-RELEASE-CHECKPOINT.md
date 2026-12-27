# Community-only release checkpoint — December 26, 2026

Source-only integration on the non-deploying community-session-security branch.
The live invited pilot and owner/private applications stay unchanged. Public
registration remains closed.

Integrated Jen's private development PRs #9 (idempotent completion and shared
request budget), #10 (sticker transfer, style edits, listener history and safe
Passport return), and #11 (companion replay recognition and late title). The
Passport change preserves independent owner-session signing from the existing
generation/recovery implementation. Both companion source projects are 1.3.9;
the existing installer feeds and packages have NOT been advanced.

Local verification: all 35 core web/database suites, TypeScript, four installer
packaging tests, and production web build passed. GitHub Windows build of both 1.3.9 companion variants, playback and packaging checks, and artifact creation passed (run 52031633958). Actual community in-game testing remains pending. The owner previously
validated the separate Tramatic companion; this is not proof of the community
binary or Mac behavior.

The existing web and Windows companion CI workflows also run for pull requests
targeting community-hosting-pilot. Publishing the companion still requires a
non-PR main-branch run; the pilot deploy workflow remains unchanged. Do not
merge into the deploying branch during the invited test.

CI exposed a missing registry base schema in the tracked source; include the schema-only SQL (no slot data or secrets) so a clean checkout can execute migrations and recovery tests.

Remaining gates: clean-checkout web CI, invited Mac/Windows/Linux testing, actual hosted
registration/Turnstile, owner recovery and hosted restore on disposable data,
legacy listener session transition, companion-key revocation after recovery,
measured Free-plan capacity, and explicit release approval. No private settings,
keys, songs, user records, or new paid resources are included.
