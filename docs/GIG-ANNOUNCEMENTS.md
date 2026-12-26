# Optional Discord gig-start announcements

This feature is disabled by default. It does not require Tramatic's private
Gig Desk, does not start MidiBard playback, and does not require a paid plan.

1. Create your own Discord bot in the Discord Developer Portal, add it to your
   server, and grant View Channel and Send Messages in the chosen channel.
   If you want to publish announcements to followers, use a Discord announcement
   channel and grant the bot the necessary permissions to publish its own posts.
2. Set the **server-side secret** `GIG_DISCORD_BOT_TOKEN` to your bot token
   (for a self-hosted Worker, use the deployment's secret configuration).
   Set `GIG_DISCORD_CHANNEL_ID` to the ID of the chosen channel. Never paste
   a token into the browser, the repository, a public configuration file, or a
   screenshot. Redeploy your own Songbook if your host requires that for new
   secrets.
3. Sign in to the owner Songbook. Open Maintenance → Gig announcements.
   Turn on automatic announcements, then add your band name, gig, location,
   and the start and end in your local time zone. The form displays that zone.
   Select Publish to followers only for an announcement channel.
4. Leave the signed-in owner Songbook open during the performance. Its
   background check runs approximately once a minute, with a fifteen-minute
   start window. A sleeping computer, closed or suspended browser, expired
   owner session, or network outage can prevent delivery; late messages outside
   the window are not posted. It does not depend on the first song.
5. The schedule shows the delivery state. `sent` means Discord confirmed the
   message, `uncertain` means delivery could not be verified, and
   `unconfirmed` for followers means publication was not verified. Inspect
   Discord before manually posting an uncertain message. Duplicate checks are
   protected across browser tabs. Discord rate limiting delays the check.

The announcement includes the band, gig, location, scheduled date/time, and
that Songbook's request page. No automatic user or role mentions are sent.
Only the owner can view or edit schedules. Use one independent bot/channel
configuration per deployment.
