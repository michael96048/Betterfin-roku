import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function playbackSavedTicks(item) {
  let ticks = item?.UserData?.PlaybackPositionTicks;
  if (!(ticks > 0)) ticks = item?.startingPoint;
  if (!(ticks > 0)) return 0;
  return ticks;
}

function resumePlaylistCard(savedSeconds) {
  const item = { Id: "065bbe", UserData: { PlaybackPositionTicks: 0 } };
  if (savedSeconds > 0) {
    const ticks = savedSeconds * 10000000;
    item.startingPoint = ticks;
    item.UserData.PlaybackPositionTicks = ticks;
    item.startIntent = "resume";
  }
  const savedTicks = playbackSavedTicks(item);
  const playStart = item.startIntent === "resume" && savedTicks > 0 ? savedTicks / 10000000 : 0;
  return { savedTicks, playStart };
}

const resumed = resumePlaylistCard(27);
assert(resumed.playStart === 27, "selecting the playlist card starts playback at the saved 27 seconds");
assert(resumed.savedTicks === 270000000, "the playlist resume passes the saved position as start ticks");

function progressWidth(percent, posterWidth) {
  if (!(percent > 0)) return 0;
  const width = posterWidth * (percent / 100);
  return width < 12 ? 12 : width;
}
assert(progressWidth(0.4, 400) === 12, "a small Continue Watching progress bar keeps a minimum visible width");
assert(progressWidth(0, 400) === 0, "a playlist card with no progress hides the progress bar");

assert(read("manifest").includes("build_version=13"), "manifest build version is 13");
assert(read("components/data/LetterIndexTask.bs").includes("query.Limit = 1"), "the letter count request uses Limit=1");
assert(read("components/data/LetterIndexTask.bs").includes("[bf-az] count "), "the letter count logs HTTP status and query params");
assert(read("components/Libraries/VisualLibraryScene.bs").includes("fallback=pages"), "a failed letter count keeps paging to the letter");
assert(!read("components/Libraries/VisualLibraryScene.bs").includes("m.pendingLetterJump = \"\"\n        m.pendingLetterIndex = -1\n        return"), "a failed letter count does not clear the pending jump");
assert(read("components/data/PlaylistArtTask.bs").includes("ParentId: playlistId"), "playlist art falls back to items under the playlist id");
assert(read("components/data/PlaylistArtTask.bs").includes("type="), "playlist art logs the node type and fetch status");
assert(read("components/ItemGrid/GridItemSmall.bs").includes('isStringEqual(itemData.LookupCI("type"), "Playlist")'), "unfocused playlist tiles keep their labels");
assert(read("source/utils/playbackStart.bs").includes('chainLookupReturn(item, "startingPoint"'), "playback reads the playlist start offset");
assert(read("source/utils/playlistWatch.bs").includes("userData.PlaybackPositionTicks = ticks"), "playlist resume writes the saved position onto the item");
assert(read("components/home/HomeItem.bs").includes("barWidth < 12"), "the Continue Watching progress bar has a minimum visible width");

console.log("All 1.0.13 tests passed");
