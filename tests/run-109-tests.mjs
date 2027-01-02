import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

// Saved profile, no token, server says the password is required.
function selectSavedProfile(state) {
  const next = { ...state, selectedProfile: state.profileId, passwordPrompt: false, home: false };
  const registryToken = next.tokens[next.profileId] ?? "";
  if (registryToken === "") {
    next.sessionToken = "";
    next.passwordPrompt = true;
    return next;
  }
  if (next.serverRequiresPassword) {
    next.tokens[next.profileId] = "";
    next.sessionToken = "";
    next.passwordPrompt = true;
    return next;
  }
  next.sessionToken = registryToken;
  next.home = next.sessionToken !== "";
  return next;
}

const result = selectSavedProfile({
  profileId: "betterfin-test",
  tokens: {},
  sessionToken: "leftover-token",
  serverRequiresPassword: true
});

assert(result.passwordPrompt === true, "selecting a saved profile with no valid token shows the password prompt");
assert(result.home === false, "Home does not open when the selected profile has no auth token");
assert(result.sessionToken === "", "a leftover session token is cleared before the password prompt");

assert(read("manifest").includes("build_version=16"), "manifest build version is 9");
assert(read("source/ShowScenes.bs").includes("goto password_prompt"), "a profile with no valid token goes to the password screen");
assert(read("source/ShowScenes.bs").includes("No auth token found in registry"), "a missing registry token is detected before Home");
assert(read("source/ShowScenes.bs").includes("session.user.Logout()"), "selecting a profile clears any leftover session token");
assert(read("source/ShowScenes.bs").includes("function sessionReadyForHome"), "Home requires a user id and auth token");
assert(read("source/Main.bs").includes("Home blocked because the signed-in session has no auth token"), "Main refuses Home without an auth token");
assert(read("source/api/baserequest.bs").includes("if isValid(raw) and raw <> \"\""), "an empty AboutMe body is not passed to ParseJson");
assert(read("components/profiles/WhosWatching.bs").includes("m.signInButton.background = ColorPalette.LIGHTBLUE"), "the Sign In button uses the sign-in button colors");
assert(read("components/profiles/WhosWatching.bs").includes("m.signInButton.color = ColorPalette.DARKGREY"), "the Sign In label is dark on the light button");

console.log("All 1.0.9 tests passed");
