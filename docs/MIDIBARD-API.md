# MidiBard2 Alpha API connection

The songbook can use the HTTP API already provided by [Zune’s MidiBard2](https://github.com/zunetrix/MidiBard2/tree/main/Midibard/RemoteControl). Playback controls and song lengths use that API. Optional in-game /say delivery uses the existing paired songbook plugin.

## Connect

1. In MidiBard2 Alpha, open Settings → Remote Control. Enable its server and Cloudflare tunnel. MidiBard manages the tunnel; its configured `cloudflared` command must be available on the gaming PC.
2. On the owner songbook page, open MidiBard2 Alpha. Paste the HTTPS `*.trycloudflare.com` address without any page path, query or token, then enter the separate Remote Control token.
3. Select Connect API, choose a playlist, then select Load song lengths.
4. Start a new song. Keep the owner tab open during your show for live Playing now and request completion. A song already playing when you connect is treated as the baseline, so connecting cannot complete requests for an earlier performance.

The token stays in the owner tab’s memory. It is sent in a Bearer header to MidiBard through an owner-only, same-origin songbook route and is never stored in browser storage or the songbook database. Reloading the page requires reconnecting. If not reconnecting, choose Stop API updates to return to the old companion. Temporary tunnel addresses may change when MidiBard restarts.

This first integration accepts MidiBard’s Cloudflare quick-tunnel addresses. Localhost, ngrok and custom tunnel hostnames are not accepted by the hosted songbook. The server has a 10-second request timeout and refuses redirects.

## Performer chooses what plays

Tramatic listener requests only enter the songbook’s waiting queue. They never call MidiBard’s public request API or a playback endpoint. Connection, playlist browsing, song-length import and background polling do not start music. Only an explicit owner action on a play control sends a play/load/ensemble command. The control route requires owner identity and same-origin protection, even if a listener knows a MidiBard API token.

Keep **Accept song requests** off under MidiBard’s own Remote Control → Song Requests settings. This disables its separate built-in queue while leaving its server, playlists, lengths and playback controls available. Turning only **Auto-play requests** off does not isolate that queue from MidiBard’s next-song navigation. Listener requests should use the Tramatic songbook request page.

## Lengths and controls

Playlist and playback responses contain `durationMs`. The songbook imports the selected playlist using saved filename choices, filename matching and song name/artist metadata. It rounds milliseconds upward to whole seconds. Ignored songs, reset matches, invalid files, missing durations and ambiguous titles are reported for review. No music files are uploaded, and importing lengths does not add songs, play music or complete requests.

Different arrangements keep the longest imported or existing length and are reported. This preserves the conservative one-hour request budget already used by the songbook. Owner edits remain available when a particular shorter arrangement should be used.

Play, pause, stop, previous, next and ensemble controls use the API’s current playback handle. Selecting a playlist song uses persisted playlist/song IDs and `play: true`, allowing MidiBard to choose solo playback or its ensemble ready check. MidiBard’s reported availability enables each control.

API mode reserves playback state, played totals and request completion for the API. The paired v1.3.4 companion may retrieve the prepared announcement for the same current live filename, but it cannot write playback or complete requests in API mode. Saved filename choices, ignored songs, connection keys and historical requests remain available. Disconnecting stops the live label and restores the companion’s usual playback role.

## Chat and verification

The reviewed API has no arbitrary in-game chat endpoint. Keep the paired **Siren’s call Song Request Book v1.3.4** companion enabled on the lead bard for /say delivery. Its existing connection key and announcement switch work with API mode; this change needs no new plugin download.

The songbook prepares these messages from the requests waiting at the API performance start:

- Requested song with Names in /s on and a supplied name: `By Request by Name ♪ Title — Artist ♪`.
- Requested song with no supplied name, or Names in /s off: `By Request ♪ Title — Artist ♪`.
- Non-requested song: `♪ Title — Artist ♪`.

Use the existing **Names in /s** owner switch to include or omit requester names. `/tramaticsync announcements on|off` or `/songbooksync announcements on|off` controls the installed companion’s overall chat delivery. Turn MidiBard’s own Post Song off if it is also enabled, to avoid a second announcement.

Only a fresh, currently playing API performance with the same exact filename can supply a message. An authenticated companion event claims delivery for that API performance; a second companion event cannot claim it. The installed companion remembers successful /say sends for its local event, so pauses, resumes and retries do not repeat chat. A new replay may announce the new performance and its waiting requests. Unknown songs, stopped playback and expired API updates return no announcement. Keep the owner API tab open and run the companion only on the lead bard.

Automated tests cover authentication/origin checks, private token transport, URL validation, playlist matching, duration conversion, one-hour totals, live start/pause/resume/replay, read-only companion chat delivery, optional-name formatting, duplicate-companion suppression, stale-file/expired-playback rejection and playback handles. Actual MidiBard2 Alpha installation, tunnel connectivity and live FFXIV playback must still be checked on the gaming PC.

## Upstream contract

Verified against commit `0ee25d340785196ea67522aaf52fa3a6b85b9ddc` of `zunetrix/MidiBard2`:

- [RemoteControlContracts.cs](https://github.com/zunetrix/MidiBard2/blob/0ee25d340785196ea67522aaf52fa3a6b85b9ddc/Midibard/RemoteControl/RemoteControlContracts.cs)
- [RemoteControlEndpoint.cs](https://github.com/zunetrix/MidiBard2/blob/0ee25d340785196ea67522aaf52fa3a6b85b9ddc/Midibard/RemoteControl/RemoteControlEndpoint.cs)
- [RemoteControlServer.cs](https://github.com/zunetrix/MidiBard2/blob/0ee25d340785196ea67522aaf52fa3a6b85b9ddc/Midibard/RemoteControl/RemoteControlServer.cs)
