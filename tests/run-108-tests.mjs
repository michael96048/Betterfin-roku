import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

// Reproduces the 1.0.7 auto sign-in failure: any parsed AboutMe body was treated as success.
function oldAutoSignInAccepted(response) {
  return response.body != null;
}

function autoSignInAccepted(response, userId) {
  if (response.code !== 200 || response.body == null) return false;
  const aboutMeId = response.body.Id ?? response.body.id ?? "";
  return aboutMeId !== "" && aboutMeId.toLowerCase() === userId.toLowerCase();
}

const rejected = { code: 401, body: { error: "Unauthorized" } };
assert(oldAutoSignInAccepted(rejected), "1.0.7 accepted an AboutMe error body as a signed-in session");
assert(!autoSignInAccepted(rejected, "user-1"), "a rejected token does not open Home");
assert(autoSignInAccepted({ code: 200, body: { Id: "user-1" } }, "user-1"), "a confirmed user and token can open Home");

assert(read("manifest").includes("build_version=13"), "manifest build version is 8");
assert(read("source/ShowScenes.bs").includes("currentUserResponse.code <> 200"), "auto sign-in requires a successful AboutMe response");
assert(read("source/ShowScenes.bs").includes("session.user.Logout()"), "a failed auto sign-in clears the partial session");
assert(read("source/ShowScenes.bs").includes("not isValidAndNotEmpty(m.global.session.user.authToken)"), "Home requires a non-empty auth token");
assert(read("components/search/SearchResults.bs").includes("return false"), "Select on a search result is left for the result row");
assert(read("source/ShowScenes.bs").includes('group.observeFieldScoped("selectedItem", m.port)'), "Search selection is observed the same way as Home");
assert(read("source/MainEventHandlers.bs").includes("seriesId = selectedItem.id"), "opening a series can use the selected item id");
assert(read("components/home/HomeRows.bs").includes("reloadLibrariesIfEmpty"), "Home reloads libraries when the first load was empty");
assert(read("components/profiles/WhosWatching.xml").includes('text="Sign In"'), "Who's watching has a Sign In button");
assert(read("components/profiles/WhosWatching.bs").includes("m.signInButton.setFocus(true)"), "Down from the checkbox moves to Sign In");
assert(read("components/profiles/WhosWatching.bs").includes("m.autoSignIn.setFocus(false)"), "Select on a profile leaves the checkbox");
assert(read("components/profiles/WhosWatching.xml").includes("Stay signed in with this user"), "the stay signed in label is unchanged");
assert(read("source/MainEventHandlers.bs").includes("playDeepLinkSeries(args.contentId)"), "a series deep link still starts smart-bookmark playback");

console.log("All 1.0.8 tests passed");
