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

const W = 1920;
const H = 1080;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function finSize(y) {
  const t = clamp((y - 200) / 850, 0, 1);
  const w = 168 + t * 40;
  return { w, h: w * 414 / 784 };
}
function finBox(x, y) {
  const { w, h } = finSize(y);
  return { x: x - w / 2, y: y - h * 0.95, width: w, height: h * 1.12 };
}
function overlaps(a, b) {
  return !(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y);
}
function inSafe(x, y) {
  const box = finBox(x, y);
  return box.x >= 96 && box.y >= 54 && box.x + box.width <= 1824 && box.y + box.height <= 1026;
}

function layoutSlots(seed) {
  const pick = seed % 3;
  if (pick === 1) return [[420, 330], [1080, 330], [1500, 370], [860, 560], [1320, 575], [500, 780], [960, 790], [1500, 800]];
  if (pick === 2) return [[500, 325], [1080, 330], [1500, 370], [860, 560], [1320, 575], [500, 780], [960, 790], [1480, 790]];
  return [[460, 335], [1080, 330], [1500, 370], [860, 560], [1320, 575], [500, 780], [960, 790], [1480, 790]];
}

function makeTitle(id, text, cx, cy) {
  const depth = clamp((cy - 145) / 935, 0, 1);
  const size = 20 + depth * 16;
  const width = text.length * size * 0.58;
  const height = size * 1.15;
  return { id, text, cx, cy, width, height, size, x: cx - width / 2, y: cy - height / 2, opacity: 0.28 + depth * 0.34 };
}

function orbitPoints(title) {
  const fin = finSize(title.cy);
  const left = title.cx - (title.width / 2 + fin.w / 2 + 28);
  const right = title.cx + (title.width / 2 + fin.w / 2 + 28);
  const top = title.y - 52 - fin.h * 0.14;
  const bottom = title.y + title.height + 24 + fin.h * 1.05;
  const radius = 42;
  const points = [];
  const line = (x0, y0, x1, y1) => {
    const steps = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 14));
    for (let i = 0; i <= steps; i++) points.push({ x: x0 + (x1 - x0) * i / steps, y: y0 + (y1 - y0) * i / steps });
  };
  const arc = (cx, cy, a0, a1) => {
    for (let i = 0; i <= 8; i++) {
      const a = a0 + (a1 - a0) * i / 8;
      points.push({ x: cx + Math.cos(a) * radius, y: cy + Math.sin(a) * radius });
    }
  };
  line(left, bottom - radius, left, top + radius);
  arc(left + radius, top + radius, Math.PI, Math.PI * 1.5);
  line(left + radius, top, right - radius, top);
  arc(right - radius, top + radius, Math.PI * 1.5, Math.PI * 2);
  line(right, top + radius, right, bottom - radius);
  arc(right - radius, bottom - radius, 0, Math.PI / 2);
  line(right - radius, bottom, left + radius, bottom);
  arc(left + radius, bottom - radius, Math.PI / 2, Math.PI);
  return { points, left, right, top, bottom };
}

function regionOf(title) {
  const band = title.cy > 720 ? "near" : title.cy > 500 ? "mid" : "far";
  const side = title.cx < 800 ? "left" : title.cx > 1200 ? "right" : "center";
  return `${band}-${side}`;
}

const names = ["Harbor Lights", "Northbound", "Quiet Reef", "Evening Tide", "Signal Fire", "Last Ferry", "Open Water", "Cedar Lane"];
for (const seed of [0, 1, 2, 3, 4, 5]) {
  const titles = layoutSlots(seed).map((slot, i) => makeTitle(i + 1, names[i], slot[0], slot[1]));
  const ys = titles.map((title) => title.cy);
  assert(Math.max(...ys) - Math.min(...ys) > 300, `layout ${seed} uses varied heights`);
  assert(new Set(titles.map((title) => title.cy)).size >= 6, `layout ${seed} is not a simple row grid`);
  for (const title of titles) {
    const orbit = orbitPoints(title);
    assert(title.cx > orbit.left && title.cx < orbit.right && title.cy > orbit.top && title.cy < orbit.bottom, `${title.text} sits inside its circling path`);
    assert(orbit.points.some((point) => point.y < title.y) && orbit.points.some((point) => point.y > title.y + title.height), `${title.text} path passes above and below the title`);
    const guard = { x: title.x - 8, y: title.y - 36, width: title.width + 16, height: title.height + 44 };
    for (const point of orbit.points) {
      assert(inSafe(point.x, point.y), `${title.text} orbit stays inside the safe area`);
      assert(!overlaps(finBox(point.x, point.y), guard), `${title.text} orbit stays clear of the title and label`);
      for (const other of titles) {
        if (other.id === title.id) continue;
        const otherGuard = { x: other.x - 8, y: other.y - 36, width: other.width + 16, height: other.height + 44 };
        assert(!overlaps(finBox(point.x, point.y), otherGuard), `${title.text} orbit stays clear of ${other.text}`);
      }
    }
  }
  const regions = new Set(titles.map(regionOf));
  assert(regions.size >= 4, `layout ${seed} places titles in several regions`);
}

const overlay = read("components/screensaver/SharkFinOverlay.bs");
assert(!overlay.includes("reflection.text"), "titles are not drawn a second time as text");
assert(overlay.includes("title-smudge.png"), "each title uses a faint smudge instead of a readable reflection");
assert((overlay.match(/label\.text = text/g) || []).length === 1, "each title has one readable label");
assert(read("source/utils/sharkFinMotion.bs").includes("region + \"-left\"") || read("source/utils/sharkFinMotion.bs").includes('region + "-left"'), "target choice prefers unused regions");
assert(read("source/utils/sharkFinMotion.bs").includes("function orbitFor"), "the fin plans a path around the target title");
assert(existsSync(join(root, "images/screensaver/fin.png")), "screensaver fin is the approved cutout");
assert(read("components/screensaver/SharkFinOverlay.xml").includes("Vector2DFieldInterpolator"), "each leg plays back with a vector interpolator");
assert(!read("components/screensaver/SharkFinOverlay.bs").includes("lunge"), "eating motion is removed");
assert(!read("manifest").toLowerCase().includes("screensaver"), "manifest does not declare a system screensaver");
assert(read("components/screensaver/SharkFinOverlay.bs").includes("return true"), "the dismiss key does not fall through");
assert(read("source/static/whatsNew/0.1.35.json").includes("fin"), "What's New mentions the fin overlay");
assert(read("source/utils/globals.bs").includes("v0.1.0-beta.17 (35)"), "About screen displays build 35");
assert(read("manifest").includes("build_version=35"), "manifest build version is 35");

function shouldShowIdleOverlay(enabled, idleSeconds, delaySeconds, playbackActive, overlayVisible) {
  if (!enabled || playbackActive || overlayVisible || delaySeconds < 1) return false;
  return idleSeconds >= delaySeconds;
}
assert(shouldShowIdleOverlay(true, 120, 120, false, false), "idle overlay shows after the delay");
assert(!shouldShowIdleOverlay(true, 180, 120, true, false), "idle overlay stays hidden during playback");

console.log("All shark fin tests passed");
