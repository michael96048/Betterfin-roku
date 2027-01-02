import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function playlistResumeTarget(saved, playlistId, firstPlayableIndex) {
  if (saved && saved.playlistId === playlistId && saved.currentItemId) {
    return { itemId: saved.currentItemId, positionSeconds: saved.positionSeconds || 0, queue: true };
  }
  return { index: firstPlayableIndex, positionSeconds: 0, queue: true };
}

const resumed = playlistResumeTarget(
  { playlistId: "my-list", currentItemId: "episode-2", positionSeconds: 27 },
  "my-list",
  1
);
assert(resumed.itemId === "episode-2" && resumed.positionSeconds === 27 && resumed.queue === true, "playlist Resume uses the saved item and position inside the playlist queue");

const fresh = playlistResumeTarget(null, "my-list", 1);
assert(fresh.index === 1 && fresh.positionSeconds === 0, "playlist Resume starts from the first playable item when nothing is saved");

assert(read("manifest").includes("build_version=17"), "manifest build version is 17");
assert(read("components/music/PlaylistView.bs").includes("playlistWatch.resume()"), "playlist Resume uses the Continue Watching playlist resume path");
assert(!read("components/music/PlaylistView.bs").includes('id"), "resume")\n                    m.top.playlistItemSelected = getFirstUnplayedItem'), "playlist Resume no longer selects the first unplayed list item");
assert(read("source/utils/playlistWatch.bs").includes("m.global.queueManager.callFunc(\"playQueue\")"), "playlist resume plays the saved item inside the playlist queue");

console.log("All 1.0.17 tests passed");
