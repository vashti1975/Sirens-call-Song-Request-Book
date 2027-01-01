# Community Edition show controls update

January 1, 2027 · Website update

## What changed

- **Normal music** switches off with the last regular genre. If you open an older empty selection, it stays hidden until you turn it on. Turning it on restores the saved genres or enables every regular genre if none were selected. Use **All regular music** to reset a partial selection. Your holiday switches, individually hidden songs and existing requests stay as you set them.
- When MidiBard’s API keeps reporting idle during a song, the paired companion can take over after 30 seconds of continuous playback reports for that song. Pausing, switching songs or reconnecting the API restarts the check. The handoff counts the performance once and keeps the original requester credit. No new companion version is needed.

## MidiBard playback tracking

Connecting during a song leaves that song alone. Songbook now counts the next track even when MidiBard reuses a player ID, you reconnect while idle, or the next player loads paused. That request leaves the queue when playback starts. Resuming the same performance keeps its original play count. The paired companion and the request limit continue to work independently of API mode.

## Using the changes

Open the owner page and expand **Show controls**. Check the count beside **Preview** and open the listener view to confirm your selections. Halloween and Christmas stay independent of the main genre switch. A saved listener filter clears if its genre disappears. An intentional search stays in place until the listener clears it.

Enable **1 Hour** at any point in the current show. With the default five-minute reserve, 44 minutes played and eight minutes waiting leave three minutes for new music. A three-minute song fits exactly. A longer one is declined. Once the limit is reached the existing queue stays in place. Playback remains under the performer's control. The calculation uses saved song lengths, so changes to playback speed and time spent between songs can affect the actual finish time.

For a request received in game, select **Add /tell**, choose a song, optionally enter the character name and select **Add to queue**. The regular request gate, availability checks and name announcement setting apply. A queued song requested by multiple people reserves a single performance. When two listings have different lengths, the longer request must fit. A new request after a performance reserves a replay.

## Reliability

- Late or repeated playback updates no longer count the same performance twice. A stalled timer can recover, and queue positions remain available if the optional playback clock fails.
- A lost save response can be retried without adding the same new listing twice. A changed retry cannot silently replace newer information.
- An older sticker layout cannot undo a move to a sticker book. A failed reload preserves the draft while the listener retries.
- Hiding a location clears its manual and automatic publication together. Optional connections can be absent while the songbook is used.

## Installation

The [website setup ZIP](../downloads/Songbook-Website-Setup.zip) is for independent installations. Verify it with [its SHA-256 checksum](../downloads/Songbook-Website-Setup.sha256). The starter catalog remains empty.

Publishing this release does not update an already hosted Worker. The installer reopens a previously completed setup. Existing maintainers should back up their data and deploy the updated website to their existing Worker with the same D1 binding, credentials and pairing. No new database migration or companion installation is required for this change.
