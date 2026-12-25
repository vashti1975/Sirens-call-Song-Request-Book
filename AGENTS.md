# Songbook maintenance

Read `docs/AUTOMATIC-UPDATES.md` before maintaining this repository. Validate each change, synchronize GitHub, and publish necessary companion updates only after successful builds and regression tests.

Keep deployments independent and preserve their pairing keys, listener collections, and audience. Never bulk-copy live deployment data or credentials into source.

Listener requests must never start music. Connecting, importing durations, polling, idle heartbeat and playback discovery remain read-only with respect to MidiBard playback/settings.

For upstream compatibility checks use the reviewed baseline in `docs/midibard-compatibility.json`; review exact changes before advancing it. Preserve existing compatibility targets and require successful Windows builds before updating installer feeds.

When changing deployed web code, rebuild the downloadable website setup and verify its published checksum.
