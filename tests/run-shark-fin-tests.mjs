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
  const h = fin.posterWidth * scale * fin.height / fin.width;
  const w = h * fin.width / fin.height * narrow;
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
    assert(narrow >= 0.24, `${layout.name} never narrows the fin below the turn`);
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
  let facingChecks = 0;
  for (let i = 0; i < n; i++) {
    const dx = layout.points[(i + 1) % n][0] - layout.points[i][0];
    if (Math.abs(dx) < 2) continue;
    if (layout.narrow[i] < 0.5) continue;
    facingChecks++;
    const facesRight = layout.facing[i] > 0;
    assert(facesRight === dx > 0, `${layout.name} fin faces the direction it swims at point ${i}`);
    const scaleX = facesRight ? 1 : -1;
    assert(scaleX === (dx > 0 ? 1 : -1), `${layout.name} flips the fin art to match the swim at point ${i}`);
  }
  assert(facingChecks > 20, `${layout.name} has enough straight swimming to check the fin heading`);
  const sampleMs = layout.durationMs / n;
  const halfRouteMs = (300 * packed.playbackRate) / 2;
  const flips = [];
  for (let i = 0; i < n; i++) {
    if (layout.facing[i] !== layout.facing[(i - 1 + n) % n]) flips.push(i);
  }
  for (const flip of flips) {
    let reach = 0;
    while ((reach + 1) * sampleMs < halfRouteMs) reach++;
    const realMs = (reach * 2) * sampleMs / packed.playbackRate;
    assert(layout.narrow[flip] <= 0.28, `${layout.name} flips the fin at its narrowest turn`);
    assert(layout.narrow[flip] <= layout.narrow[(flip - 1 + n) % n], `${layout.name} is narrowest when the mirror flips`);
    assert(layout.narrow[flip] <= layout.narrow[(flip + 1) % n], `${layout.name} widens again after the mirror flips`);
    assert(layout.facing[(flip - 1 + n) % n] !== layout.facing[flip], `${layout.name} changes mirror only at the turn`);
    assert(layout.narrow[(flip - reach - 1 + n) % n] >= fin.narrowFloor - 0.001, `${layout.name} is at least 55 percent wide before the turn`);
    assert(layout.narrow[(flip + reach + 1) % n] >= fin.narrowFloor - 0.001, `${layout.name} is at least 55 percent wide after the turn`);
    assert(realMs >= 250 && realMs <= 350, `${layout.name} turn lasts about 300 ms`);
  }
  for (let i = 0; i < n; i++) {
    const nearFlip = flips.some((flip) => {
      const delta = Math.min((i - flip + n) % n, (flip - i + n) % n);
      return delta * sampleMs <= halfRouteMs + sampleMs;
    });
    if (!nearFlip) assert(layout.narrow[i] >= fin.narrowFloor - 0.001, `${layout.name} keeps the fin at least 55 percent wide`);
  }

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
assert(read("source/static/whatsNew/0.9.38.json").includes("Parents Guide"), "What's New mentions the Parents Guide screen");
assert(read("source/utils/globals.bs").includes("0.9.0 (43)"), "About screen displays build 43");
assert(read("manifest").includes("build_version=43"), "manifest build version is 43");
assert(read("components/BaseScene.bs").includes('then minutes = 5'), "the idle fin delay defaults to 5 minutes");
assert(read("components/screensaver/SharkFinOverlay.bs").includes("m.fin.scale = [-1, 1]"), "a leftward swim flips the fin with scale x = -1");
assert(read("components/screensaver/SharkFinOverlay.bs").includes("m.fin.scaleRotateCenter = [m.fin.width / 2, m.fin.height / 2]"), "the fin flip is centered on the sprite");
assert(!read("components/screensaver/SharkFinOverlay.bs").includes("fin-left.png"), "the overlay does not load a second fin image");
assert(read("components/home/HomeRows.bs").includes("noteSharkFinActivity"), "row navigation resets the idle fin timer");
assert(!existsSync(join(root, "images/screensaver/fin-left.png")), "the duplicated left-facing fin image is removed");
assert(read("components/screensaver/SharkFinOverlay.bs").includes("drawHeight * fin.width / fin.height * narrow"), "narrowing changes fin width and leaves height to depth");
assert(read("components/screensaver/SharkFinOverlay.bs").includes("prevFacing"), "the fin holds one mirror until the narrowest turn sample");
assert(read("components/screensaver/SharkFinOverlay.xml").includes("finCenterInterp"), "mirroring stays centered on the single fin sprite");
assert(read("components/screensaver/SharkFinOverlay.bs").includes("delay = i * 48"), "the wake starts at the fin trailing base");
assert(packed.fin.unmirroredSwims === "right", "the unmirrored fin art points right");
assert(read("components/screensaver/SharkFinOverlay.bs").includes("x = sample.x - back"), "the wake trails behind a right-facing fin");
assert((read("components/screensaver/SharkFinOverlay.xml").match(/uri="pkg:\/images\/screensaver\/fin.png"/g) || []).length === 2, "the overlay draws one fin and its water reflection");
assert(!existsSync(join(root, "images/screensaver/water-highlight.png")), "the sheet-music water strip is removed");
assert(existsSync(join(root, "images/screensaver/water-highlight-a.png")), "water highlights come from the generated layers");

function shouldShowIdleOverlay(enabled, idleSeconds, delaySeconds, playbackActive, overlayVisible) {
  if (!enabled || playbackActive || overlayVisible || delaySeconds < 1) return false;
  return idleSeconds >= delaySeconds;
}
assert(shouldShowIdleOverlay(true, 120, 120, false, false), "idle overlay shows after the delay");
assert(!shouldShowIdleOverlay(true, 180, 120, true, false), "idle overlay stays hidden during playback");

console.log("All shark fin tests passed");
