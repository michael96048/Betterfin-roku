<p align="center"><img src="images/channel-poster_fhd.png" style="border: 1px solid #eee; border-radius: 4px" /></p>

<h1 align="center">Betterfin</h1>
<p align="center">An independent Roku client for <strong>Jellyfin</strong> servers.</p>
<p align="center">Connect to your own Jellyfin server, browse your library, and play movies, shows, and music on Roku.</p>
<p align="center">Current version: <strong>v0.1.0-beta.7</strong></p>

## Unofficial client disclaimer

Betterfin is an independent, unofficial third-party client for Jellyfin servers. It is **not** affiliated with, endorsed by, or sponsored by the Jellyfin project.

Jellyfin is a trademark of its respective owners. Betterfin uses the Jellyfin name only to describe server compatibility. Each user connects to a Jellyfin server they configure at runtime. This repository does not ship a server URL, credentials, or personal library data.

The Channel Store name is still a working title. Channel icons, splash screens, and in-app logos now use original Betterfin artwork.

## Attribution

Betterfin is a GPL-2.0 fork of [jellyfin/jellyfin-roku](https://github.com/jellyfin/jellyfin-roku). The upstream client and its contributors retain copyright in the original work. See [NOTICE.md](NOTICE.md) and [LICENSE](LICENSE).

## Features in this fork

- Existing Jellyfin Roku library browsing and playback, now identifying to servers as **Betterfin**
- **Show-shuffle playlists**: add TV series to a playlist without expanding every episode, then shuffle-play random episodes from those shows

See [docs/SHOW_SHUFFLE_PLAYLISTS.md](docs/SHOW_SHUFFLE_PLAYLISTS.md) for the playlist design.

## Privacy

Betterfin has no telemetry and no third-party tracking. See [PRIVACY.md](PRIVACY.md).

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

## Screenshots

The images below are from the upstream Jellyfin Roku client and will be replaced with Betterfin screenshots before store submission.

<p align="center">
<a href="screenshots/home.jpg" title="Home Screen"><img src="screenshots/home.jpg" style="border: 1px solid #eee;" width="300" alt="Home Screen" /></a>
<a href="screenshots/movieDetails.jpg" title="Movie Details"><img src="screenshots/movieDetails.jpg" style="border: 1px solid #eee;" width="300" alt="Movie Details" /></a>
<a href="screenshots/musicPlayback.jpg" title="Music Playback"><img src="screenshots/musicPlayback.jpg" style="border: 1px solid #eee;" width="300" alt="Music Playback" /></a>
<a href="screenshots/tvLibrary.jpg" title="TV Show Library"><img src="screenshots/tvLibrary.jpg" style="border: 1px solid #eee;" width="300" alt="TV Show Library" /></a>
</p>
