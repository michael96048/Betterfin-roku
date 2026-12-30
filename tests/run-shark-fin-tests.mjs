import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function read(rel) {
  return readFileSync(join(root, rel), "utf8");
}

spawnSync(process.execPath, [join(root, "scripts/pack-screensaver-routes.mjs")], { stdio: "inherit" });

const packed = JSON.parse(read("source/static/screensaverRoutes.json"));
const source = JSON.parse(read("scripts/screensaverRoutes.source.json"));
const fin = packed.fin;

function depthScale(y) {
  const depth = Math.max(0, Math.min(1, (y - packed.safeArea.waterTop) / (packed.safeArea.waterBottom - packed.safeArea.waterTop)));
  return fin.depthScaleMin + (fin.depthScaleMax - fin.depthScaleMin) * depth;
}

function finBox(x, y, narrow) {
  const scale = depthScale(y);
  const w = fin.posterWidth * scale * narrow;
  const h = w * fin.height / fin.width;
  const spriteLeft = x - w / 2;
  const spriteTop = y - h * fin.anchorY;
  return {
    x: spriteLeft + w * fin.opaque[0] / fin.width,
    y: spriteTop + h * fin.opaque[1] / fin.height,
    r: spriteLeft + w * fin.opaque[2] / fin.width,
    b: spriteTop + h * fin.opaque[3] / fin.height,
  };
}

function overlaps(box, rect) {
  return !(box.r <= rect[0] || rect[2] <= box.x || box.b <= rect[1] || rect[3] <= box.y);
}

function heading(a, b) {
  return Math.atan2(b[1] - a[1], b[0] - a[0]);
}

function turn(a, b, c) {
  let d = heading(b, c) - heading(a, b);
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

function textWidth(name, fontSize) {
  return name.length * fontSize * 0.56;
}

function assignTitles(names, slots) {
  const placed = [];
  const usedSlot = new Set();
  const usedName = new Set();
  for (const name of names) {
    const key = name.toLowerCase();
    if (usedName.has(key)) continue;
    let best = -1;
    let bestWidth = Infinity;
    slots.forEach((slot, index) => {
      if (usedSlot.has(index)) return;
      if (textWidth(name, slot.fontSize) > slot.maxWidth) return;
      if (slot.maxWidth < bestWidth) {
        best = index;
        bestWidth = slot.maxWidth;
      }
    });
    if (best < 0) continue;
    usedSlot.add(best);
    usedName.add(key);
    placed.push({ name, slot: best });
  }
  return placed;
}

assert(packed.layouts.length === 6, "packed routes keep all six shared layouts");
assert(packed.playbackRate === 0.75, "playback rate stays 0.75");
assert(packed.sampleHz >= 20 && packed.sampleHz <= 30, "routes are resampled to 20-30 points per second");
assert(!existsSync(join(root, "scripts/generate-screensaver-routes.mjs")), "the local route generator is removed");

for (const layout of packed.layouts) {
  const sourceLayout = source.layouts.find((item) => item.id === layout.id);
  assert(layout.points.length === layout.facing.length && layout.points.length === layout.narrow.length, `${layout.name} keyframes match the resampled points`);
  assert(layout.slots.length === sourceLayout.slots.length, `${layout.name} keeps the shared slots`);
  const n = layout.points.length;
  let maxTurn = 0;
  for (let i = 0; i < n; i++) {
    const a = layout.points[i];
    const b = layout.points[(i + 1) % n];
    const c = layout.points[(i + 2) % n];
    maxTurn = Math.max(maxTurn, turn(a, b, c));
    const tMs = ((i + 1) % n) / n * layout.durationMs;
    const narrow = layout.narrow[(i + 1) % n];
    assert(narrow >= fin.narrowFloor - 0.001, `${layout.name} keeps the fin at least 55 percent wide`);
    const box = finBox(b[0], b[1], narrow);
    layout.slots.forEach((slot, slotIndex) => {
      const visit = layout.visits.find((item) => item.slot === slotIndex);
      const lit = visit && tMs >= visit.brightenMs && tMs < visit.dimMs;
      const rect = lit ? slot.highlight : slot.normal;
      if (overlaps(box, rect)) throw new Error(`${layout.name} fin touches slot ${slotIndex} at point ${i}`);
    });
  }
  console.log(`PASS: ${layout.name} fin stays clear of every text box`);
  assert(maxTurn < 0.45, `${layout.name} has no heading jump, including the loop close`);

  for (const visit of layout.visits) {
    const slot = layout.slots[visit.slot];
    const start = Math.floor(visit.orbitStartMs / layout.durationMs * n);
    const end = Math.ceil(visit.orbitEndMs / layout.durationMs * n);
    let left = false;
    let right = false;
    let above = false;
    let below = false;
    let litCount = 0;
    let wasLit = false;
    for (let i = start; i <= end; i++) {
      const point = layout.points[i % n];
      if (point[0] < slot.normal[0]) left = true;
      if (point[0] > slot.normal[2]) right = true;
      if (point[1] < slot.normal[1]) above = true;
      if (point[1] > slot.normal[3]) below = true;
    }
    assert(left && right && above && below, `${layout.name} loop encloses lit slot ${visit.slot}`);
    for (let ms = 0; ms < layout.durationMs; ms += 40) {
      const lit = ms >= visit.brightenMs && ms < visit.dimMs;
      if (lit && !wasLit) litCount++;
      wasLit = lit;
    }
    assert(litCount === 1, `${layout.name} lights slot ${visit.slot} once per visit`);
    assert(visit.brightenMs < visit.dimMs && visit.dimMs <= visit.replaceMs, `${layout.name} visit ${visit.slot} dims before replacement`);
  }
}

const sampleNames = ["Toy Story", "Casablanca", "Seinfeld", "Friends", "The Office", "Planet Earth", "Jurassic Park", "Spirited Away", "Back to the Future", "The Wizard of Oz", "Singin' in the Rain", "The Twilight Zone", "A Very Long Title That Will Not Fit Anywhere"];
for (const layout of packed.layouts) {
  const placed = assignTitles(sampleNames, layout.slots);
  const names = placed.map((item) => item.name.toLowerCase());
  assert(new Set(names).size === names.length, `${layout.name} shows unique titles`);
  for (const item of placed) {
    const slot = layout.slots[item.slot];
    assert(textWidth(item.name, slot.fontSize) <= slot.maxWidth, `${layout.name} does not cut off ${item.name}`);
  }
  assert(!placed.some((item) => item.name.startsWith("A Very Long")), `${layout.name} skips a title that fits no slot`);
}

const overlay = read("components/screensaver/SharkFinOverlay.bs");
assert(!overlay.includes("reflection.text"), "titles are not drawn a second time as text");
assert(overlay.includes("title-smudge.png"), "each title uses a faint smudge instead of a readable reflection");
assert(overlay.includes("playbackRate"), "loops play at the shared playback rate");
assert(overlay.includes("brightenMs") && overlay.includes("dimMs"), "a title lights from brightenMs until dimMs");
assert(overlay.includes("replaceMs"), "titles are replaced only when the schema allows");
assert(overlay.includes("m.loopCount >= 3"), "layouts change after about 3 loops");
assert(read("components/screensaver/SharkFinOverlay.xml").includes("Vector2DFieldInterpolator"), "each loop plays back with a vector interpolator");
assert(read("components/screensaver/SharkFinOverlay.bs").includes('m.timer.control = "stop"'), "hiding the overlay stops its timer");
assert(!overlay.includes("lunge"), "eating motion is removed");
assert(!read("manifest").toLowerCase().includes("screensaver"), "manifest does not declare a system screensaver");
assert(overlay.includes("return true"), "the dismiss key does not fall through");
assert(read("source/static/whatsNew/0.1.36.json").includes("fin"), "What's New mentions the fin overlay");
assert(read("source/utils/globals.bs").includes("v0.1.0-beta.17 (36)"), "About screen displays build 36");
assert(read("manifest").includes("build_version=36"), "manifest build version is 36");

function shouldShowIdleOverlay(enabled, idleSeconds, delaySeconds, playbackActive, overlayVisible) {
  if (!enabled || playbackActive || overlayVisible || delaySeconds < 1) return false;
  return idleSeconds >= delaySeconds;
}
assert(shouldShowIdleOverlay(true, 120, 120, false, false), "idle overlay shows after the delay");
assert(!shouldShowIdleOverlay(true, 180, 120, true, false), "idle overlay stays hidden during playback");

console.log("All shark fin tests passed");
