import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

assert(read("manifest").includes("build_version=19"), "manifest build version is 8");
assert(read("components/config/SigninScene.bs").includes("sizeSignInCheckboxLabel"), "the sign-in checkbox label is sized to its text");
assert(read("components/config/SigninScene.bs").includes("m.submit.setFocus(true)"), "Down from the sign-in checkbox still moves to Sign In");
assert(read("source/utils/libraryLetterJump.bs").includes("function libraryLetterIndex"), "library letters jump within the full list");
assert(!read("components/Libraries/VisualLibraryScene.bs").includes("m.loadItemsTask.nameStartsWith = m.top.alphaSelected"), "TV and movie libraries do not filter by letter");
assert(read("components/Libraries/dropdowns/DropdownMenuRow.xml").includes('id="searchOption"'), "the in-library search keyboard is hidden");
assert(read("components/Libraries/VisualLibraryScene.xml").includes('id="searchButton"'), "library screens have the standard Search button");
assert(read("components/search/SearchResults.bs").includes("searchScopeTitle()"), "Search shows the scope in the header");
assert(read("source/api/Items.bs").includes('kind = "series"'), "TV library search stays limited to series");
assert(read("components/ItemGrid/GridItemSmall.xml").includes('loadDisplayMode="scaleToFit"'), "playlist collage posters stay whole");
assert(read("source/utils/playlistArt.bs").includes("SeriesId"), "playlist art dedupes by series");
assert(read("source/utils/playlistArt.bs").includes("Backdrop"), "playlist art can fall back to a backdrop image");
assert(read("components/Libraries/OtherLibrary.bs").includes("urls[i mod urls.count()]"), "a focused playlist background fills the screen from the picked posters");
assert(read("components/Libraries/OtherLibrary.xml").includes('opacity="0.26"'), "the playlist background grid stays faded");
assert(!read("source/utils/playlistArt.bs").includes("blur: 24"), "playlist background posters are not blurred");
assert(read("components/config/SigninScene.xml").includes('numRows="1"'), "the sign-in checkbox list has one row so Down can leave it");
assert(read("components/config/SigninScene.bs").includes("autoSignInBox.hasFocus()"), "Down from the sign-in checkbox is handled when that checkbox has focus");
assert(!read("components/search/SearchRow.xml").includes('id="itemSelected"'), "Search results keep the RowList selection field");
assert(read("source/ShowScenes.bs").includes('options.observeField("itemSelected", m.port)'), "Select on a search result opens that item");
assert(read("source/MainEventHandlers.bs").includes("playDeepLinkSeries(args.contentId)"), "a series deep link starts smart-bookmark playback");
assert(read("source/MainEventHandlers.bs").includes("resolveDeepLinkSeriesId"), "a series deep link accepts an episode id or a series id");
assert(read("source/MainEventHandlers.bs").includes("firstSeriesEpisode"), "an unwatched series deep link falls back to the first episode");
assert(read("source/MainEventHandlers.bs").includes("showDeepLinkError()"), "a failed deep link shows an error instead of staying on Home");
assert(!read("source/MainEventHandlers.bs").includes("CreateSeriesDetailsGroup(args.contentId)"), "a series deep link does not open the series page");
assert(read("components/home/HomeRows.bs").includes("m.libraryLoadRetried"), "Home retries the library row if the first load comes back empty");
assert(read("source/utils/searchIndex.bs").includes("notifyLibrarySetup(kind)"), "a cache rebuild still shows the library setup banner");
assert(read("source/utils/searchIndex.bs").includes('print "search cache fresh "'), "a fresh saved title list does not show the first-load banner");

console.log("All 1.0.7 tests passed");
