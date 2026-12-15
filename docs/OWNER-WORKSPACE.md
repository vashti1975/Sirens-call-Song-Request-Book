# Owner workspace

Playing at is the first visible item below the owner header. The incoming request list stays directly below it and remains visible when optional tools are opened.

More tools is collapsed by default beneath requests. It contains Songs, Setup and Comments. The request area includes connection status, request sounds, music-section switches, announcement preferences, the one-hour limit, lengths, new-show action and performance view. Setup holds MidiBard connection/playback controls, playlist imports, matching, appearance options and maintenance. The public starter additionally preserves its appearance editor.

The MidiBard component stays mounted and polling while tools are closed. Opening or closing tools never reconnects, starts music or clears credentials. The existing tab-session draft and refresh/reconnect behavior are preserved. The slash shortcut expands tools, opens Songs and focuses search. Song selection is a reference and does not start music.

Verification: TypeScript and the API panel/import regression tests pass. The change reorders existing components; owner authorization, listener requests and live playback endpoints are unchanged.


## Deployment-specific Discord access

The Tramatic hosted Songbook can accept a short-lived HMAC-signed identity from its trusted website through the `x-tramatic-auth` request header. The issuer must verify a Discord session and an existing account link before signing; the Songbook checks the signature, audience and brief expiration. Owner access is granted only to the configured owner identity. Listener browsing and song requests remain public. The generic GitHub starter keeps its existing ChatGPT authentication unless a deployment configures its own trusted issuer; never copy production account identifiers or signing secrets into this repository. This bridge does not change MidiBard companion routes or playback behavior.
