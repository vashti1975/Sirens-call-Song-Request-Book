# Siren's Call Song Request Book

A basic, customizable song-request program for Final Fantasy XIV bards and bard bands.

This starter has an **empty catalog**, a simple slate-and-blue theme, and a generic moogle bard chibi. It contains no personal songs, song lists, song durations, filename matches, character images, band logos, private account grants or live-site database snapshots.

## Latest updates — December 8, 2026

- Named, private sticker books with named pages, eight backgrounds, touch placement and bulk **Move page stickers into book** transfers. Saving the transfer commits both changes together.
- Personal request positions and wait estimates, using live playback when available and an honest unavailable state when timing is uncertain.
- API/companion connection status beside the owner request list, temporary API retries and recovery through the existing companion without re-pairing or losing connection drafts.
- Independent Normal music, Halloween and Christmas switches, listener holiday availability notices and server-enforced request visibility.
- Audible incoming-request alerts with a test button and volume control; keep the owner tab open and unmuted.
- Seasonal reward windows and permanent collected ownership, with replaceable generic reward slots in this starter.
- Existing appearance controls, empty catalog and generic artwork remain available. Companion **v1.3.6** adds read-only idle heartbeats; earlier v1.3.5 remains compatible with the website.

## Performance and recovery

Unchanged song lists no longer download on each live update. Profiles refresh less often, book pages load on opening, inactive listener tabs slow down, and owner request alerts continue in the background. A device-local Performance mode reduces animation and effects. Daily private backups retain 14 daily and 5 manual copies, with owner-only downloads and a checksum-checked restore tool.

See [performance changes and simulated load results](docs/PERFORMANCE.md) and [backup setup and recovery](docs/DAILY-BACKUPS.md). A clean self-hosted copy must configure private R2 storage and an authorized backup schedule before unattended backups can run.

## Included

- Owner song management, listener requests, optional in-game names, queue controls, played status and Playing Next.
- Search, filters, sorting, mobile layouts, request opening/closing and optional one-hour performance limits.
- Optional listener profiles, favorites, music-note rewards, milestone stickers and simple collectible reward slots.
- A compact Playing at feature with city choices, venue addresses and pasted FFXIV pin coordinates.
- **Appearance controls** on the owner page: change title, subtitle, colors, logo, background image and default chibi, and optionally enable the animated music background. Images can be uploaded or supplied by URL.
- Normal Dalamud installer support for the configurable Siren’s Call companion and the compatible Tramatic Sync variant, with Windows builds and versioned releases.
- Persistent Ignore this song / Allow matching and same-key Refresh connection, with separate pending and confirmed connection status.
- Database migrations, dependency lockfile, documentation and tests using invented fixtures.

![Default generic chibi](public/default-chibi.png)

## Quick start

Use Node.js 22.13 or newer.

```bash
npm ci
# Copy .dev.vars.example to .dev.vars
npm run db:local
npm run dev
```

Open `http://localhost:5173/`, click Owner sign in, and add your own songs. The bundled local sign-in uses the example development identity. No music or song list is supplied.

```bash
npm run typecheck
npm run test:core
npm run build
```

## Documentation

- [Setup and hosting](SETUP.md)
- [Feature guide](FEATURES.md)
- [Appearance customization](docs/CUSTOMIZATION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Rebuilding notes](docs/BACKUP-AND-RESTORE.md)
- [Owner workspace](docs/OWNER-WORKSPACE.md)
- [MidiBard2 Alpha API](docs/MIDIBARD-API.md)
- [MidiBard companion](docs/MIDIBARD.md)
- [Plugin build, installer and migration](docs/PLUGIN-INSTALLER.md)

The web app uses React, TypeScript, Vinext/Vite, Cloudflare Workers and D1. Shared requests and protected owner actions require server hosting; GitHub Pages alone is insufficient. Sites supplies the production ChatGPT authentication integration; another host needs an equivalent trusted identity layer.

This repository is a reusable starter. Uploading it does not modify or redeploy the original owner's songbook. The hosting manifest has no production project ID.

Licensed under AGPL-3.0 (see LICENSE). Vendored dependency notices stay with their files. The default chibi is a newly generated generic asset; Final Fantasy XIV and associated game elements belong to their respective owners. This is an unofficial fan project.

## Dalamud installation

Add this repository URL under `/xlsettings` → **Experimental** → **Custom Plugin Repositories**, enable it and save:

```text
https://raw.githubusercontent.com/vashti1975/Sirens-call-Song-Request-Book/main/pluginmaster.json
```

In `/xlplugins`, install **Siren’s Call Song Request Book** for a configurable hosted songbook, or **Tramatic Sync** when replacing the existing Tramatic development installation. Install one companion on the lead bard. Disable the development copy and remove its Dev Plugin Locations entry before enabling the installed copy. Keep the saved configuration; Tramatic Sync retains its internal name, `/tramaticsync` command and existing key format.

The feed becomes usable after the first successful release build and public repository access. Each release includes compiler-built API 15 DLLs, matching manifests and checksums. In-game operation still needs verification in FFXIV. See the [installer guide](docs/PLUGIN-INSTALLER.md) for migration and recovery.

Public installer mirror for the same compiled general and Tramatic packages: [https://tramatic-songbook.affectionategecko4.chatgpt.site/pluginmaster.json](https://tramatic-songbook.affectionategecko4.chatgpt.site/pluginmaster.json). This mirror remains usable while GitHub repository visibility is being changed.
