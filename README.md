# Siren’s Call Song Request Book — Community Edition

A free-to-host, browser-based songbook for FFXIV bards using **MidiBard 2**. The owner and listener pages are designed for modern browsers on Windows, macOS and Linux; listeners can also use a phone. Pair the companion on the lead bard; other characters remain on standby. The website never starts game playback.

**Community beta:** the owner dashboard, request queue and database have automated checks. Follow the setup below; report installation or in-game problems under [Issues](https://github.com/vashti1975/Sirens-call-Song-Request-Book/issues). Do not replace an existing working songbook without a backup.

## Start here

Create your website once, on one computer. After that, open it in your browser on any supported device. Listeners do not install anything.

1. Create your website: [sign up for a free Cloudflare account](https://dash.cloudflare.com/sign-up), then [download Website Setup](https://raw.githubusercontent.com/vashti1975/Sirens-call-Song-Request-Book/main/downloads/Songbook-Website-Setup.zip). Extract the ZIP, then open the installer for your computer:
   - **Windows:** Double-click `Install.cmd`.
   - **Mac (Intel or Apple silicon):** [Follow the Mac setup steps](SETUP.md#mac-setup-without-installcommand) using the official Node.js installer. No security setting changes.
   - **Linux (64-bit Intel/AMD or ARM):** Open a terminal in the extracted folder and run `bash Install.sh`.
2. [Install SongbookSync in Dalamud](SETUP.md#2-install-the-dalamud-companion).
3. [Connect MidiBard 2](SETUP.md#3-connect-your-songbook), test one song, and share your website’s `/requests` link with listeners.

[Full step-by-step setup guide](SETUP.md)

### What you get

- Compact owner dashboard: now playing, next request, request open/closed, lifetime totals and most requested songs.
- Automatic song matching and durations when the companion reports a recognized song; review only unmatched songs.
- Searchable song catalog, song sets, private feedback and appearance customization.
- Listener requests without an account; optional listener profiles, stickers and music-note rewards **off by default**.
- Each website has its own empty catalog, D1 database, pairing key and owner sign-in.

### Show controls update · December 2026

- **1 Hour** counts music already played in this show plus the queue, even when switched on late. The default five minutes for bows and cheers leaves 55 minutes for music. Change the reserve from 0 to 10 minutes in **Show controls**.
- **Add /tell** lets the owner enter an in-game request and an optional name. It uses the regular queue, time checks and announcement settings. The website does not read private chat.
- **Normal music** remembers the selected genres. When it is off, select one genre to show just that genre alongside any enabled holiday sections. The preview shows how many songs listeners can see.
- Improved recovery after a dropped connection, stalled playback clock or interrupted save. See [the release notes](docs/SHOW-CONTROLS-UPDATE.md) for details.

The [installer checksum](downloads/Songbook-Website-Setup.sha256) covers the website ZIP. Existing independent sites keep their own deployments. This update does not require a new companion.

### Dalamud repository URL

Add this repository to Dalamud:

```
https://raw.githubusercontent.com/vashti1975/Sirens-call-Song-Request-Book/main/community-pluginmaster.json
```

Choose **Siren's call Song Request Book** (SongbookSync).

### Help and technical details

- [Setup and troubleshooting](SETUP.md)
- [Customization](docs/CUSTOMIZATION.md)
- [Privacy, data and backups](docs/DAILY-BACKUPS.md) (automatic R2 backups are not included in the free setup)
- [Developer notes](docs/ARCHITECTURE.md)
- [Report an issue](https://github.com/vashti1975/Sirens-call-Song-Request-Book/issues)

This is an unofficial fan project licensed under AGPL-3.0.

## Optional Discord gig-start announcements

Set up your own band's scheduled announcements using the [gig announcement guide](docs/GIG-ANNOUNCEMENTS.md). Disabled by default.
