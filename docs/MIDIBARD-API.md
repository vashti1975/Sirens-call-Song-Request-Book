# MidiBard2 Alpha API

Under More tools → Setup, paste the HTTPS Cloudflare quick-tunnel root address and Remote Control token from MidiBard2 Alpha → Settings → Remote Control, then choose Connect API. Keep MidiBard's separate Accept song requests option off when using this songbook. Public listener requests remain suggestions in the songbook queue; only the performer chooses when music starts.

The token stays in this browser tab's session across refreshes. Refresh restores the fields but requires Connect API again. Forget details and Disconnect API clear the draft. Credentials are sent only in a Bearer header to the configured tunnel, through an owner-only, same-origin route. Redirects are rejected without forwarding credentials, and requests time out after 10 seconds.

Choose a playlist and Load song lengths to import its durations in one read-only operation. Playing every song is unnecessary. Saved filename choices take precedence; missing/ambiguous matches and ignored entries appear for review. Missing title/artist fields fall back to the filename. Malformed individual rows are reported without blocking readable songs. Existing or alternate arrangements keep the longest known duration for the one-hour request budget.

The panel polls playback every five seconds while the owner page remains open, including while More tools is collapsed. Connection/import never starts music or completes waiting requests. A new game performance updates Playing now, played labels and matching waiting requests. Connecting during an existing performance establishes a baseline without replaying its start.

Use MidiBard for playback and the paired songbook companion on the lead bard for /say delivery. Existing pairing commands remain supported. Request announcements include By Request and optionally supplied names; other songs announce title and artist. Turn off MidiBard's own Post Song if it would duplicate those announcements.

Playing at → Use MidiBard location reads the saved Remote Control performance location. It fills a draft; Save & show location explicitly publishes it. This does not enable MidiBard's public queue, start music, or reveal private queue/settings data.

Tests cover private authentication/origin checks, safe transport, Worker redirect compatibility, no automatic playback, 221-song bulk import, malformed/blank metadata, conservative durations, matching, live transitions, duplicate suppression and retained connection/playlist state while setup is hidden. Live use requires compatible MidiBard2 Alpha and Dalamud on the performer's PC.
