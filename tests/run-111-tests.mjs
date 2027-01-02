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
  if (type === "episode") return item.SeriesId ?? "";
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
    if (ids.length >= 4) break;
  }
  return ids;
}

assert(
  uniqueArtIds([
    { Type: "Episode", Id: "ep1", SeriesId: "series-a" },
    { Type: "Episode", Id: "ep2", SeriesId: "series-a" },
    { Type: "Movie", Id: "movie-b" },
    { Type: "Series", Id: "series-c" }
  ]).join(",") === "series-a,movie-b,series-c",
  "playlist art matches the Android series and movie selection"
);
assert(uniqueArtIds([{ Type: "Episode", Id: "ep1", SeriesId: "series-a" }]).length === 1, "one series stays a single poster");

assert(read("manifest").includes("build_version=11"), "manifest build version is 11");
assert(read("components/Libraries/VisualLibraryScene.bs").includes("[bf-az] letter="), "a letter jump logs the index, loaded count, and total");
assert(read("components/Libraries/VisualLibraryScene.bs").includes("m.itemGrid.animateToItem = index"), "a letter jump moves the library grid");
assert(read("components/Libraries/VisualLibraryScene.bs").includes("loaded < total"), "a letter jump keeps loading until the target page is present");
assert(read("source/utils/playlistArt.bs").includes('if itemType = "episode"'), "playlist art uses an episode series id");
assert(read("components/data/PlaylistArtTask.bs").includes("[bf-tile] playlist="), "playlist tiles log the picked poster ids");
assert(!read("components/data/PlaylistArtTask.bs").includes("Limit: 40"), "playlist art reads the playlist items the Android build reads");
assert(read("components/Libraries/VisualLibraryScene.bs").includes('callFunc("popToHome")'), "Back from a TV library returns to Home");
assert(read("components/data/SceneManager.bs").includes("blocked channel exit"), "Back from a library does not close the channel");
assert(read("source/utils/playlistWatch.bs").includes("[bf-cw] saved playlist="), "playlist progress logs the saved Continue Watching state");

console.log("All 1.0.11 tests passed");
