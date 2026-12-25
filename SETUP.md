# Get your Songbook running

## 1. Install the Dalamud companion

No GitHub account or Cloudflare account is required to install the plugin.

1. Open FFXIV on your **lead bard** with standard MidiBard 2 enabled. [Dalamud / XIVLauncher setup](https://goatcorp.github.io/).
2. In game chat enter `/xlsettings`. Open **Experimental → Custom Plugin Repositories**.
3. Paste this URL in the repository field, add it, enable it, then save:

   ```
   https://raw.githubusercontent.com/vashti1975/Sirens-call-Song-Request-Book/main/community-pluginmaster.json
   ```

4. Enter `/xlplugins`, search for **Siren's call Song Request Book**, and install it. The community feed contains only **SongbookSync**. Do not install a second companion or the development version.

## 2. Connect your Songbook

Open your existing Songbook website. If you do not have one yet, see the optional website hosting section below.

1. On your owner website, click the small MidiBard connection indicator → **Pair normal MidiBard** → **Generate key**. Click **Copy command**.
2. Paste the complete command into game chat and press Enter once. It includes your own HTTPS website and private key. Never share this command or the key.
3. Type `/songbooksync status` in game. Start one test song manually in MidiBard 2.
4. Check the website connection indicator, **Now playing**, and duration. If the filename is ambiguous, use **Match or ignore** once. Confident matches are saved automatically; you do not need to match every song manually.

The companion is read-only for MidiBard playback. Requests never start songs. This beta is for **standard MidiBard 2**, not Alpha API, LightAmp or other players.

## 3. Make it your own

- Open the owner dashboard → **Songs**. Add your song titles, artists and optional song sets; start with one known test song.
- Configure title, logo and colors in appearance settings.
- In **Maintenance → Listener rewards**, choose **Turn on** if you want optional listener profiles, favorites, music notes and stickers. Leave it off for requests only. Existing collections remain saved when switched off. On the independent Cloudflare deployment, optional listener profiles belong to the current browser; clearing the cookies or moving devices loses access. Do not promise cross-device recovery in this beta.
- Use the requests control to open or close requests before a show. Listeners can use `/requests` without a profile.

## 4. Test before a show

- Open your website with `/requests` appended in a private browser tab.
- Request your test song and confirm it appears in the owner queue.
- Play it manually and verify the website marks the request played and advances the queue. If announcements are unwanted, type `/songbooksync announcements off`.
- Close requests and check that a new request is blocked.
- Turn rewards off/on in Maintenance as desired; requests work either way.
- Share the listener link only after testing.

## Optional: Host your own website (Cloudflare)

Only follow this section if you need to host your own Songbook website. It is separate from installing the Dalamud plugin. Cloudflare's deployment process may ask you to authorize a repository account; that is a hosting-provider requirement, not a plugin requirement.

1. Create or sign in to [Cloudflare](https://dash.cloudflare.com/sign-up). Choose the **Free** Workers plan; you do not need a custom domain, Workers Paid or R2. See [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/) and [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/). Free quotas apply; if exceeded, the free service can stop responding rather than upgrade automatically.
2. Open [Deploy to Cloudflare](https://deploy.workers.cloudflare.com/?url=https%3A%2F%2Fgithub.com%2Fvashti1975%2FSirens-call-Song-Request-Book). Follow the provider’s repository connection and deployment prompts.
3. Give your Worker and new D1 database distinct names (for example `my-band-songbook` and `my-band-songs`). Do not select another band’s existing database.
4. In the build settings, use these exact values (copy/paste, no editing source):
   | Field | Value |
   | --- | --- |
   | Build command | `npm run build` |
   | Deploy command | `npm run deploy:cloudflare` |
   | Root directory | Repository root |
   The deploy command applies the database migrations before publishing. If prompted for a preview command, disable automatic preview deployments; production uses your own database.
5. Under **Secrets**, set `SONGBOOK_OWNER_KEY` to a unique password-manager-generated random value of at least 32 characters. Keep it private. Do not use the example development email as a password. Do not configure `SONGBOOK_AUTH_MODE=sites` on an independent Cloudflare deployment. If the deployment page does not offer secrets, add it from the Worker’s **Settings → Variables and Secrets → Add → Secret** after deployment.
6. Click Deploy. Wait until it succeeds. Copy the HTTPS `workers.dev` address shown in the dashboard.
7. Open the website in your browser. Select **Owner sign in**, enter your owner key, and sign in. The database is empty on purpose. If it says setup incomplete, check the required secret and deploy again.

**Important:** this new Cloudflare onboarding path is a community beta; the live one-click provider flow has not yet been verified end-to-end. If the provisioning screen differs, report it rather than purchasing a plan or changing the code. Vercel is not a drop-in host for this D1-based version.

## Troubleshooting

| Problem | What to do |
|---|---|
| Website setup incomplete | Set the owner secret (at least 32 random characters). |
| Missing database tables | Verify the deploy command is `npm run deploy:cloudflare` and check deployment logs. |
| Plugin not shown | Check the repository URL, enable it, save and refresh the plugin installer. |
| Connection not green | Keep MidiBard 2 enabled; use `/songbooksync status` and the owner website reconnect button. Do not replace a key for ordinary refreshes. |
| Filename not matched | Open Match or ignore and select the song once. |
| Free quota exceeded | Pause the beta, check Cloudflare usage; do not upgrade unless you choose to. |
| Something else | [Report a GitHub issue](https://github.com/vashti1975/Sirens-call-Song-Request-Book/issues). Do not include keys, account details or private data. |

## Developer-only local testing

Node.js 22.13+ and Git are required only for local source development, not for using the hosted songbook. Clone the repo, run `npm ci`, copy `.dev.vars.example` to `.dev.vars`, run `npm run db:local` and `npm run dev`. The loopback development identity is provided by the local preview. Run `npm run typecheck`, `npm run test:core` and `npm run build` before publishing an update.

A ChatGPT Sites deployment requires trusted Sites authentication, a new DB, private owner email and `SONGBOOK_AUTH_MODE=sites`. Do not use that mode on a publicly reachable independent Worker. GitHub Pages cannot run this app's server and database.
