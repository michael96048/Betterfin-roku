# Show-shuffle playlists

## Why series are not added through the native playlist Items API

Jellyfin playlists store playable items. `Playlist.GetPlaylistItems()` treats a `Series` as a folder and expands it to every episode before the playlist is saved. Adding a long-running show that way would dump hundreds or thousands of static episode rows, go stale when new episodes air, and make "which shows are in this playlist?" hard to manage.

Betterfin therefore keeps using a normal Jellyfin playlist as the library object the user sees, but stores **series IDs** as show membership instead of expanding episodes.

## Where membership is stored

For each playlist ID, Betterfin stores an ordered list of series IDs:

1. **Primary:** Jellyfin user display preferences  
   `GET/POST /DisplayPreferences/betterfinshowplaylists?userId=...&client=Betterfin`  
   `CustomPrefs[playlistId]` is a JSON array of series IDs. This syncs across Betterfin clients signed into the same Jellyfin user.
2. **Fallback:** the Roku user registry, used if display preferences cannot be read or written.

No episode list is written to the playlist when a show is added. Existing movie/episode playlist items continue to use the native Playlists API.

## Playback

**Shuffle Shows** loads episodes for each stored series (`GET /Shows/{seriesId}/Episodes`), drops missing/duplicate episodes, shuffles the combined list, and spreads consecutive episodes from the same series when another series is available. The resulting queue is handed to the existing `QueueManager`, so next/previous episode, the video player, and Back behave like other queued playback.

Show-Shuffle does not send periodic playback progress and does not leave a Jellyfin resume position. An unfinished episode keeps its shuffle resume point only on the Roku. A finished episode is marked played so the 30-day avoid rule can use that play. Marking played can advance Jellyfin Next Up for that series. Continue Watching hides the shuffled episode, and hides Next Up for that series, until the series is played normally.

## User workflow

1. Open a TV series. Press **Playlist**, or press Options (`*`) and choose **Add Show To Playlist**.
2. Create a new playlist or pick an existing one.
3. Open that playlist from the Playlists library. Shows appear in the list.
4. Choose **Shuffle Shows** to start random episode playback.
5. Focus a show and press Options (`*`) to remove it or open the series.

Library Options (`*`) on a series also offers **Add Show To Playlist**. Adding a series from the existing **Add To Playlist** action uses the same show-membership path so Jellyfin does not expand the series into episodes.
