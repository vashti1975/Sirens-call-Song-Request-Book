# Website installer maintenance (developers)

The community installer uses the official Wrangler browser OAuth flow, a distinct Worker and D1 database per installation, and a generated owner key. It provisions only D1 and Workers (no R2, paid plan or domain). The user confirms their selected Free account before creation. The state and recovery key are held locally; no credentials or records are part of the public download.

Use Node 24 and the locked repository dependencies:
```sh
npm ci
npm run typecheck
npm run test:core
npm run build
node scripts/package-website-setup.mjs /tmp/songbook-website-setup
```

ZIP the **contents** of that directory, not its parent. Include the license, installer entry points, compiled assets and migrations. Do not include any database, environment file, owner key, site identity or source ZIP. Run a Wrangler dry run using a generated config from `installer/setup.mjs` against the packaged entry point. Verify the archive and publish its SHA-256 with the ZIP at `downloads/Songbook-Website-Setup.zip`. Update this archive whenever changing deployed app code, then verify the published download. Do not regenerate the Dalamud plugin unless its code or contract changes.

The Windows and Mac bootstraps download pinned, checksum-verified Node archives from nodejs.org and use a pinned Wrangler version. Update both checksums from the official release manifest when bumping Node. Test real browser OAuth, new free-account workers.dev subdomain setup, interrupted deployment recovery, Windows and Mac startup on real hardware before marking the beta verified. Automated tests mock the cloud writes; dry run does not create a Worker.

For local development only: copy `.dev.vars.example` to `.dev.vars`, run `npm run db:local`, then `npm run dev`. For a manual independent deployment, configure a new D1 DB in `wrangler.json`, authenticate Wrangler in the desired account, apply migrations, and set `SONGBOOK_OWNER_KEY` as a secret. Never enable `SONGBOOK_AUTH_MODE=sites` for an independent public Worker. Existing ChatGPT Sites use independently trusted authentication and the private deployment-specific owner email.

The old Git-linked Deploy to Cloudflare workflow is not recommended for community users.
