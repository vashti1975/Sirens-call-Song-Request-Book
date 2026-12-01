# Owner workspace

Playing at is the first visible item below the owner header. The incoming request list stays directly below it and remains visible when optional tools are opened.

More tools is collapsed by default beneath requests. It contains Songs, Setup and Comments. Setup holds MidiBard connection/playback controls, playlist imports, matching, announcement preferences, one-hour limit, new-show action, appearance/performance options and maintenance. The public starter additionally preserves its appearance editor.

The MidiBard component stays mounted and polling while tools are closed. Opening or closing tools never reconnects, starts music or clears credentials. The existing tab-session draft and refresh/reconnect behavior are preserved. The slash shortcut expands tools, opens Songs and focuses search. Song selection is a reference and does not start music.

Verification: TypeScript and the API panel/import regression tests pass. The change reorders existing components; owner authorization, listener requests and live playback endpoints are unchanged.
