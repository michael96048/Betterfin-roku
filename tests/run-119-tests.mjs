import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

const homeRows = read("components/home/HomeRows.bs");
const libraries = read("components/home/LoadItemsTask.bs");
const guide = read("components/Libraries/LiveTVLibraryView.bs");
const handlers = read("source/MainEventHandlers.bs");
const home = read("components/home/Home.bs");
const rows = read("source/utils/homeRowsConfig.bs");

assert(read("manifest").includes("build_version=19"), "manifest build version is 19");
assert(!homeRows.includes('sectionName = tr("On Now")'), "Home no longer builds the On Now row");
assert(!homeRows.includes("m.LoadOnNowTask.control = \"RUN\""), "Home no longer loads the On Now row");
assert(homeRows.includes('item.name = tr("Live TV")'), "My Media shows a Live TV tile");
assert(libraries.includes("liveTvChannelsAvailable()"), "Live TV tile appears when channels are available");
assert(libraries.includes('CollectionType: "livetv"'), "a channels-only server still gets a Live TV library tile");
assert(handlers.includes("openLiveTvGuide(selectedItem)"), "the Live TV tile opens the guide");
assert(guide.includes("OpenLiveTvGuide"), "Live TV opens the existing guide component directly");
assert(guide.includes('createObject("roSGNode", "Schedule")'), "the guide reuses the Schedule component");
assert(read("components/liveTv/schedule.bs").includes('m.global.sceneManager.callFunc("popScene")'), "Back from the guide leaves the guide screen");
assert(home.includes("focusLiveTvTile"), "Back from the guide returns focus to the Live TV tile");
assert(!rows.includes('{ id: "livetv"'), "the removed On Now row is no longer a Home row setting");

console.log("All 1.0.19 tests passed");
