# Songbook maintenance

For work authorized by Trama on the original hosted Songbook and its canonical GitHub repository, read `docs/AUTOMATIC-UPDATES.md` and complete the change through validation, GitHub synchronization and any necessary companion release. Do not stop after changing only the website or promise a release before its build succeeds.

Preserve the reusable GitHub starter's generic appearance, empty catalog, independent migrations and private-data exclusions. Port shared fixes deliberately; never bulk-copy the production tree. Preserve saved pairing keys, listener collections and the current Site audience.

Listener requests must never start music. Connecting, importing durations, polling, idle heartbeat and playback discovery remain read-only with respect to MidiBard playback/settings.

Use `zunetrix/MidiBard2` for Alpha upstream checks and `docs/midibard-compatibility.json` for the reviewed baseline. Review new source/API changes before advancing it. Both companion variants require synchronized versions and successful Windows builds before a new installer feed is published.

This standing owner authorization does not authorize deploying a fork to the original owner's Site.
