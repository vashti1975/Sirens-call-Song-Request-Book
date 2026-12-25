# Developer release workflow

1. Fetch the latest main branch and preserve concurrent changes.
2. Implement and validate the change. Keep each deployment's data and credentials separate from source.
3. Check whether companion contracts changed. Website-only fixes do not require a companion version bump.
4. Run `npm run typecheck`, `npm run test:core`, and `npm run build`. For website changes, rebuild and verify the downloadable [website installer](WEBSITE-INSTALLER.md).
5. For companion changes, update versions and run the Windows release workflow using .NET 10 and API 15; verify compiler output, regression checks, manifests and SHA-256 checksums before publishing. Maintain compatibility artifacts independently; don't overwrite existing releases or publish source ZIPs as plugin installers.
6. Verify the public feed, installer download and release records. Report remaining real-game and deployment checks honestly.

Requests must not initiate playback. Connection and metadata polling stay read-only with respect to MidiBard settings and playback. Preserve pairing keys and existing request history during updates.

For upstream compatibility maintenance, review the exact changed source and recorded baseline in `midibard-compatibility.json` before modifying the companion. A new upstream release alone is not a reason to rebuild a compatible plugin.
