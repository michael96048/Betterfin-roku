# Privacy Policy

Betterfin is a Roku client that you point at a Jellyfin server you choose.

## What Betterfin does not do

- Betterfin does not include telemetry, analytics, advertising, or third-party tracking.
- Betterfin does not send your library, playback history, credentials, or Jellyfin server URL to the Betterfin developers unless you choose to submit feedback.
- Betterfin does not operate a cloud account, proxy, or hosted Jellyfin server.

## What Betterfin does communicate

Betterfin communicates with:

1. The Jellyfin server URL that you enter or select on your Roku.
2. Standard Roku platform services required to run a channel (for example, the device itself). Betterfin does not add extra tracking on top of those platform services.
3. The Betterfin service, only when the app checks a free-trial or unlock-code status, or when you submit optional feedback.

Login credentials and session tokens are stored on the Roku using the device registry so the app can reconnect to **your** server. That data is sent only to the Jellyfin server you configured.

Show-shuffle playlist membership (which TV series belong to a playlist) is stored on your Jellyfin server as user display preferences for the Betterfin client, with a local copy on the Roku as a fallback. That data stays between your Roku and your Jellyfin server.

Show-Shuffle recently-played episode timestamps are stored locally on the Roku, and may also be saved as Betterfin display preferences on your Jellyfin server. Show-Shuffle playback does not update Jellyfin watched status, resume position, Continue Watching, or Next Up.

Who's watching profiles are stored only on this Roku. Betterfin does not upload that profile list.

## Optional feedback

If you use **Report a Problem / Suggest a Feature**, Betterfin sends only the message you type, the report type, and the platform name. You may opt in to attach safe non-personal diagnostics: app version, Roku OS version, device model, and an error code. No personal information, server details, or watch history will ever be transmitted.

## Trial and unlock codes

Betterfin can check a 7-day free trial and redeem a single-use unlock code. Those requests send a one-way anonymous device hash, the platform name, and the app version or unlock code. The hash is derived from a Roku channel client identifier and is not a raw device ID. Betterfin does not send a Jellyfin server URL or username with those requests.

## Your Jellyfin server

Your Jellyfin server administrator controls how that server stores accounts, library metadata, and playback activity. Review the privacy practices of the server you connect to.

## Contact

Privacy questions about Betterfin should be filed against this repository. Do not include server URLs, passwords, or other personal data in public issues.
