# Roku Channel Store checklist

Working title: **Betterfin**. The public Channel Store name and artwork must be finalized before submission.

This list tracks certification work for an independent third-party Jellyfin client. Check items off as they are completed. Do not submit while the working title or upstream Jellyfin artwork is still in the package.

## Identity and legal

- [x] GPL-2.0 `LICENSE` preserved from upstream `jellyfin/jellyfin-roku`
- [x] Upstream attribution in `NOTICE.md` and `README.md`
- [x] Unofficial third-party client disclaimer in `README.md` and in-app Settings → About
- [x] Privacy policy in `PRIVACY.md` (automatic error reports on by default during beta and can be turned off; sanitized reports go to the Betterfin API; otherwise the app talks only to the user-configured Jellyfin server)
- [ ] Final non-infringing store name chosen (replace working title **Betterfin** if needed)
- [x] Distinct channel posters and splash screens that do not reuse official Jellyfin Channel Store artwork
- [ ] Store screenshots captured from the rebranded Betterfin UI
- [ ] Store listing copy reviewed so it does not imply Jellyfin or Roku endorsement

## Package and signing

- [ ] Release `manifest` title, version, and artwork paths updated for the store build
- [x] Sideload/`*_dev.png` posters replaced with original Betterfin channel artwork
- [ ] Package built from a clean tree (`npm run package`) with no personal server URLs, IPs, credentials, or user data
- [ ] Channel signed with the Roku developer signing keys for the publishing account
- [ ] Static Analysis / packaging produces a store-ready `.pkg`

## Roku Static Analysis and SceneGraph quality

- [ ] Run Roku Static Analysis against the release package and clear required findings
- [ ] No forbidden or deprecated APIs in new code
- [ ] D-pad, Back, Play, and Options (`*`) navigation verified on series, playlist, and settings screens
- [ ] Focus restored after dialogs, playback, and Back
- [ ] Observers and tasks cleaned up when leaving screens
- [ ] Loading, empty, and error states handled without hanging the UI thread on large libraries

## Performance and launch

- [ ] Cold launch to interactive home stays within Roku Channel Store launch targets on a low-end supported device
- [ ] Home, library, series, and playlist screens remain responsive with large libraries
- [ ] Playback start, next/previous, and return-from-player verified
- [ ] Memory stays stable across repeated series → playlist → shuffle playback loops

## Deep linking

- [x] Manifest includes `supports_input_launch=1`
- [x] Existing deep-link handling accepts `contentId` and `mediaType` (movies, episodes, series, playlists, and related types)
- [ ] Store deep-link test cases documented for the final listing (`contentId` + `mediaType`, including playlist shuffle where applicable)
- [ ] Deep link into a show-shuffle playlist verified on device

## Store metadata

- [ ] Channel name, short description, and long description written for the final store name
- [ ] Category, keywords, and support contact filled in without personal server details
- [ ] Privacy policy URL published at `https://betterfin.pages.dev/privacy` and matching `PRIVACY.md`
- [ ] Terms URL published at `https://betterfin.pages.dev/terms` and matching `TERMS.md`
- [ ] Screenshots captured from the rebranded UI after artwork swap (channel icons and splash screens are already original Betterfin art)
- [ ] Age rating / content questionnaire completed
- [ ] Test account instructions, if Roku requests them, use a disposable Jellyfin server with no personal media or credentials in the repository

## Show-shuffle playlists (this feature)

- [ ] Add a series to a new or existing playlist from the series screen and library Options menu
- [ ] Confirm the Jellyfin playlist stores the series as a show entry rather than expanding every episode
- [ ] Shuffle Shows builds a randomized episode queue and supports next/previous
- [ ] Remove a show from the playlist and confirm empty-playlist handling
