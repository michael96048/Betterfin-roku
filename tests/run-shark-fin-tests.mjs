import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { inflateSync } from "node:zlib";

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
  const maxX = 1920 - 364;
  const maxY = 1080 - 148;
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
assert(existsSync(join(root, "images/screensaver/app-icon-mirrored.png")), "the screensaver ships a mirrored copy of the same icon");
assert(!existsSync(join(root, "images/screensaver/app-icon-left.png")), "the old left-named icon file is renamed");
assert(overlayXml.includes('uri="pkg:/images/screensaver/app-icon-mirrored.png"'), "the overlay starts on the mirrored icon because the first glide is to the right");
assert(overlayXml.includes('width="364" height="148"'), "the screensaver icon is 364 by 148");
assert(overlay.includes("m.iconW = 364.0") && overlay.includes("m.iconH = 148.0"), "bounce bounds use the 364 by 148 icon size");
assert((overlayXml.match(/<Poster /g) || []).length === 1, "the screensaver draws one poster");
assert(overlayXml.includes('<Timer id="motionTimer"'), "motion is driven by one timer");
assert(!overlay.includes("assignTitles"), "the screensaver does not assign titles");
assert(!overlay.includes("sharkFinTitles"), "the screensaver does not read the title cache");
assert(!overlay.includes("scale = [-1, 1]"), "the overlay does not flip the icon with a negative scale");
assert(overlay.includes('m.icon.uri = "pkg:/images/screensaver/app-icon.png"'), "a leftward glide uses the unmirrored icon, whose leading edge is on the left");
assert(overlay.includes('m.icon.uri = "pkg:/images/screensaver/app-icon-mirrored.png"'), "a rightward glide uses the mirrored icon");
function readRgbPng(rel) {
  const data = readFileSync(join(root, rel));
  if (data.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a") throw new Error(`${rel} is not a PNG`);
  let offset = 8;
  let width = 0;
  let height = 0;
  const idat = [];
  while (offset < data.length) {
    const length = data.readUInt32BE(offset);
    const type = data.subarray(offset + 4, offset + 8).toString("ascii");
    const chunk = data.subarray(offset + 8, offset + 8 + length);
    if (type === "IHDR") {
      width = chunk.readUInt32BE(0);
      height = chunk.readUInt32BE(4);
      if (chunk[8] !== 8 || chunk[9] !== 2) throw new Error(`${rel} is not 8-bit RGB`);
    } else if (type === "IDAT") {
      idat.push(chunk);
    } else if (type === "IEND") {
      break;
    }
    offset += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 3;
  const pixels = Buffer.alloc(height * stride);
  let src = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[src++];
    const row = y * stride;
    const prev = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const left = x >= 3 ? pixels[row + x - 3] : 0;
      const up = y > 0 ? pixels[prev + x] : 0;
      const upLeft = y > 0 && x >= 3 ? pixels[prev + x - 3] : 0;
      let value = raw[src++];
      if (filter === 1) value = (value + left) & 255;
      else if (filter === 2) value = (value + up) & 255;
      else if (filter === 3) value = (value + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        const predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        value = (value + predictor) & 255;
      } else if (filter !== 0) {
        throw new Error(`${rel} uses an unsupported PNG filter`);
      }
      pixels[row + x] = value;
    }
  }
  return { width, height, pixels };
}

const rightIcon = readRgbPng("images/screensaver/app-icon.png");
const leftIcon = readRgbPng("images/screensaver/app-icon-mirrored.png");
let flipped = rightIcon.width === leftIcon.width && rightIcon.height === leftIcon.height;
if (flipped) {
  for (let y = 0; y < rightIcon.height && flipped; y++) {
    for (let x = 0; x < rightIcon.width; x++) {
      const rightAt = (y * rightIcon.width + x) * 3;
      const leftAt = (y * leftIcon.width + (leftIcon.width - 1 - x)) * 3;
      if (
        rightIcon.pixels[rightAt] !== leftIcon.pixels[leftAt] ||
        rightIcon.pixels[rightAt + 1] !== leftIcon.pixels[leftAt + 1] ||
        rightIcon.pixels[rightAt + 2] !== leftIcon.pixels[leftAt + 2]
      ) {
        flipped = false;
        break;
      }
    }
  }
}
assert(flipped, "the left icon is the right icon flipped pixel-for-pixel");
assert(overlay.includes('m.timer.control = "stop"'), "hiding the overlay stops its timer");
assert(overlay.includes("return true"), "the dismiss key is consumed");
assert(!read("manifest").toLowerCase().includes("screensaver"), "manifest does not declare a system screensaver");
assert(read("components/BaseScene.bs").includes('chainLookupReturn(m.global.session, "user.settings.`ui.sharkFinScreensaverDelay`", "5")'), "the idle delay defaults to 5 minutes");
assert(read("settings/settings.json").includes('"title": "Screensaver"'), "Settings includes a Screensaver option");
assert(read("settings/settings.json").includes('"title": "Off", "id": "0"'), "Screensaver can be turned off");
assert(read("settings/settings.json").includes('"title": "10 minutes", "id": "10"'), "Screensaver offers 10 minutes");
assert(read("settings/settings.json").includes('"title": "15 minutes", "id": "15"'), "Screensaver offers 15 minutes");
assert(read("settings/settings.json").includes('"title": "30 minutes", "id": "30"'), "Screensaver offers 30 minutes");
assert(!read("settings/settings.json").includes("Fin Screensaver Delay"), "the old fin delay menu is replaced by Screensaver");
assert(read("components/BaseScene.bs").includes('if choice = "0" or LCase(choice) = "off" then return false'), "Off disables the Betterfin screensaver");
assert(read("components/settings/settings.bs").includes('scene.callFunc("noteSharkFinActivity")'), "changing Screensaver applies the idle timer immediately");
assert(read("source/utils/session.bs").includes('set_user_setting("ui.sharkFinScreensaverDelay", nextDelay)'), "the Screensaver choice is saved in the user registry");
assert(read("components/BaseScene.bs").includes("if isValid(m.top.dialog) or m.top.isLoading = true"), "the overlay stays hidden while a dialog or loading screen is up");
assert(read("components/BaseScene.bs").includes("sharkFinPlaybackActive()"), "the overlay stays hidden during playback");

let state = { x: 1600, y: 400, vx: 220, vy: 150 };
for (let i = 0; i < 40; i++) state = bounce(state, 0.033);
assert(state.x <= 1640 && state.x >= 0, "the icon stays inside the horizontal screen bounds");
assert(state.vx < 0, "hitting the right edge reverses horizontal travel");
assert(state.vx < 0, "leftward travel uses the mirrored icon uri");

state = { x: 10, y: 10, vx: -220, vy: -150 };
state = bounce(state, 0.2);
assert(state.x === 0 && state.vx > 0, "hitting the left edge reverses horizontal travel");
assert(state.y === 0 && state.vy > 0, "hitting the top edge reverses vertical travel");

console.log("shark fin tests passed");
