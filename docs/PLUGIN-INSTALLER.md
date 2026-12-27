# Dalamud plugin installation

See the [setup guide](../SETUP.md).

1. In FFXIV, open `/xlsettings` → **Experimental** → **Custom Plugin Repositories**.
2. Add and enable:

```
https://raw.githubusercontent.com/vashti1975/Sirens-call-Song-Request-Book/main/community-pluginmaster.json
```

3. Save, open `/xlplugins`, and install **Siren's call Song Request Book** (SongbookSync) in Dalamud.
4. With standard MidiBard 2 enabled, copy the pairing command from your Songbook owner page. Paste it on the lead bard only. Version 1.3.10 remembers the lead character even after restart; others remain on standby. Existing users upgrading from an earlier version paste the original pairing command once, or replace the key if it is no longer available. Test one song manually.

Use `/songbooksync status` to check the connection. **Refresh connection** preserves the key, matching decisions, and history. Replace a key only if lost or revoked. If migrating from a development installation, disable that copy first and retain your existing local configuration.

## Developer checks

Build and test against .NET 10 and Dalamud API 15. Run the Windows release workflow, verify the package and checksum, and publish the current generic companion feed. Do not overwrite existing release tags. Live installation and playback require a game test.
