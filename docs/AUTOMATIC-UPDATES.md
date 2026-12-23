# Automatic Songbook and companion updates

The owner has authorized completing GitHub synchronization and necessary companion updates as part of each Songbook change, without a separate confirmation step. This authorization applies to work for Trama on the original project, not deployments of unrelated forks.

## Each Songbook change

1. Open the latest saved hosted source and fetch the latest `main` of `vashti1975/Sirens-call-Song-Request-Book`. Preserve concurrent changes; never force-push.
2. Implement and validate the hosted change. Port reusable behavior to the GitHub starter, retaining its empty catalog, generic artwork, appearance controls, example identity and independent migrations. The two sources intentionally differ. Do not bulk mirror the hosted tree.
3. Check whether HTTP contracts, companion routes, pairing, playback discovery, session tracking, heartbeats, announcements or packaging require companion changes. Website-only changes do not require a companion version bump.
4. Run the relevant web/database suites and TypeScript checks in each affected source. Use `npm run test:core` and `npm run typecheck` in the GitHub starter. The hosted source has standalone `scripts/test-*.mjs` suites; `test-songbook.mjs` needs `--experimental-vm-modules`. Build affected web sources before deployment.
5. For companion changes, update Version and AssemblyVersion in **both** projects, update manifests/changelog, commit and push. Follow the Windows `plugin-build.yml` run to a terminal result: .NET 10, pinned Dalamud API 15, C# regression checks, both compiled companions and installer validation. The existing release must remain available if checks fail. Never overwrite a release tag or publish a source ZIP as an installer.
6. After a verified release, update the hosted installer mirror from the release assets, verifying SHA256SUMS before deploying. Preserve the current Site audience and pairing keys. Verify the saved source/deployment and GitHub commit/workflow results before reporting success.
7. Report the completed change and checks, and state any remaining installation or live-game verification. A successful build does not prove live FFXIV behavior.

## Upstream compatibility watch

The connected hourly task must inspect **zunetrix/MidiBard2**, including prereleases and tags. The original MidiBard repository alone is insufficient. `ZuneBardAlpha` is the runtime assembly identity, not a separate repository to guess.

- Read releases: https://api.github.com/repos/zunetrix/MidiBard2/releases?per_page=10
- Read tags: https://api.github.com/repos/zunetrix/MidiBard2/tags?per_page=10
- Use `docs/midibard-compatibility.json` as the reviewed baseline; compare source commits, not just release titles or version strings. Also inspect relevant unreleased changes on the default branch.
- Review HTTP contracts, endpoints and service behavior; active command registry, PlaybackCommands, PlaybackSession.Current, BardPlayback filename/time/running state; and target/API changes. Fetch the exact new files and inspect the diff before updating the baseline.
- If compatible, retain the existing plugin version and record the reviewed commit and evidence. If incompatible, implement the smallest fix, add behavioral regression coverage and complete the checks/release procedure above.
- Preserve manual playback: listener requests only enter the Songbook queue. Connect, duration import, polling, discovery and idle heartbeat must not start music, enable native requests or change MidiBard settings.
- Do not publish songs, personal art, live data, keys, tunnel tokens, backup snapshots or account grants.
- Missing access, failed checks, ambiguous upstream state or installation barriers are blockers to report, not reasons to claim compatibility. Stay quiet when there is no meaningful change.

## Verified state — December 8, 2026

Repository write permission is available. GitHub Windows run [48016490325](https://github.com/vashti1975/Sirens-call-Song-Request-Book/actions/runs/48016490325) successfully tested, compiled and published [v1.3.6](https://github.com/vashti1975/Sirens-call-Song-Request-Book/releases/tag/v1.3.6), including both installer ZIPs, feed and checksums.

Reviewed upstream `v1.15.0.184`, commit `4eebe4ef8bdc9c95e96f70ccaf22e5301149ef8a`, against the earlier supported commit `2601730974804fb1e643a88d3b59fcdb8ee95e1d`. RemoteControlContracts, RemoteControlEndpoint, RemoteControlServer, PlaybackCommands, PlaybackSession and BardPlayback are unchanged. PluginCommandManager adds a root alias while retaining the registry used by the companion. RemoteControlService adds an in-game request-load blocker without changing the consumed wire contract. New native request management does not alter Songbook request isolation.

The complete GitHub starter web/database regression suite passed on December 8, including no automatic playback, authorization, duration imports, API/companion failover, duplicate announcement protection and private backups. These are source/automated checks, not a live FFXIV certification. Companion v1.3.6 is retained; no binary changes are needed for this upstream diff.

Published plugin updates become available in Dalamud's custom repository. Installing/updating and verifying playback on the gaming PC still require the user's Dalamud session; the scheduled task does not silently control that computer.

## Hosted listener sign-in refresh — December 16, 2026

The Tramatic-hosted site now refreshes the listener profile immediately when its Discord bridge verifies a session. An expired or invalid bridge token cannot fall back to a different platform identity. The generic starter uses platform sign-in and does not include the Tramatic Discord bridge, so the hosted-only implementation stays out of this starter. No companion protocol or database migration changed. Hosted listener, sticker-book, Discord identity and TypeScript checks passed.

## Mobile transfer approval — December 16, 2026

The hosted Tramatic transfer page now sends the signed, expiring proof directly to the Tramatic account service after the listener approves. The service checks the active Discord reference and original snapshot eligibility. The original manual code remains available on failure. This hosted integration is excluded from the generic starter. Transfer tests, TypeScript and the hosted build passed. No companion or database migration changed.

The hosted transfer page now explains missing original profiles and offers account switching. Anonymous visitors see a sign-in step. Transfer authorization remains enforced. Hosted build, type checks and transfer tests passed. This hosted-only change does not affect the generic starter or companion.

Transfer approval is now available on the original listener request page for Tramatic mobile users who cannot open the standalone transfer route. The original account and same-origin POST are required; the signed proof is sent directly to the Tramatic service. Hosted build, type checks and listener tests passed. The generic starter and companion are unaffected.

The hosted original-profile approval now hands a signed proof to Tramatic through a browser form. Verified links no longer require a historical inventory snapshot; original-account authentication and an active Discord reference remain required. Hosted build and type checks passed. The generic starter and companion are unaffected.

## Hosted Passport navigation — December 23, 2026

The personal Tramatic listener profile now displays a mobile-friendly Concert Passport information box with a direct link to the existing Vercel Passport. It uses top-level navigation from the embedded listener page. No account, sticker, request, pairing or companion protocol changes were made. Hosted TypeScript, listener profile, sticker book, mobile transfer, Discord auth and web build checks passed; the hosted publication succeeded. The personal destination is intentionally excluded from the generic starter; a configurable Passport shortcut belongs in the Community Edition. No companion release is required.
