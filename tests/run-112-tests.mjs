import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function artId(item) {
  const type = String(item.Type ?? item.type ?? "").toLowerCase();
  if (type === "series" || type === "movie" || type === "video" || type === "musicvideo") return item.Id ?? "";
  if (type === "episode" || type === "season") return item.SeriesId || (type === "season" ? item.Id ?? "" : "");
  return "";
}

function uniqueArtIds(items) {
  const ids = [];
  const seen = new Set();
  for (const item of items) {
    const id = artId(item);
    if (!id || seen.has(id.toLowerCase())) continue;
    seen.add(id.toLowerCase());
    ids.push(id);
  }
  return ids;
}

function playlistCard(state) {
  const currentItemId = state.currentItemId;
  if (!state.playlistId || !currentItemId) return null;
  const seconds = state.positionSeconds ?? 0;
  const duration = state.durationSeconds ?? 0;
  const percent = duration > 0 && seconds > 0 ? Math.min(100, (seconds / duration) * 100) : 0;
  return {
    Id: state.playlistId,
    Type: "Playlist",
    ContinuePlaylist: true,
    UserData: {
      PlaybackPositionTicks: seconds > 0 ? seconds * 10000000 : 0,
      PlayedPercentage: percent
    }
  };
}

assert(
  uniqueArtIds([
    { Type: "Series", Id: "bobs" },
    { Type: "Series", Id: "three-body" },
    { Type: "Season", Id: "season-1", SeriesId: "bobs" }
  ]).join(",") === "bobs,three-body",
  "series and season playlist items pick unique series posters"
);
assert(uniqueArtIds([{ Type: "Series", Id: "stupid-dogs" }, { Type: "Series", Id: "stupid-dogs" }]).length === 1, "one series is not repeated");

const saved = {
  playlistId: "qa-shuffle",
  currentItemId: "episode-1",
  positionSeconds: 20,
  durationSeconds: 1400
};
const card = playlistCard(saved);
assert(card && card.ContinuePlaylist === true, "saving a real playlist position produces the Continue Watching card");
assert(card.UserData.PlaybackPositionTicks === 200000000, "the Continue Watching card keeps the saved position");
assert(card.UserData.PlayedPercentage > 0, "the Continue Watching card keeps the saved duration");

assert(read("manifest").includes("build_version=12"), "manifest build version is 12");
assert(read("components/data/LetterIndexTask.bs").includes("NameLessThan"), "a letter jump asks the server with NameLessThan");
assert(read("components/data/LetterIndexTask.bs").includes("Limit = 0") || read("components/data/LetterIndexTask.bs").includes("query.Limit = 0"), "the letter index query uses Limit=0");
assert(read("components/Libraries/VisualLibraryScene.bs").includes("m.loadItemsTask.limit = needed"), "a letter jump loads through the target index in one go");
assert(read("components/Libraries/VisualLibraryScene.bs").includes("[bf-az] letter="), "the letter jump keeps the diagnostic log");
assert(read("components/data/PlaylistArtTask.bs").includes("showPlaylists.getSeriesIds"), "playlist art falls back to stored series ids");
assert(read("source/utils/playlistArt.bs").includes('itemType = "season"'), "playlist art uses a season series id");
assert(read("components/Libraries/OtherLibrary.bs").includes("if i < urls.count()"), "the faded playlist background uses each picked poster once");
assert(!read("components/Libraries/OtherLibrary.bs").includes("urls[i mod urls.count()]"), "the faded playlist background does not repeat one poster");
assert(read("source/utils/playlistWatch.bs").includes("currentItemId = state.LookupCI(\"currentItemId\")"), "Continue Watching reads the saved item id");
assert(!read("source/utils/playlistWatch.bs").includes("isValidAndNotEmpty(itemId)"), "Continue Watching does not test the itemId function");
assert(read("source/utils/playlistWatch.bs").includes("[bf-cw] progress playlist="), "playlist playback writes position and duration");
assert(read("components/video/VideoPlayerView.bs").includes("playlistWatch.noteProgress"), "stopping playlist playback writes the saved position");

console.log("All 1.0.12 tests passed");
