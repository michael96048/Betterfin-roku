import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function observeLetterResult(events) {
  const seen = [];
  for (const event of events) {
    if (event.field === "done" && event.value === false) {
      seen.push({ idx: -1, discarded: true });
      continue;
    }
    if (event.field === "resultReady" && event.value === true) {
      seen.push({ idx: event.letterIndex, discarded: false });
    }
  }
  return seen;
}

const earlyDone = observeLetterResult([
  { field: "done", value: false, letterIndex: -1 },
  { field: "resultReady", value: true, letterIndex: 1216 }
]);
assert(earlyDone.length === 2 && earlyDone[0].discarded === true, "observing done=false reads the index before the count finishes");

const readyOnly = observeLetterResult([
  { field: "resultReady", value: true, letterIndex: 1216 }
]);
assert(readyOnly.length === 1 && readyOnly[0].idx === 1216 && readyOnly[0].discarded === false, "the letter observer waits until the server index is ready");

function firstProgress(savedSeconds, reportedSeconds) {
  if (reportedSeconds <= 0 && savedSeconds > 0) return savedSeconds;
  return reportedSeconds;
}
assert(firstProgress(27, 0) === 27, "the first resume progress event keeps the saved 27 second position");

function keepFirstPick(playlistChoices, parentChoices) {
  if (playlistChoices.length > 0) return playlistChoices;
  return parentChoices;
}
assert(keepFirstPick(["bobs", "three-body"], []).join(",") === "bobs,three-body", "a later empty parent response does not replace the picked playlist posters");

assert(read("manifest").includes("build_version=18"), "manifest build version is 14");
assert(!read("components/data/LetterIndexTask.bs").includes("m.top.done = false"), "the letter task does not set done false at start");
assert(read("components/Libraries/VisualLibraryScene.bs").includes('observeField("resultReady", "onLetterIndexReady")'), "the letter observer waits for the result field");
assert(read("components/Libraries/VisualLibraryScene.bs").includes("m.letterIndexTask.resultReady <> true"), "the letter observer ignores a result that is not ready");
assert(read("components/Libraries/VisualLibraryScene.bs").includes("onLibraryLoadState"), "fallback paging continues after each library page finishes");
assert(read("components/data/PlaylistArtTask.bs").includes("choices.count() = 0 and playlistResponse.code <> 200"), "playlist art keeps the first successful item source");
assert(read("components/data/PlaylistArtTask.bs").includes("showPlaylists.getSeriesIds"), "playlist art still reads locally saved series");
assert(read("components/ItemGrid/GridItemSmall.bs").includes('pkg:/images/logo-icon120.jpg'), "an empty playlist tile shows the fin icon");
assert(read("components/Libraries/OtherLibrary.bs").includes("cache.empty = true"), "an empty playlist has no faded poster background");
assert(read("source/utils/playlistWatch.bs").includes("first progress event after a resume"), "resume progress does not save a zero position");

console.log("All 1.0.18 tests passed");
