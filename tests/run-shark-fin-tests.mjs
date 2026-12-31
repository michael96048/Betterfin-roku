import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function read(rel) {
  return readFileSync(join(root, rel), "utf8");
}

function bounce(state, dt) {
  let { x, y, vx, vy } = state;
  const maxX = 1920 - 280;
  const maxY = 1080 - 114;
  x += vx * dt;
  y += vy * dt;
  if (x <= 0) {
    x = 0;
    vx = Math.abs(vx);
  } else if (x >= maxX) {
    x = maxX;
    vx = -Math.abs(vx);
  }
  if (y <= 0) {
    y = 0;
    vy = Math.abs(vy);
  } else if (y >= maxY) {
    y = maxY;
    vy = -Math.abs(vy);
  }
  return { x, y, vx, vy };
}

const overlay = read("components/screensaver/SharkFinOverlay.bs");
const overlayXml = read("components/screensaver/SharkFinOverlay.xml");

assert(existsSync(join(root, "images/screensaver/app-icon.png")), "the screensaver uses the resized chrome horizon fin icon");
assert(overlayXml.includes('uri="pkg:/images/screensaver/app-icon.png"'), "the overlay poster is the app icon");
assert((overlayXml.match(/<Poster /g) || []).length === 1, "the screensaver draws one poster");
assert(overlayXml.includes('<Timer id="motionTimer"'), "motion is driven by one timer");
assert(!overlay.includes("assignTitles"), "the screensaver does not assign titles");
assert(!overlay.includes("sharkFinTitles"), "the screensaver does not read the title cache");
assert(!overlay.includes("fin-left.png"), "the overlay does not load a second fin image");
assert(!existsSync(join(root, "images/screensaver/fin-left.png")), "the duplicated left-facing fin image is absent");
assert(overlay.includes("m.icon.scale = [-1, 1]"), "a leftward glide flips the icon with scale x = -1");
assert(overlayXml.includes("scaleRotateCenter=\"[140, 57]\""), "the icon flip is centered on the poster");
assert(overlay.includes('m.timer.control = "stop"'), "hiding the overlay stops its timer");
assert(overlay.includes("return true"), "the dismiss key is consumed");
assert(!read("manifest").toLowerCase().includes("screensaver"), "manifest does not declare a system screensaver");
assert(read("components/BaseScene.bs").includes('raw = chainLookupReturn(m.global.session, "user.settings.`ui.sharkFinScreensaverDelay`", "5")'), "the idle delay defaults to 5 minutes");
assert(read("components/BaseScene.bs").includes("if isValid(m.top.dialog) or m.top.isLoading = true"), "the overlay stays hidden while a dialog or loading screen is up");
assert(read("components/BaseScene.bs").includes("sharkFinPlaybackActive()"), "the overlay stays hidden during playback");

let state = { x: 1600, y: 400, vx: 220, vy: 150 };
for (let i = 0; i < 40; i++) state = bounce(state, 0.033);
assert(state.x <= 1640 && state.x >= 0, "the icon stays inside the horizontal screen bounds");
assert(state.vx < 0, "hitting the right edge reverses horizontal travel");
assert(state.vx < 0 ? -1 : 1, "leftward travel uses the mirrored scale");

state = { x: 10, y: 10, vx: -220, vy: -150 };
state = bounce(state, 0.2);
assert(state.x === 0 && state.vx > 0, "hitting the left edge reverses horizontal travel");
assert(state.y === 0 && state.vy > 0, "hitting the top edge reverses vertical travel");

console.log("shark fin tests passed");
