# Get your Songbook running

## 1. Create your website on Cloudflare

Your Songbook needs a website so listeners can browse and request music. The installer sets it up on your own Cloudflare account. This is a one-time setup on one computer. Afterward, use the owner and listener pages in a modern browser on Windows, macOS or Linux. Listeners do not install anything.

1. Create a [free Cloudflare account](https://dash.cloudflare.com/sign-up).
2. [Download Website Setup](https://raw.githubusercontent.com/vashti1975/Sirens-call-Song-Request-Book/main/downloads/Songbook-Website-Setup.zip).
3. Extract **all** files from the ZIP, then run the installer for your computer:
   - **Windows:** Double-click `Install.cmd`.
   - **Mac (Intel or Apple silicon):** Double-click `Install.command` (opens in Terminal automatically).
   - **Linux (64-bit Intel/AMD or ARM):** Open a terminal in the extracted folder and run `bash Install.sh`.
4. Sign in to Cloudflare in the browser that opens. Confirm that you are using the **Workers Free** plan. If Cloudflare asks you to choose a free `workers.dev` subdomain, follow its prompt.
5. Wait for the installer to create your website and private database. It opens your website and copies your private owner key when clipboard access is available; otherwise open the key file shown by the installer. Select **Owner sign in** and paste the key.

The first run downloads setup tools and may take a few minutes. Your listener link and private owner key are saved on your computer. Keep the key private. If setup is interrupted, run the installer again; it reuses your database and key.

Free-plan limits apply. Do not select Workers Paid, R2, or a custom domain. [Cloudflare dashboard](https://dash.cloudflare.com/).

**Beta status:** the package, installer recovery logic and Cloudflare deployment dry run passed. Linux installer startup was tested with a simulated runtime. End-to-end Cloudflare login, deployment on a real account and native Windows, macOS and Linux installation testing still need confirmation. If setup fails, report the problem rather than buying a plan. If macOS blocks the installer, report the exact message; do not disable your security settings.

## 2. Install the Dalamud companion

1. Open FFXIV on your **lead bard** with standard MidiBard 2 enabled. [Dalamud / XIVLauncher setup](https://goatcorp.github.io/).
2. In game chat enter `/xlsettings`. Open **Experimental → Custom Plugin Repositories**.
3. Paste this URL in the repository field, add it, enable it, then save:

   ```
   https://raw.githubusercontent.com/vashti1975/Sirens-call-Song-Request-Book/main/community-pluginmaster.json
   ```

4. Enter `/xlplugins`, search for **Siren's call Song Request Book**, and install it. Install it only on the lead bard.

## 3. Connect your Songbook

Open the owner website created in step 1.

1. On your owner website, click the small MidiBard connection indicator → **Pair normal MidiBard** → **Generate key**. Click **Copy command**.
2. Paste the complete command into game chat and press Enter once. It includes your own HTTPS website and private key. Never share this command or the key.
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
| Setup stops | Run the installer again. It keeps your saved database and key. |
| Website won't open | Check [Cloudflare](https://dash.cloudflare.com/) and free-plan usage. |
| Owner key needed | Open the private owner key file shown by the installer. Never share it. |
| Plugin not shown | Check the Dalamud repository URL, enable it, save and refresh the plugin installer. |
| Connection not green | Keep MidiBard 2 enabled; use `/songbooksync status` and the owner website reconnect button. |
| Filename not matched | Open Match or ignore and select the song once. |
| Something else | [Report an issue](https://github.com/vashti1975/Sirens-call-Song-Request-Book/issues). Do not include keys or private data. |

[Developer maintenance instructions](docs/WEBSITE-INSTALLER.md)
