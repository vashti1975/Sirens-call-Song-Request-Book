# Community Mac beta follow-up (source-only)
 
The invited Mac tester reported 42 passes, 11 issues, 6 failures and 2 untested checks with 1.3.8.0. The installer eventually worked after a game restart. Initial repository and Mac desktop-installer problems remain historical failures; the hosted pilot does not require a desktop installer. No live deployment, paid resources, private build or feed changes are included here.
 
## Lead bard selection
- The community companion remembers the character name and home-world ID locally when the owner explicitly pastes the pairing command. It never elects an alt or assigns ownership based on which client plays first.
- Alt clients, unbound legacy configurations, and logged-out clients do not report playback, heartbeat or location, and cannot send /say. The active character is checked before reporting and again before chat delivery; the shared config is checked against the in-memory pairing. A character rename/home-world transfer requires pairing again. To switch lead, rotate the owner pairing key then paste the replacement command on the new lead. Existing old binary clients should be updated and the key rotated to revoke old credentials. Separate physical machines must each be updated; do not share the secret.
- Dalamud may continue to list the plugin as installed/enabled on alts; this update makes those clients inert rather than modifying users' plugin collections. No changes to MidiBard or game settings. Private Tramatic compiled behavior is gated separately.
- Current web checks already assert named request announcements, the names on/off setting, matching and replay; make the requester-name setting visible. Retest the exact named-request behavior in-game with the new companion.
 
## Website follow-up
- Request alerts retain distinct newly observed IDs, handle multiple pending requests in a bounded burst, and retry audio on browser visibility or gesture. macOS browsers may still suspend background audio; actual Mac testing is required.
- Core request, show and paginated song controls remain open; buttons scroll to them. Maintenance and comments retain toggles. Match labels explain linking vs excluding an unlisted song. Inputs explicitly allow text selection and keyboard shortcuts avoid text inputs.
- Oversized supported static artwork is resized locally, save is blocked while preparing it, and errors/preview are visible; large GIFs still need a small file or HTTPS URL. Existing image storage remains compatible. Repeated unchanged appearance loads no longer rerender the entire page; hidden appearance polling is paused. Window-switch lag cause has not been established.
- Personal teal/purple/crimson themes are scoped to the signed-in listener, while guests see the band branding. A configured Passport URL appears in My profile; otherwise the page explains the existing Sticker Book and that a separate Passport is not yet connected. No personal Tramatic URL is hardcoded.
 
## Retest after validated staging deployment
1. Pair on lead (only once); check status on lead and alt. Play a named request with both clients enabled; only lead announces once including requester when names are enabled. Restart both clients; replay and play a new request; alt remains on standby. Confirm normal location and playback reports and logout/character-change safety.
2. Submit multiple requests, including while switching focus away and back; hear subsequent alerts and check the visible queue; test with sound permissions enabled on Mac.
3. Upload a logo and background, save, reopen listener and owner pages; verify persistence and supported resizing/error handling.
4. Change each personal theme with a different band theme, then refresh. Test Sticker Book / optional configured Passport link.
5. Verify controls remain open, match/unlisted choice, mouse and keyboard text selection, create song sets, mobile layout, restart and browser lag.
 
The existing standard MidiBard configuration did not expose pause/resume to the tester; no new playback controls are introduced. Windows builds of both variants and real Mac installation are mandatory before advancing the community installer feed. Retain the current invited deployment until checks and rollout approval.
