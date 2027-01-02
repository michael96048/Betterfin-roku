import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

const playlistView = read("components/music/PlaylistView.bs");
const playlistXml = read("components/music/PlaylistView.xml");
const main = read("source/Main.bs");
const handlers = read("source/MainEventHandlers.bs");
const scenes = read("source/ShowScenes.bs");

assert(read("manifest").includes("build_version=18"), "manifest build version is 18");
assert(!playlistView.includes("playlistWatch.resume()"), "playlist screen does not resume on the render thread");
assert(playlistView.includes("m.top.resumeSavedPlaylist = not m.top.resumeSavedPlaylist"), "playlist Resume notifies the main loop");
assert(playlistXml.includes('id="resumeSavedPlaylist"'), "playlist screen exposes the resume field");
assert(scenes.includes('observeField("resumeSavedPlaylist", m.port)'), "playlist resume field is observed by the main port");
assert(main.includes('isNodeEvent(msg, "resumeSavedPlaylist")'), "main loop handles playlist resume");
assert(handlers.includes("sub onResumeSavedPlaylistEvent"), "playlist resume handler runs in the main loop");
assert(handlers.includes("if playlistWatch.resume() then return"), "playlist resume handler calls the Continue Watching resume path");
assert(handlers.includes('if not playlistWatch.resume()'), "Continue Watching tile still calls playlist resume from the main loop");
assert(!playlistView.includes("api."), "playlist screen has no direct API calls");
assert(playlistView.includes("getFirstPlayableIndex()"), "playlist Resume still starts from the first playable item when nothing is saved");

console.log("All 1.0.18 tests passed");
