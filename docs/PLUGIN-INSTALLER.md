# Dalamud plugin installation

See the [setup guide](../SETUP.md).

1. In FFXIV, open `/xlsettings` → **Experimental** → **Custom Plugin Repositories**.
2. Add and enable:

```
https://raw.githubusercontent.com/vashti1975/Sirens-call-Song-Request-Book/main/community-pluginmaster.json
```

3. Save, open `/xlplugins`, and install **Siren's call Song Request Book** (SongbookSync) on the lead bard.
4. With standard MidiBard 2 enabled, copy the pairing command from your Songbook owner page. Test one song manually.

Use `/songbooksync status` to check the connection. **Refresh connection** preserves the key, matching decisions, and history. Replace a key only if lost or revoked. If migrating from a development installation, disable that copy first and retain your existing local configuration.

## Developer checks

Build and test against .NET 10 and Dalamud API 15. Run the Windows release workflow, verify the package and checksum, and publish the current generic companion feed. Do not overwrite existing release tags. Live installation and playback require a game test.

## First-install troubleshooting

Invited browser-hosted testers need only their assigned website in a browser and the in-game community companion. Do not run the separate self-hosting installer. If the plugin is not listed, check the repository URL, enable and save it, and refresh. If the plugin is listed with its version but installation fails, the repository already loaded: restart FFXIV once, then retry. If it still fails, collect the relevant `/xllog` error, OS and plugin version; redact all keys and private data. Do not bypass Apple security or use the private Tramatic feed.

The staged release workflow generates and validates the community-only feed from the matching checksummed compiled ZIP before publication. The existing live feed and invited pilot remain unchanged until release approval. After the next staged generation-bound hosted website upgrade or owner recovery, owners must pair once with a replacement key. Ordinary refreshes and plugin-only updates need no replacement.
