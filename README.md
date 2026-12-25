# Siren’s Call Song Request Book — Community Edition

A free-to-host, browser-based songbook for FFXIV bards using **MidiBard 2**. Your listeners can request songs from a phone, Mac or PC. Install the companion on the lead bard only. The website never starts game playback.

**Community beta:** the owner dashboard, request queue and database have automated checks. Follow the setup below; report installation or in-game problems under [Issues](https://github.com/vashti1975/Sirens-call-Song-Request-Book/issues). Do not replace an existing working songbook without a backup.

## Start here

1. Make a free [GitHub account](https://github.com/signup) and a free [Cloudflare account](https://dash.cloudflare.com/sign-up).
2. Follow the [step-by-step website setup](SETUP.md). Cloudflare hosts your own songbook and database; no server purchase or custom domain required within free-plan limits.
3. Follow the same guide to install the **SongbookSync** companion in Dalamud, pair your own website and test one song.
4. Share your own website’s `/requests` link with listeners.

[![Deploy to Cloudflare](https://deploy.workers.cloudflare.com/button)](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2Fvashti1975%2FSirens-call-Song-Request-Book)

**Before pressing Deploy:** read the Cloudflare settings in [SETUP.md](SETUP.md). Do not select paid products.

### What you get

- Compact owner dashboard: now playing, next request, request open/closed, lifetime totals and most requested songs.
- Automatic song matching and durations when the companion reports a recognized song; review only unmatched songs.
- Searchable song catalog, song sets, private feedback and appearance customization.
- Listener requests without an account; optional listener profiles, stickers and music-note rewards **off by default**.
- Each website has its own empty catalog, D1 database, pairing key and owner sign-in.

### Already have your website?

Add this repository to Dalamud:

```
https://raw.githubusercontent.com/vashti1975/Sirens-call-Song-Request-Book/main/community-pluginmaster.json
```

Choose **Siren's call Song Request Book** (SongbookSync). This community feed has only the generic plugin; there is no need to install Tramatic Sync. See [plugin setup](SETUP.md#3-install-the-dalamud-companion).

### Help and technical details

- [Setup and troubleshooting](SETUP.md)
- [Customization](docs/CUSTOMIZATION.md)
- [Privacy, data and backups](docs/DAILY-BACKUPS.md) (automatic R2 backups are not included in the free setup)
- [Developer notes](docs/ARCHITECTURE.md)
- [Report an issue](https://github.com/vashti1975/Sirens-call-Song-Request-Book/issues)

This community starter contains no private Tramatic records, songs, credentials, artwork or live hosting IDs. It is an unofficial fan project licensed under AGPL-3.0. Existing private installer URLs and release history are maintained for compatibility, not recommended for a new community setup.
