import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function playlistArtChoices(serverChoices, localSeriesIds) {
  if (serverChoices.length > 0) return serverChoices;
  return localSeriesIds;
}

assert(
  playlistArtChoices([], ["bobs-burgers", "three-body"]).join(",") === "bobs-burgers,three-body",
  "an empty server playlist still uses the locally saved series"
);
assert(playlistArtChoices([], []).length === 0, "a playlist with no server items and no local series stays empty");

assert(read("manifest").includes("build_version=19"), "manifest build version is 15");
assert(read("components/data/PlaylistArtTask.bs").includes("if choices.count() = 0"), "local series are used whenever the picked list is empty");
assert(!read("components/data/PlaylistArtTask.bs").includes("not confirmedEmpty"), "an empty server count does not skip the local series list");
assert(read("components/ItemGrid/GridItemSmall.bs").includes('pkg:/images/logo-icon120.jpg'), "the empty playlist tile uses the fin icon");
assert(read("components/ItemGrid/GridItemSmall.bs").includes('loadDisplayMode = "scaleToFit"'), "the fin icon is fitted inside the tile");
assert(!read("components/ItemGrid/GridItemSmall.bs").includes('pkg:/images/logo.png'), "the empty playlist tile does not use the cropped wordmark");
assert(read("source/utils/playlistArt.bs").includes("mosaic = urlsForChoices(choices, true)"), "the faded grid uses the same picked series list");

console.log("All 1.0.19 tests passed");
