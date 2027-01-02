# Changelog

## 1.0.19

- Home replaces the On Now row with a Live TV tile in My Media. The tile opens the TV Guide, and Back returns focus to that tile.

## 1.0.18

- Playlist Resume uses the same main-loop path as the Continue Watching playlist card, so item lookup does not run on the render thread.

## 1.0.17

- Playlist Resume starts the saved playlist item at the saved position, and starts from the first playable item when nothing is saved.

## 1.0.16

- Trailer opens a QR code and short link for a YouTube trailer, plays a local trailer when Jellyfin has one, and says No trailer available when neither exists.

## 1.0.15

- A show-shuffle playlist uses its locally saved series for the tile and faded background, even when the server playlist is empty.
- An empty playlist tile shows the fin icon fitted inside the tile.

## 1.0.14

- A library letter jump waits for the server index before moving the grid, and fallback paging continues until that letter is loaded.
- Playlist tiles keep the first successful poster list. An empty playlist shows the fin art and no faded poster background.
- The first playlist progress event after a resume keeps the saved start position.

## 1.0.13

- A library letter jump reads the server count with Limit=1, logs the request status, and pages to the letter if the count is unavailable.
- Playlist art logs the node type and fetch status, then falls back to items under that id. One poster stays a single tile image.
- The playlist background fills the screen again, and unfocused playlist tiles keep their labels.
- Resuming a playlist Continue Watching card starts at the saved position, and the progress bar stays visible.

## 1.0.12

- A library letter jump asks the server for the SortName index, then loads through that title and focuses it.
- Playlist tiles include series and season items, and one series stays a single poster on the tile and the faded background.
- Playlist Continue Watching saves the playback position and shows the card after a real watch position is stored.

## 1.0.11

- A library letter jump keeps loading until the target title is on screen, then focuses it.
- Playlist tiles use the same series and movie posters as the Android phone build.
- Returning Home refreshes Continue Watching, including a playlist that was just played.
- Back from a TV library returns to Home and does not close the channel.

## 1.0.10

- Playing a playlist no longer crashes. The episode jump check now runs only for a single episode.
- A library letter jump focuses the first title for that letter in SortName order, ignoring a leading The, A, or An.
- Playlist tiles fall back to series, primary, or backdrop art, then the Betterfin logo. One series shows as a single poster.
- A successful password sign-in logs one line and does not log the token.

## 1.0.9

- Selecting a saved profile with no valid token opens the password screen. Home opens only after the session has a validated auth token.
- An empty server response no longer stops sign-in while the reply is being read.
- The Who's watching Sign In button uses the same colors as the other sign-in buttons.

## 1.0.8

- Auto sign-in opens Home only after the server confirms the saved user and token. A rejected token no longer leaves library, item, and playback requests failing.
- Home reloads My Media if the first library load came back empty.
- Select on a search result opens that title.
- Who's watching has a Sign In button. Down from Stay signed in with this user moves to Sign In, and Select on a profile signs that user in.

## 1.0.7

- The sign-in checkbox says Stay signed in with this user, and the full label stays on one line.
- Choosing a letter in a library scrolls the full list to that letter. The list is no longer filtered.
- Search uses the same Search screen everywhere. Home searches the library, TV Shows searches series, Movies searches movies, and other libraries stay inside that library.
- Playlist tiles keep each poster whole, show one poster when a playlist has one series, and fall back to series or backdrop art before a blank name card.
- Focusing a playlist shows a faded grid of its series posters behind the library.
- A series deep link starts the resume episode, the next episode, or the first episode.

## 1.0.6

- Episode, poster, and row titles scroll only on the focused item, and only when the title is too long to fit. Other titles stay still and end with an ellipsis.
- Episode descriptions wrap as one paragraph with a single ellipsis at the end.
- Shuffle on a show or Show-Shuffle playlist asks Resume episode or Start a new episode when an episode is in progress.
- The library setup banner appears only for a first download, a cache rebuild, or a new library download. A normal launch keeps the saved title list.
- Sign-in can remember one account per server with Sign in automatically. Down from that checkbox moves to the sign-in button.
- Playlist tiles show a collage of the shows or movies in the playlist, and focusing a playlist shows those posters as a dimmed backdrop.

## 1.0.5

- After a successful purchase or restore, the unlock screen hides Buy and Restore, shows the confirmation, and returns to Settings or the launch screen.

## 1.0.4

- Store requests run off the render thread. A missing catalog item shows a clear message and does not start a purchase.
- Opening Unlock from Settings during the trial shows the days remaining, and Back returns to Settings.
- About shows the last store status, including catalog count and the last response code.

## 1.0.3

- Launch checks the Roku account for betterfin_lifetime and unlocks without showing the lock screen when the purchase is already owned.
- The lock screen labels Restore my purchase and explains that a purchase can be restored on another Roku signed in to the same account.

## 1.0.2

- A sideload build can show a fake unlock catalog so an expired trial reaches the lock screen. A missing real store product still leaves the app open.

## 1.0.1

- The unlock screen shows Buy and Restore purchases, and the price comes from the Roku catalog.

## 1.0.0

- Version 1.0.0 matches the Channel Store version. About and Settings show 1.0.0.
- The free trial is 14 days. A trial already in progress keeps its start time.
- The Lifetime Unlock is a one-time Roku Pay purchase. The unlock screen shows the price from the Roku catalog.
- A purchase is confirmed on the device with Roku Pay and can be restored after a reinstall.
- The trial start is kept on the device and on the Betterfin service. Reinstalling uses the earlier start and does not restart the 14 days.
- If the Betterfin service cannot be reached, the trial continues only while the saved start is still inside those 14 days. A purchase is still checked with Roku Pay.

## 0.9.24

- Build 68 is version 0.9.24. Choosing a user from Switch User opens that user's Home, and Back returns to the previous user.

## 0.9.23

- Build 67 is version 0.9.23. Who's watching builds one tile per saved user, then Add User, so the second user stays on screen.

## 0.9.22

- Build 66 is version 0.9.22. Who's watching draws every saved user tile, not only the first one.

## 0.9.21

- Build 65 is version 0.9.21. Who's watching and Switch User list every signed-in user saved on this device, including a user added after the first profile.

## 0.9.20

- Build 64 is version 0.9.20. A user added on this device is saved as soon as sign-in succeeds, and Switch User lists every saved user on the current server.

## 0.9.19

- Build 63 is version 0.9.19. Add User can open sign-in while signed out, including when the user id is missing.

## 0.9.18

- Build 62 is version 0.9.18. Search options open from a result, user pictures fall back to the chosen avatar or initials, and Back from Search returns to Home.

## 0.9.17

- Build 61 is version 0.9.17. Choosing or clearing a profile picture updates the Home badge without crashing.

## 0.9.16

- Build 60 is version 0.9.16. The picture picker no longer lists files on the render thread, and the Home badge focus ring sits on the badge.

## 0.9.15

- Build 59 is version 0.9.15. Change User and the picture picker accept OK, Add User opens manual sign-in, and a profile picture can be cleared.

## 0.9.14

- Build 58 is version 0.9.14. Watch Later replaces the My List labels, Change User is one screen with profile pictures, and search Back returns to Home.

## 0.9.13

- Build 57 is version 0.9.13. Remux seek follow-up only corrects an early landing, and Continue Watching keeps episodes whose resume position is longer than a 32-bit tick count.

## 0.9.12

- Build 56 is version 0.9.12. Movie details restore artwork after playback, and a remux seek that settles early is corrected once.

## 0.9.11

- Build 55 is version 0.9.11. MKV remux starts at or before the saved position, stereo AAC is copied, and details artwork refreshes when the item changes.

## 0.9.10

- Build 54 is version 0.9.10. DirectPlay MKV is remuxed so resume and seeking work, and the next queued episode keeps its own saved position.

## 0.9.9

- Build 53 is version 0.9.9. Episode Resume seeks to the saved position when a DirectPlay stream ignores PlayStart.

## 0.9.8

- Build 52 is version 0.9.8. Episode Resume starts at the saved position, Play from beginning starts at zero, and Show-Shuffle restores the previous watch state.

## 0.9.7

- Build 51 is version 0.9.7. Resume continues from the saved position, and the trial setting no longer mentions unlock codes.

## 0.9.6

- Build 50 is version 0.9.6. The Betterfin service address is betterfin.pages.dev, and About shows the privacy and terms pages with QR codes.

## 0.9.5

- Build 49 is version 0.9.5. Series pages open without waiting on the slow resume lookup.

## 0.9.4

- Build 48 is version 0.9.4. A redeemed unlock stays in place after a Roku Pay check, and a channel without the unlock product does not show the paywall.

## 0.9.3

- Build 47 is version 0.9.3. The in-app screensaver is removed, the free trial is followed by a one-time unlock, and sign-in stays on the device.

## 0.9.2

- Build 46 is version 0.9.2. The idle fin swims tip-trailing in the direction it moves, and the icon is 30 percent bigger.

## 0.9.1

- Build 45 is version 0.9.1. About and What's New show 0.9.1, the build number, and the build date and time.
- Build 45 shows the typed search query once, in the keyboard text field. Settings has a Screensaver choice for Off, 1, 2, 5, 10, 15, or 30 minutes.

## 0.9.0 (release candidate 1)

- Build 44 faces the idle app icon the way it moves by showing a mirrored copy of the same icon when it glides left.
- Build 43 simplifies Parents Guide and replaces the idle screen with the app icon bouncing on a dark background. Parents Guide shows only the rating and guide details that are present, keeps the phone QR code when the title has an IMDb id, and says No parents guide available for this title when there is no IMDb id.
- Build 42 makes a short search return quickly, starts the server search at the same time, and keeps a fresh title cache. The idle fin waits 5 minutes, resets on every key press, and faces the direction it swims.
- Build 41 shows search results from the title cache or the server, and the idle fin faces the direction it swims.
- Build 40 removes an invalid remote-control object that stopped the app after What's New. Missing search-cache files are skipped without a failed read.
- Build 39 fixes a crash when Home opens after sign-in. If the search cache cannot be read, search uses the server.
- Betterfin is now version 0.9.0. About and What's New show 0.9.0, the build number, and the build date and time.
- Parents Guide is a full in-app screen. It shows the server rating and five content categories, and it says Detailed guide not available when the server metadata has no details for that category.
- When a title has an IMDb id, Parents Guide shows a QR code labeled Scan for the full Parents Guide on your phone, with the short page address under it. The code is drawn on the Roku. Betterfin does not copy IMDb guide text.

## v0.1.0-beta.17

- The idle fin overlay follows the shared night-water routes, lights each circled title once, and changes layouts with a slow fade. It does not replace the Roku system screensaver.
- Build 37 softens the water, title glow, wake, and fin waterline, and turns the fin as one sprite.
- Fixed the Movies and TV title cache so the first sync can finish and save.
- Search treats one wrong, missing, or swapped letter as a match for longer titles.
- An unfinished Show-Shuffle stop restores the episode's previous played state and clears the resume position.
- About and What's New show the build number and Central build time.

## v0.1.0-beta.16

- Search waits for two characters and a short pause, shows on-device Movies and TV matches immediately, and ignores results from an older query.
- Betterfin keeps a compact on-device title cache per server and user, syncs it in the background, and can rebuild it from Settings.
- Show-Shuffle playback no longer leaves a server resume position, and Continue Watching hides titles started from shuffle until they are played normally.

## v0.1.0-beta.15

- Fixed Report a Problem so focus can leave the type buttons and reach the message field, diagnostics option, Send, and Cancel.
- Fixed Report a Problem so Send and Cancel appear and the remote can move through every control.
- Fixed the Report a Problem screen layout so the message field, diagnostics option, and buttons stay on screen without overlapping.
- Removed the stray white box beside the playlist header.
- Fixed the playback audio language badge so it shows the full language code, aligned with the bottom of the speaker icon.
- Automatically Send Error Reports is on by default during beta and can be turned off anytime.
- Fixed Home startup so boolean settings no longer crash the screen or freeze the remote.
- Home rows keep loading if one row fails.
- Removed unused third-party icon attribution.

## v0.1.0-beta.14

- Bottom-aligned the player audio language badge with the speaker icon.

## v0.1.0-beta.13

- Guarded Home snapshot restore so corrupt or missing registry data cannot crash launch.
- Profile photos fall back to two-letter user initials.
- Aligned the player audio language badge with the audio icon.

## v0.1.0-beta.12

- Continue Watching and Recommended For You stay visible if one Home request fails.
- Both rows restore immediately from on-device snapshots.
- Recommended For You falls back to unwatched titles from recent genres.

## v0.1.0-beta.11

- Faster Home startup with batched Continue Watching timestamps.
- Cached Recommended For You that refreshes in the background.
- Instant Mark as Watched and Mark as Unwatched on Home.

## v0.1.0-beta.10

- Continue Watching removal asks once and updates the Home row immediately.
- Options menus use Mark as Watched and Mark as Unwatched.
- Removed the 3-dot overflow hint from Home cards. The `*` Options key opens the card menu.

## v0.1.0-beta.9

- Unified Continue Watching row with Next Up, sorted by last watched.
- Optional auto-send of sanitized error reports.
- Low Bandwidth Mode caps streaming bitrate and requests smaller images.

## v0.1.0-beta.8

- Next Up uses series or movie cover art.
- Continue Watching removal asks for confirmation and does not mark items watched.
- Removed library shuffle from Home, TV Shows, and Movies.
- Player audio badge and 3-dot playback options menu.
