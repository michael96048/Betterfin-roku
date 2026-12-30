# Privacy Policy

Betterfin is a Roku client that you point at a Jellyfin server you choose.

## What Betterfin does not do

- Betterfin does not include advertising or third-party tracking.
- Betterfin does not send your library, watch history, credentials, or Jellyfin server URL to the Betterfin developers.
- Betterfin does not operate a cloud account, proxy, or hosted Jellyfin server.

## What Betterfin does communicate

Betterfin communicates with:

1. The Jellyfin server URL that you enter or select on your Roku. Aside from the Betterfin API described below, Betterfin talks only to your own Jellyfin server.
2. Standard Roku platform services required to run a channel (for example, the device itself). Betterfin does not add extra tracking on top of those platform services.
3. The Betterfin API, a Cloudflare Worker, when the app checks a free-trial or unlock-code status, when you submit **Report a Problem / Suggest a Feature**, or when automatic error reports are enabled.

Login credentials and session tokens are stored on the Roku using the device registry so the app can reconnect to **your** server. That data is sent only to the Jellyfin server you configured.

Show-shuffle playlist membership (which TV series belong to a playlist) is stored on your Jellyfin server as user display preferences for the Betterfin client, with a local copy on the Roku as a fallback. That data stays between your Roku and your Jellyfin server.

Show-Shuffle recently-played episode timestamps are stored locally on the Roku, and may also be saved as Betterfin display preferences on your Jellyfin server. Show-Shuffle playback does not leave a Jellyfin resume position. An unfinished shuffle stop restores the episode's previous played state, play count, and last played date. A finished shuffle episode is marked played on your Jellyfin server so the 30-day avoid rule can see it. Continue Watching hides items started from shuffle until those titles are played normally.

Betterfin keeps an on-device title cache of Movies and TV Series names, years, and image tags so search can show local matches quickly. That cache stays in Roku cache storage for the signed-in server and user. It is not sent to the Betterfin developers. You can rebuild it in Betterfin Settings, and Betterfin clears it when you sign out.

Who's watching profiles are stored only on this Roku. Betterfin does not upload that profile list.

## Automatic error reports

During beta, **Automatically Send Error Reports** is on by default. You can turn it off anytime in Betterfin Settings.

When it is on, Betterfin sends sanitized crash and error reports to the Betterfin API. Those reports do not include server addresses, usernames, passwords or tokens, IP addresses, or watch history.

## Report a Problem / Suggest a Feature

If you use **Report a Problem / Suggest a Feature**, Betterfin sends the message you type, the report type, and the platform name to the same Betterfin API. You may opt in to attach safe non-personal diagnostics: app version, Roku OS version, device model, and an error code. These reports do not include server addresses, usernames, passwords or tokens, IP addresses, or watch history.

## Trial and unlock codes

Betterfin can check a 7-day free trial and redeem a single-use unlock code. Those requests send a one-way anonymous device hash, the platform name, and the app version or unlock code. The hash is derived from a Roku channel client identifier and is not a raw device ID. Betterfin does not send a Jellyfin server URL or username with those requests.

## Your Jellyfin server

Your Jellyfin server administrator controls how that server stores accounts, library metadata, and playback activity. Review the privacy practices of the server you connect to.

## Contact

Privacy questions about Betterfin should be filed against this repository, or sent with **Report a Problem / Suggest a Feature** in the app. Do not include server URLs, passwords, or other personal data in public issues.
