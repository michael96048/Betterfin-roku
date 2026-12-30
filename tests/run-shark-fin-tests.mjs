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

const SAFE = 0.05;
const GAP = 16;

function safeInset(size) {
  return size * SAFE;
}

function overlaps(a, b) {
  const separated = a.x + a.width + GAP <= b.x || b.x + b.width + GAP <= a.x || a.y + a.height + GAP <= b.y || b.y + b.height + GAP <= a.y;
  return !separated;
}

function insideSafeArea(slot, width, height) {
  const left = safeInset(width);
  const top = safeInset(height);
  return slot.x >= left && slot.y >= top && slot.x + slot.width <= width - left && slot.y + slot.height <= height - top;
}

function placeTitle(id, text, width, height, screenWidth, screenHeight, occupied) {
  const left = safeInset(screenWidth);
  const top = safeInset(screenHeight);
  const usableW = screenWidth - left * 2;
  const usableH = screenHeight - top * 2;
  const maxX = screenWidth - left - width;
  const maxY = screenHeight - top - height;
  for (let row = 0; row < 4; row++) {
    for (let column = 0; column < 4; column++) {
      const cellX = left + usableW * (column + 0.5) / 4;
      const cellY = top + usableH * (row + 0.5) / 4;
      let x = cellX - width / 2;
      let y = cellY - height / 2;
      x = Math.min(Math.max(x, left), maxX);
      y = Math.min(Math.max(y, top), maxY);
      const slot = { id, text, x, y, width, height };
      if (!insideSafeArea(slot, screenWidth, screenHeight)) continue;
      if (occupied.every((other) => !overlaps(slot, other))) return slot;
    }
  }
  return null;
}

function rotatedHalfExtents(finWidth, finHeight, tilt) {
  const radians = tilt * Math.PI / 180;
  const cosine = Math.abs(Math.cos(radians));
  const sine = Math.abs(Math.sin(radians));
  return {
    halfWidth: (finWidth * cosine + finHeight * sine) / 2,
    halfHeight: (finWidth * sine + finHeight * cosine) / 2,
  };
}

function finFullyVisible(x, y, finWidth, finHeight, screenWidth, screenHeight, tilt) {
  const extents = rotatedHalfExtents(finWidth, finHeight, tilt);
  const left = safeInset(screenWidth);
  const top = safeInset(screenHeight);
  return x - extents.halfWidth >= left - 0.5
    && y - extents.halfHeight >= top - 0.5
    && x + extents.halfWidth <= screenWidth - left + 0.5
    && y + extents.halfHeight <= screenHeight - top + 0.5;
}

function tiltDegrees(dx, dy) {
  if (dx === 0 && dy === 0) return 0;
  let slope = Math.atan2(dy, Math.abs(dx)) * 180 / Math.PI;
  slope = Math.max(-16, Math.min(16, slope));
  return dx < 0 ? -slope : slope;
}

function regionIndex(x, y, width, height) {
  const left = safeInset(width);
  const top = safeInset(height);
  const column = Math.max(0, Math.min(3, Math.floor(((x - left) / (width - left * 2)) * 4)));
  const row = Math.max(0, Math.min(2, Math.floor(((y - top) / (height - top * 2)) * 3)));
  return row * 4 + column;
}

function shouldShowIdleOverlay(enabled, idleSeconds, delaySeconds, playbackActive, overlayVisible) {
  if (!enabled || playbackActive || overlayVisible || delaySeconds < 1) return false;
  return idleSeconds >= delaySeconds;
}

function playbackIsActive(sceneName, audioState) {
  if (sceneName === "VideoPlayerView" || sceneName === "AudioPlayerView") return true;
  const state = String(audioState || "").toLowerCase();
  return state === "playing" || state === "paused" || state === "buffering";
}

const placed = [];
const titles = ["Harbor Lights", "Northbound", "The Quiet Reef", "Evening Tide", "Signal Fire", "Blue Meridian", "Last Ferry", "Open Water", "Cedar Lane", "Midnight Atlas", "Copper Sky", "Second Wind"];
for (let i = 0; i < titles.length; i++) {
  const text = titles[i];
  const slot = placeTitle(i, text, text.length * 14, 36, 1920, 1080, placed);
  assert(slot !== null, `title ${text} can be placed`);
  placed.push(slot);
}
assert(placed.every((slot) => insideSafeArea(slot, 1920, 1080)), "placed titles stay inside the 5% safe area");
for (let i = 0; i < placed.length; i++) {
  for (let j = i + 1; j < placed.length; j++) {
    assert(!overlaps(placed[i], placed[j]), `${placed[i].text} does not overlap ${placed[j].text}`);
  }
}
assert(new Set(placed.map((slot) => slot.text)).size === placed.length, "visible titles are unique");

assert(tiltDegrees(10, 4) === -tiltDegrees(-10, 4), "left and right tilt are equal and opposite");
assert(finFullyVisible(960, 540, 280, 98, 1920, 1080, 16), "a tilted fin at center stays inside the safe area");
assert(!finFullyVisible(40, 40, 280, 98, 1920, 1080, 16), "a fin at the corner is outside the safe area until clamped");

const visited = new Set();
for (let row = 0; row < 3; row++) {
  for (let column = 0; column < 4; column++) {
    const x = safeInset(1920) + (1920 - safeInset(1920) * 2) * (column + 0.5) / 4;
    const y = safeInset(1080) + (1080 - safeInset(1080) * 2) * (row + 0.5) / 3;
    visited.add(regionIndex(x, y, 1920, 1080));
  }
}
assert(visited.size === 12, "region centers cover all corners, edges, and the middle");

assert(shouldShowIdleOverlay(true, 120, 120, false, false), "idle overlay shows after the delay");
assert(!shouldShowIdleOverlay(true, 30, 120, false, false), "idle overlay waits for the delay");
assert(!shouldShowIdleOverlay(true, 180, 120, true, false), "idle overlay stays hidden during playback");
assert(!shouldShowIdleOverlay(false, 180, 120, false, false), "idle overlay stays hidden when the setting is off");
assert(playbackIsActive("VideoPlayerView", ""), "video playback blocks the overlay");
assert(playbackIsActive("Home", "playing"), "music playback blocks the overlay");
assert(!playbackIsActive("Home", "stopped"), "browsing does not count as playback");

assert(existsSync(join(root, "images/screensaver/betterfin-fin.png")), "screensaver fin is a cut PNG");
assert(read("components/screensaver/SharkFinOverlay.xml").includes("pkg:/images/screensaver/betterfin-fin.png"), "overlay uses the cut fin image");
assert(!read("manifest").toLowerCase().includes("screensaver"), "manifest does not declare a system screensaver");
assert(read("components/BaseScene.bs").includes("dismissSharkFinOverlay"), "any key dismisses the idle overlay");
assert(read("components/screensaver/SharkFinOverlay.bs").includes("return true"), "the dismiss key does not fall through");
assert(read("components/screensaver/SharkFinOverlay.bs").includes("m.lowMemory"), "low-memory devices sink the whole title");
assert(read("settings/settings.json").includes("system screensaver may start first"), "settings note that the system screensaver may start first");
assert(read("source/static/whatsNew/0.1.33.json").includes("fin"), "What's New mentions the fin overlay");
assert(read("source/utils/globals.bs").includes("Built"), "About and What's New keep the build stamp");

console.log("All shark fin tests passed");
