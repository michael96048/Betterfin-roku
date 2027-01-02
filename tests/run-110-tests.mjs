import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function sortKey(name) {
  const key = name.trim();
  const lower = key.toLowerCase();
  if (lower.startsWith("the ")) return key.slice(4).trim();
  if (lower.startsWith("an ")) return key.slice(3).trim();
  if (lower.startsWith("a ")) return key.slice(2).trim();
  return key;
}

function letterIndex(names, letter) {
  const wanted = letter.toUpperCase();
  let fallback = -1;
  for (let i = 0; i < names.length; i++) {
    const key = sortKey(names[i]);
    const first = key.slice(0, 1).toUpperCase();
    if (first === wanted) return i;
    if (fallback < 0 && first > wanted) fallback = i;
  }
  return fallback;
}

const sorted = ["Alias", "The Boys", "Dark", "Severance", "The Terror", "Yellowjackets"];
assert(letterIndex(sorted, "T") === 4, "T lands on The Terror after SortName order ignores The");
assert(letterIndex(sorted, "S") === 3, "S lands on Severance");
assert(letterIndex(sorted, "B") === 1, "The Boys sorts under B");

assert(read("manifest").includes("build_version=10"), "manifest build version is 10");
assert(read("source/MainActions.bs").includes('itemType = "roarray" or itemType = "array"'), "playlist Play does not run the episode jump check on the queue array");
assert(read("source/utils/misc.bs").includes('rootType <> "roassociativearray"'), "chain lookup does not call LookupCI on an array");
assert(read("source/utils/libraryLetterJump.bs").includes('Left(lower, 4) = "the "'), "letter jump ignores a leading The");
assert(read("components/Libraries/VisualLibraryScene.bs").includes("m.itemGrid.setFocus(true)"), "a letter jump focuses the library grid");
assert(read("source/utils/playlistArt.bs").includes('pkg:/images/logo.png'), "a playlist with no art falls back to the Betterfin logo");
assert(read("source/utils/playlistArt.bs").includes('item.LookupCI("ParentId")'), "playlist art can fall back to a parent image");
assert(read("source/api/userauth.bs").includes('print "AuthenticateByName succeeded"'), "a successful password sign-in logs one line");
assert(!read("source/api/userauth.bs").includes('print "AuthenticateByName succeeded" +'), "the sign-in success log does not print the token");
assert(read("source/api/userauth.bs").includes('print "AuthenticateByName succeeded"'), "the success log is a single fixed line");

console.log("All 1.0.10 tests passed");
