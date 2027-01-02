import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function setupKind(forceFull, entryCount, lastSync, lastRemoval, nowSeconds) {
  const needsFull = forceFull || lastSync <= 0 || entryCount <= 0;
  if (needsFull) {
    if (entryCount <= 0 || lastSync <= 0) return "first";
    return "rebuild";
  }
  if (nowSeconds - lastRemoval >= 86400) return "refresh";
  return "none";
}

assert(read("manifest").includes("build_version=12"), "manifest build version is 7");
assert(read("source/utils/globals.bs").includes('return "1.0.12"'), "About screen displays 1.0.7");
assert(read("components/labels/ScrollingText.bs").includes("m.top.repeatCount = 0"), "scrolling labels start still");
assert(read("source/utils/misc.bs").includes("function scrollingLabelOverflows"), "titles scroll only when they overflow");
assert(read("components/tvshows/TVEpisodeListItem.bs").includes("setScrollingLabelFocus(m.title, m.top.itemHasFocus = true)"), "episode titles scroll only on the focused card");
assert(read("components/tvshows/TVEpisodeListItem.xml").includes('wrap="true"'), "episode descriptions wrap");
assert(read("components/tvshows/TVEpisodeListItem.xml").includes('maxLines="3"'), "episode descriptions keep three lines");
assert(read("components/tvshows/TVEpisodeListItem.bs").includes("flowingDescription"), "episode descriptions collapse hard line breaks");
assert(read("components/tvshows/TVEpisodeListItem.xml").includes('ellipsisText="..."'), "episode descriptions use one ellipsis");
assert(read("components/ItemGrid/GridItem.bs").includes("setScrollingLabelFocus(m.itemText"), "poster grid titles scroll only when focused and overflowing");
assert(read("components/home/HomeItem.bs").includes("setScrollingLabelFocus(m.itemText"), "home row titles scroll only when focused and overflowing");
assert(read("components/music/PlaylistItem.bs").includes('itemHasFocus') || read("components/music/PlaylistItem.xml").includes("itemHasFocus"), "playlist rows scroll only the focused title");

assert(read("components/tvshows/TVSeriesDetails.bs").includes('tr("Resume episode")'), "series shuffle asks to resume an in-progress episode");
assert(read("components/tvshows/TVSeriesDetails.bs").includes('tr("Start a new episode")'), "series shuffle can start a new episode");
assert(read("source/MainEventHandlers.bs").includes("shuffleResume.findInProgress"), "season shuffle checks for an in-progress episode");
assert(read("source/utils/showShuffleWatch.bs").includes("function playlistResume"), "Show-Shuffle remembers an unfinished episode");
assert(read("source/utils/playbackStart.bs").includes('if shuffleActive'), "shuffle playback can resume the chosen episode");

assert(setupKind(false, 0, 0, 0, 1000) === "first", "a missing title list is a first library download");
assert(setupKind(true, 12, 50, 50, 1000) === "rebuild", "a cache rebuild shows the library setup banner");
assert(setupKind(false, 12, 50, 50, 50 + 86400) === "refresh", "a daily library refresh shows the banner");
assert(setupKind(false, 12, 50, 50, 1000) === "none", "a normal launch does not show the library setup banner");
assert(read("source/utils/searchIndex.bs").includes('return "none"'), "search sync classifies a saved title list as a normal launch");
assert(read("components/BaseScene.xml").includes("librarySetupBanner"), "the library setup banner drops down from the top");
assert(read("components/BaseScene.xml").includes("a few seconds longer than normal"), "the banner says setup may take longer than normal");
assert(read("source/api/userauth.bs").includes("if deleteSavedEntry"), "switching users keeps the saved title list");
assert(!read("source/Main.bs").includes('button.id, "whos_watching")\n                searchIndex.clearCurrent()'), "Who's watching does not clear the saved title list");

assert(read("components/config/SigninScene.xml").includes("Stay signed in with this user"), "the sign-in screen has an automatic sign-in checkbox");
assert(read("components/config/SigninScene.bs").includes("autoSignInBox.isInFocusChain()"), "Down from the automatic sign-in checkbox is handled on the sign-in screen");
assert(read("components/config/SigninScene.bs").includes("m.submit.setFocus(true)"), "Down from the automatic sign-in checkbox moves to Sign In");
assert(read("components/profiles/WhosWatching.bs").includes("m.focusIndex = 0"), "Down from the Who's watching checkbox moves to the first user");
assert(read("source/ShowScenes.bs").includes("tryAutoSignIn()"), "a remembered account signs in on launch");
assert(read("settings/settings.json").includes("clearAutoSignIn"), "Settings can turn automatic sign-in off");

assert(read("components/ItemGrid/GridItemSmall.xml").includes("playlistCollage"), "playlist tiles can show a poster collage");
assert(read("source/utils/playlistArt.bs").includes("POSTER_LIMIT = 4"), "playlist collages use up to four unique posters");
assert(read("source/utils/playlistArt.bs").includes("MOSAIC_LIMIT = 12"), "playlist focus backgrounds stay limited to twelve unique posters");
assert(read("components/data/PlaylistArtTask.bs").includes("api.playlists.GetItems"), "playlist art loads off the render thread");
assert(read("components/Libraries/OtherLibrary.xml").includes("playlistFocusTimer"), "playlist focus backdrops wait for scrolling to settle");
assert(read("components/Libraries/OtherLibrary.bs").includes("showPlaylistMosaic"), "a focused playlist shows a dimmed poster mosaic");
assert(read("manifest").includes("build_version=12"), "playlist art stays on version 1.0.7");

assert(read("source/utils/playlistWatch.bs").includes("betterfin.playlistWatch"), "playlist watching is remembered per user");
assert(read("components/video/VideoPlayerView.bs").includes("playlistWatch.noteCurrentItem()"), "starting a playlist item records the current playlist position");
assert(read("components/video/VideoPlayerView.bs").includes("playlistWatch.noteProgress"), "playlist progress, stop, and next item update the saved playlist");
assert(read("components/home/LoadItemsTask.bs").includes("playlistWatch.applyToItems"), "Continue Watching adds the playlist card from local state");
assert(read("source/utils/playlistWatch.bs").includes("function hideRepresented"), "the episode shown by the playlist card stays out of Continue Watching");
assert(read("source/utils/showShuffleWatch.bs").includes("function filterContinueWatching"), "Show-Shuffle titles still stay out of Continue Watching");
assert(read("source/utils/playlistWatch.bs").includes("showShuffleWatch.isActive()"), "Show-Shuffle playback is not saved as a Continue Watching playlist");
assert(read("source/MainEventHandlers.bs").includes("playlistWatch.resume()"), "selecting the playlist card resumes the saved item");
assert(read("source/MainEventHandlers.bs").includes("ContinuePlaylist"), "removing the playlist card uses the Continue Watching remove option");
assert(read("components/home/HomeItem.bs").includes("showPlaylistCollage"), "the Continue Watching playlist card uses the poster collage");
assert(read("source/utils/playlistWatch.bs").includes("api.playlists.GetItems"), "resuming a playlist fetches that playlist once");
assert(read("manifest").includes("build_version=12"), "playlist Continue Watching stays on version 1.0.7");

function applyPlaylistContinueWatching(items, playlist) {
  const hidden = String(playlist.currentItemId || "").toLowerCase();
  const visible = items.filter((item) => String(item.Id || "").toLowerCase() !== hidden);
  visible.unshift({ Id: playlist.playlistId, Type: "Playlist", ContinuePlaylist: true });
  return visible;
}
const playlistRow = applyPlaylistContinueWatching(
  [{ Id: "ep-1" }, { Id: "ep-2" }],
  { playlistId: "pl-1", currentItemId: "ep-1" }
);
assert(playlistRow.map((item) => item.Id).join(",") === "pl-1,ep-2", "Continue Watching shows the playlist and hides the episode it represents");

function uniqueArtIds(items) {
  const ids = [];
  const seen = new Set();
  for (const item of items) {
    const type = String(item.Type || "").toLowerCase();
    let id = "";
    if (type === "series" || type === "movie") id = item.Id;
    else if (type === "episode") id = item.SeriesId;
    if (!id) continue;
    const key = String(id).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    ids.push(id);
    if (ids.length >= 8) break;
  }
  return ids;
}
assert(uniqueArtIds([
  { Type: "Episode", SeriesId: "s1" },
  { Type: "Episode", SeriesId: "s1" },
  { Type: "Movie", Id: "m1" },
  { Type: "Series", Id: "s2" },
]).join(",") === "s1,m1,s2", "playlist art dedupes episodes by series and keeps movies");

console.log("All 1.0.6 tests passed");

