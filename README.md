<p align="center"><img src="images/channel-poster_fhd_dev.png" style="border: 1px solid #eee; border-radius: 4px" /></p>

<h1 align="center">Betterfin for Roku</h1>
<p align="center">A polished, independent Roku streaming app for self-hosted media servers compatible with Jellyfin.</p>
<p align="center">Current version: <strong>1.0.1</strong></p>

Betterfin for Roku is a living-room client for libraries you already host. Connect the app to your own media server, browse movies and TV, and play them on Roku with Betterfin’s watch-state, playlist, and home-screen tools.

## Features

- **Show-Shuffle playlists:** add TV series without expanding every episode, then shuffle-play with equal odds per show. Playback skips Season 0, applies a 30-day recently-played cooldown, and does not leave a server resume position. Finished shuffle episodes are marked played. Continue Watching hides titles started from shuffle until they are played normally. Show membership syncs across Betterfin clients, including Fire TV and Android.
- **Smart Continue Watching and Next Up:** Next Up shows series or movie cover art. Remove items from Home Options or details after a confirmation that does not mark them watched. Jumping forward or backward by two or more episodes prompts you to move the watch point and can mark prior episodes played.
- **One-click Series Rewatch Reset:** mark a series unwatched and clear resume progress from series Options.
- **Who's watching?:** a per-device profile switcher with optional 4-digit PINs, plus customizable Home rows for each signed-in user.
- **Recommended For You:** a per-user Home row built from stock server recommendation and similar-item endpoints. No custom server plugin is required.
- **Fast Movies and TV Shows search:** typo- and punctuation-tolerant matching, with Roku voice remote input. Search waits for two characters and a short pause, shows on-device title matches immediately, then merges server results.
- **Separate Anime and Animation genre filters:** Anime is its own filter. Animation excludes Anime titles unless Anime is also selected.
- **Skip Intro and Skip Credits:** playback uses the server Media Segments API to offer Skip Intro, Skip Recap, and Skip Credits.
- **Session-only Auto Quality:** steps the current playback session down the bandwidth ladder when the connection stalls, shows an on-screen notice, and can be toggled without changing the saved bitrate.
- **Movie and TV details:** Play Trailer, Parents Guide, Rotten Tomatoes critic scores, and CAM/low-quality warnings with **Remind When Upgraded to Full Quality**. Parents Guide is an in-app screen built from the rating and any content details present on your server. If the title has no IMDb id, the screen says No parents guide available for this title. When the title has an IMDb id, a QR code opens the IMDb Parents Guide on a phone. The code is generated on the Roku.
- **In-app Feedback and Crash Reports:** send a problem report or feature idea with **Report a Problem / Suggest a Feature**. **Automatically Send Error Reports** is on by default and can be turned off in Settings. Reports are sanitized and do not include server addresses, usernames, passwords or tokens, IP addresses, or watch history.
- **14-day free trial:** A trial already in progress keeps its start time and lasts 14 days. After the trial, the Channel Store build is unlocked with a one-time $2.99 purchase through Roku Pay. The app shows the price from the Roku catalog. An unlock already granted on a device stays in place.

Show-Shuffle playlist design is documented in [docs/SHOW_SHUFFLE_PLAYLISTS.md](docs/SHOW_SHUFFLE_PLAYLISTS.md).

## Privacy and Terms

Betterfin has no advertising and no third-party tracking. Automatic error reports are on by default and can be turned off in Betterfin Settings under **Automatically Send Error Reports**. Those reports, and optional reports from **Report a Problem / Suggest a Feature**, are sanitized: no server addresses, usernames, passwords or tokens, IP addresses, or watch history. They are sent to the Betterfin service at `https://betterfin.pages.dev`. Betterfin also talks to the media server you configure and to Roku platform services, including Roku Pay. An on-device Movies and TV title cache stays on the Roku for faster search and is cleared on sign-out. The privacy policy is [https://betterfin.pages.dev/privacy](https://betterfin.pages.dev/privacy) and is also in [PRIVACY.md](PRIVACY.md). The terms are [https://betterfin.pages.dev/terms](https://betterfin.pages.dev/terms) and are also in [TERMS.md](TERMS.md). Source code is at [https://github.com/michael96048/Betterfin-roku](https://github.com/michael96048/Betterfin-roku).

## Development

Developer setup, sideloading, and contribution notes are in the [DEVGUIDE](docs/DEVGUIDE.md).

```bash
npm ci
npm run build
npm run lint
npm test
npm run package
```

Roku Channel Store readiness is tracked in [ROKU_STORE_CHECKLIST.md](ROKU_STORE_CHECKLIST.md).

## Attribution and disclaimer

Betterfin is a GPL-2.0 fork of [jellyfin/jellyfin-roku](https://github.com/jellyfin/jellyfin-roku). Upstream copyright remains with that project and its contributors. See [NOTICE.md](NOTICE.md) and [LICENSE](LICENSE).

Betterfin is an independent, unofficial third-party app. It is not affiliated with, endorsed by, or sponsored by the Jellyfin project. Jellyfin is used only to describe server compatibility. Each user connects to a media server they configure at runtime. This repository does not ship a server URL, credentials, or personal library data.
