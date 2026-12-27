# Get your Songbook running

## 1. Choose your website setup

**Invited browser-hosted pilot testers:** Open the website link supplied by the pilot administrator and sign in using your private owner key. Skip the website installer and Cloudflare account creation below; go directly to section 2. No Mac desktop installer or separate hosting account is needed.

### Self-hosted beta (optional)


Your Songbook needs a website so listeners can browse and request music. The installer sets it up on your own Cloudflare account. This is a one-time setup on one computer. Afterward, use the owner and listener pages in a modern browser on Windows, macOS or Linux. Listeners do not install anything.

1. Create a [free Cloudflare account](https://dash.cloudflare.com/sign-up).
2. [Download Website Setup](https://raw.githubusercontent.com/vashti1975/Sirens-call-Song-Request-Book/main/downloads/Songbook-Website-Setup.zip).
3. Extract **all** files from the ZIP, then run the installer for your computer:
   - **Windows:** Double-click `Install.cmd`.
   - **Mac (Intel or Apple silicon):** [Follow the Mac setup steps below](#mac-setup-without-installcommand), then continue with Cloudflare sign-in.
   - **Linux (64-bit Intel/AMD or ARM):** Open a terminal in the extracted folder and run `bash Install.sh`.
4. Sign in to Cloudflare in the browser that opens. Confirm that you are using the **Workers Free** plan. If Cloudflare asks you to choose a free `workers.dev` subdomain, follow its prompt.
5. Wait for the installer to create your website and private database. It opens your website and copies your private owner key when clipboard access is available; otherwise open the key file shown by the installer. Select **Owner sign in** and paste the key.

The first run downloads setup tools and may take a few minutes. Your listener link and private owner key are saved on your computer. Keep the key private. If setup is interrupted, run the installer again; it reuses your database and key.

Free-plan limits apply. Do not select Workers Paid, R2, or a custom domain. [Cloudflare dashboard](https://dash.cloudflare.com/).

**Beta status:** the package, installer recovery logic and Cloudflare deployment dry run passed. Linux installer startup was tested with a simulated runtime. End-to-end Cloudflare login, deployment on a real account and native Windows, macOS and Linux installation testing still need confirmation. If setup fails, report the problem rather than buying a plan. If macOS blocks the installer, use the Mac setup steps below; do not disable your security settings.

### Mac setup without Install.command

macOS may block the downloaded `Install.command` because it is not Apple-notarized. Do not disable Gatekeeper or remove quarantine attributes.

1. Download the [official Website Setup ZIP](https://raw.githubusercontent.com/vashti1975/Sirens-call-Song-Request-Book/main/downloads/Songbook-Website-Setup.zip) and open its [published SHA-256 checksum](https://github.com/vashti1975/Sirens-call-Song-Request-Book/blob/main/downloads/Songbook-Website-Setup.sha256). Verify the ZIP before extracting: open Terminal, type `shasum -a 256 ` (including the space), drag the ZIP from Finder into Terminal, and press Return. Compare the first 64 characters with the published checksum. If they do not match, stop and download again.
2. Extract the entire verified ZIP. Install [Node.js 24 LTS from the official Node.js site](https://nodejs.org/en/download) using its macOS installer (.pkg). If Node.js 24 with npm is already installed, skip this step. Do not use third-party installers.
3. Open Terminal, type `node ` (including the space), then drag the extracted `setup.mjs` file into Terminal and press Return. This launches the same Cloudflare setup using the official Node runtime, without opening the unsigned `Install.command` file.
4. Continue with the Cloudflare browser sign-in and Free plan steps above.

This is a one-time installation on the owner's computer. The script is open source and uses the same setup and recovery logic as the original installer. This alternative has been checked against the source, but still needs real Mac testing. If security checks reject any subsequent download, stop and send the exact message.

## 2. Install the Dalamud companion

1. Open FFXIV on your **lead bard** with standard MidiBard 2 enabled. [Dalamud / XIVLauncher setup](https://goatcorp.github.io/).
2. In game chat enter `/xlsettings`. Open **Experimental → Custom Plugin Repositories**.
3. Paste this URL in the repository field, add it, enable it, then save:

   ```
   https://raw.githubusercontent.com/vashti1975/Sirens-call-Song-Request-Book/main/community-pluginmaster.json
   ```

4. Enter `/xlplugins`, search for **Siren's call Song Request Book**, and install it. After the lead-selection update, it can be enabled on each client; only the explicitly paired lead bard will send updates. The previous 1.3.8 feed still requires a lead-only collection until the new version is released.

## 3. Connect your Songbook

Open the owner website created in step 1.

1. On your owner website, click the small MidiBard connection indicator → **Pair normal MidiBard** → **Generate key**. Click **Copy command**.
2. Paste the complete command into game chat on your intended lead bard and press Enter once. The new community companion stores the character and home world locally; other characters stay on standby even after login or restart. After upgrading from an older companion, paste the owner pairing command once to select the lead. To switch lead or after a character rename or home-world transfer, generate a replacement key and pair on the new lead. It includes your own HTTPS website and private key. Never share this command or the key.
3. Type `/songbooksync status` in game. Start one test song manually in MidiBard 2.
4. Check the website connection indicator, **Now playing**, and duration. If the filename is ambiguous, use **Match or ignore** once. Confident matches are saved automatically; you do not need to match every song manually.

The companion is read-only for MidiBard playback. Requests never start songs. This beta is for **standard MidiBard 2**, not Alpha API, LightAmp or other players.

## 4. Make it your own

- Open the owner dashboard → **Songs**. Add your song titles, artists and optional song sets; start with one known test song.
- Configure title, logo and colors in appearance settings.
- In **Maintenance → Listener rewards**, choose **Turn on** if you want optional listener profiles, favorites, music notes and stickers. Leave it off for requests only. Existing collections remain saved when switched off. On the independent Cloudflare deployment, optional listener profiles belong to the current browser; clearing the cookies or moving devices loses access. Cross-device recovery is not available in this beta.
- Use the requests control to open or close requests before a show. Listeners can use `/requests` without a profile.

## 5. Test before a show

- Open your website with `/requests` appended in a private browser tab.
- Request your test song and confirm it appears in the owner queue.
- Play it manually and verify the website marks the request played and advances the queue. If announcements are unwanted, type `/songbooksync announcements off`.
- Close requests and check that a new request is blocked.
- Turn rewards off/on in Maintenance as desired; requests work either way.
- Share the listener link only after testing.

## Troubleshooting

| Problem | What to do |
|---|---|
| Mac refuses to open Install.command | Follow the [Mac setup steps](#mac-setup-without-installcommand). Do not turn off Gatekeeper. |
| Setup stops | Run the installer again. It keeps your saved database and key. |
| Website won't open | Check [Cloudflare](https://dash.cloudflare.com/) and free-plan usage. |
| Owner key needed | Open the private owner key file shown by the installer. Never share it. |
| Plugin not shown / unknown repository | Check the exact community-only URL in section 2. Remove the stale or duplicate Songbook repository entry, add the correct one, enable it, save and refresh. |
| Plugin visible but installation fails | Fully restart FFXIV once and retry. If it fails again, send the relevant Dalamud error from `/xllog`, OS and plugin version. Do not share keys, bypass Mac security or add the private Tramatic feed. |
| Companion key rejected after an owner recovery | For the next generation-bound hosted pilot revision, generate a new pairing command after signing in with the replacement owner key. A normal refresh does not require this. Existing pilot testers should continue using their current credentials until notified of an approved upgrade. |
| Connection not green | Keep MidiBard 2 enabled; use `/songbooksync status` and the owner website reconnect button. |
| Filename not matched | Open Match or ignore and select the song once. |
| Something else | [Report an issue](https://github.com/vashti1975/Sirens-call-Song-Request-Book/issues). Do not include keys or private data. |

[Developer maintenance instructions](docs/WEBSITE-INSTALLER.md)
