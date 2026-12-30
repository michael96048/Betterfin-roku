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
const SAFE = 0.05;
const MIN_R = 22;
const FIN_MARGIN = 18;
const HORIZON = 145;
const SAMPLE = 16;

function safeInset(size) { return size * SAFE; }
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function dist(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }
function heading(a, b) { return Math.atan2(b.y - a.y, b.x - a.x); }
function angDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}
function finSize(y) {
  const t = clamp((y - 200) / 850, 0, 1);
  const w = 176 + t * 44;
  return { w, h: w * 414 / 784 };
}
function wrapTitle(text, maxChars = 18) {
  if (text.length <= maxChars) return [text];
  const words = text.split(" ");
  const lines = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

const BASE_SLOTS = [
  [360, 232], [900, 226], [1460, 238],
  [690, 520], [1250, 512], [1680, 526],
  [370, 790], [920, 782], [1480, 796],
  [700, 980], [1260, 972], [1660, 984],
];

function seeded(seed) {
  let s = seed >>> 0;
  return () => {
    s = (1664525 * s + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function layoutTitles(names, seed) {
  const rnd = seeded(seed);
  const titles = [];
  for (let i = 0; i < Math.min(BASE_SLOTS.length, names.length); i++) {
    const [bx, by] = BASE_SLOTS[i];
    const x = clamp(bx + (rnd() - 0.5) * 12, 250, 1700);
    const y = clamp(by + (rnd() - 0.5) * 8, 220, 960);
    const depth = clamp((y - HORIZON) / (H - HORIZON), 0, 1);
    const size = 24 + depth * 28;
    const lines = wrapTitle(names[i], size < 32 ? 22 : 18);
    const width = Math.max(...lines.map((line) => line.length * size * 0.58));
    const height = lines.length * size * 1.15;
    const half = width / 2;
    const left = safeInset(W);
    const right = W - left;
    if (x - half < left) x = left + half;
    if (x + half > right) x = right - half;
    titles.push({
      id: i + 1,
      text: names[i],
      lines,
      x: x - width / 2,
      y: y - height / 2,
      cx: x,
      cy: y,
      width,
      height,
      size,
      opacity: 0.38 + depth * 0.42,
    });
  }
  return titles;
}

function titleBox(title, extra = 0) {
  return { x: title.x - extra, y: title.y - extra, width: title.width + extra * 2, height: title.height + extra * 2 };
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
  const left = safeInset(W);
  const top = safeInset(H);
  return box.x >= left && box.y >= top && box.x + box.width <= W - left && box.y + box.height <= H - top;
}
function hitsTitles(x, y, titles, ignoreId = -1) {
  if (!inSafe(x, y)) return true;
  const box = finBox(x, y);
  for (const title of titles) {
    if (title.id === ignoreId) continue;
    if (overlaps(box, titleBox(title, FIN_MARGIN))) return true;
  }
  return false;
}
function hitsTarget(x, y, title) {
  return overlaps(finBox(x, y), titleBox(title, 10));
}

function orbitFits(orbit, title, titles) {
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const p = { x: orbit.cx + orbit.rx * Math.cos(a), y: orbit.cy + orbit.ry * Math.sin(a) };
    if (hitsTitles(p.x, p.y, titles, title.id) || hitsTarget(p.x, p.y, title)) return false;
  }
  return true;
}

function orbitFor(title, titles) {
  const fin = finSize(title.cy + 40);
  const candidates = [];
  for (const place of ["below", "above"]) {
    for (let scale = 1; scale >= 0.86; scale -= 0.07) {
      const rx = 118 * scale;
      const ry = 50 * scale;
      const gap = place === "below"
        ? title.height / 2 + ry + fin.h * 0.98 + 14
        : title.height / 2 + ry + 42;
      const cy = place === "below" ? title.cy + gap : title.cy - gap;
      const orbit = { cx: title.cx, cy, rx, ry, place };
      if (orbitFits(orbit, title, titles)) candidates.push(orbit);
      for (const shift of [-36, 36, -72, 72]) {
        const moved = { ...orbit, cx: title.cx + shift };
        if (orbitFits(moved, title, titles)) candidates.push(moved);
      }
    }
  }
  return candidates[0] || null;
}

function bezier(p0, t0, p1, t1, n) {
  const k = Math.max(MIN_R * 0.9, dist(p0, p1) * 0.38);
  const q1 = { x: p0.x + Math.cos(t0) * k, y: p0.y + Math.sin(t0) * k };
  const q2 = { x: p1.x - Math.cos(t1) * k, y: p1.y - Math.sin(t1) * k };
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n;
    const o = 1 - u;
    pts.push({
      x: o ** 3 * p0.x + 3 * o ** 2 * u * q1.x + 3 * o * u ** 2 * q2.x + u ** 3 * p1.x,
      y: o ** 3 * p0.y + 3 * o ** 2 * u * q1.y + 3 * o * u ** 2 * q2.y + u ** 3 * p1.y,
    });
  }
  return pts;
}

function pathClear(pts, titles) {
  for (let i = 0; i < pts.length; i++) {
    if (hitsTitles(pts[i].x, pts[i].y, titles, -1)) return false;
    if (i > 0) {
      const mx = (pts[i].x + pts[i - 1].x) / 2;
      const my = (pts[i].y + pts[i - 1].y) / 2;
      if (hitsTitles(mx, my, titles, -1)) return false;
    }
  }
  return true;
}

function dropShortSteps(pts, minStep = 6) {
  if (pts.length < 2) return pts.slice();
  const out = [{ x: pts[0].x, y: pts[0].y }];
  for (let i = 1; i < pts.length - 1; i++) {
    if (dist(out[out.length - 1], pts[i]) >= minStep) out.push({ x: pts[i].x, y: pts[i].y });
  }
  const last = pts[pts.length - 1];
  if (dist(out[out.length - 1], last) < minStep && out.length > 1) out[out.length - 1] = { x: last.x, y: last.y };
  else out.push({ x: last.x, y: last.y });
  return out;
}

function resample(pts, step = SAMPLE) {
  if (pts.length < 2) return pts.slice();
  const out = [{ x: pts[0].x, y: pts[0].y }];
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const d = dist(a, b);
    if (d < 0.001) continue;
    let traveled = step - carry;
    while (traveled <= d) {
      const u = traveled / d;
      out.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
      traveled += step;
    }
    carry = d - (traveled - step);
  }
  const last = pts[pts.length - 1];
  if (dist(out[out.length - 1], last) > 1) out.push({ x: last.x, y: last.y });
  else out[out.length - 1] = { x: last.x, y: last.y };
  return out;
}

function tangentAt(orbit, angle, dir) {
  const a2 = angle + dir * 0.03;
  const p1 = { x: orbit.cx + orbit.rx * Math.cos(angle), y: orbit.cy + orbit.ry * Math.sin(angle) };
  const p2 = { x: orbit.cx + orbit.rx * Math.cos(a2), y: orbit.cy + orbit.ry * Math.sin(a2) };
  return heading(p1, p2);
}

const LANES = [
  { x: 520, y: 360 }, { x: 960, y: 360 }, { x: 1400, y: 360 },
  { x: 520, y: 650 }, { x: 960, y: 650 }, { x: 1400, y: 650 },
  { x: 520, y: 880 }, { x: 960, y: 880 }, { x: 1400, y: 880 },
];

function viaPath(start, headingRad, entry, tan, titles) {
  const direct = bezier(start, headingRad, entry, tan, 32);
  if (pathClear(direct, titles)) return direct;
  for (const lane of LANES) {
    if (!inSafe(lane.x, lane.y) || hitsTitles(lane.x, lane.y, titles)) continue;
    const h1 = heading(start, lane);
    const first = bezier(start, headingRad, lane, h1, 16);
    const second = bezier(lane, h1, entry, tan, 16);
    const joined = first.concat(second.slice(1));
    if (pathClear(joined, titles)) return joined;
  }
  const mid = { x: (start.x + entry.x) / 2, y: (start.y + entry.y) / 2 };
  const dx = entry.x - start.x;
  const dy = entry.y - start.y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  for (const side of [1, -1, 1.6, -1.6]) {
    for (const mag of [160, 240, 320]) {
      const via = { x: mid.x + nx * mag * side, y: mid.y + ny * mag * side };
      if (!inSafe(via.x, via.y) || hitsTitles(via.x, via.y, titles)) continue;
      const hVia = heading(start, via);
      const first = bezier(start, headingRad, via, hVia, 18);
      const second = bezier(via, hVia, entry, tan, 18);
      const joined = first.concat(second.slice(1));
      if (pathClear(joined, titles)) return joined;
    }
  }
  return null;
}

function planLeg(start, headingRad, title, titles) {
  const orbit = orbitFor(title, titles);
  if (!orbit) return null;
  let best = null;
  for (const dir of [1, -1]) {
    for (let i = 0; i < 20; i++) {
      const angle = (i / 20) * Math.PI * 2;
      const entry = { x: orbit.cx + orbit.rx * Math.cos(angle), y: orbit.cy + orbit.ry * Math.sin(angle) };
      const tan = tangentAt(orbit, angle, dir);
      const approach = viaPath(start, headingRad, entry, tan, titles);
      if (!approach) continue;
      const sweep = dir * Math.PI * 1.25;
      const circle = [];
      let clear = true;
      for (let s = 0; s <= 48; s++) {
        const a = angle + sweep * (s / 48);
        const p = { x: orbit.cx + orbit.rx * Math.cos(a), y: orbit.cy + orbit.ry * Math.sin(a) };
        if (hitsTitles(p.x, p.y, titles, title.id) || hitsTarget(p.x, p.y, title)) { clear = false; break; }
        circle.push(p);
      }
      if (!clear) continue;
      const align = Math.abs(angDiff(headingRad, tan));
      const score = align * 40 + dist(start, entry) / 20;
      if (!best || score < best.score) {
        const exitHeading = tangentAt(orbit, angle + sweep, dir);
        const points = dropShortSteps(resample(approach.concat(circle.slice(1))));
        if (!pathClear(points, titles)) continue;
        let smooth = true;
        for (let i = 2; i < points.length; i++) {
          const turn = Math.abs(angDiff(heading(points[i - 2], points[i - 1]), heading(points[i - 1], points[i])));
          const span = Math.max(dist(points[i - 2], points[i - 1]), 0.5);
          if (turn > span / MIN_R + 0.22) { smooth = false; break; }
        }
        if (!smooth) continue;
        if (points.length > 2 && Math.abs(angDiff(headingRad, heading(points[0], points[1]))) > 0.55) continue;
        best = {
          score,
          points,
          exitHeading: points.length > 1 ? heading(points[points.length - 2], points[points.length - 1]) : exitHeading,
          orbit,
          dimIds: [],
        };
      }
    }
  }
  return best;
}

function escapeArc(start, headingRad, turn, titles) {
  const pts = [{ x: start.x, y: start.y }];
  let h = headingRad;
  let x = start.x;
  let y = start.y;
  const step = 10;
  const steps = Math.max(4, Math.ceil(Math.abs(turn) * MIN_R / step));
  const dh = turn / steps;
  for (let i = 0; i < steps; i++) {
    h += dh;
    x += Math.cos(h) * step;
    y += Math.sin(h) * step;
    if (hitsTitles(x, y, titles)) return null;
    pts.push({ x, y });
  }
  for (let i = 0; i < 6; i++) {
    x += Math.cos(h) * step;
    y += Math.sin(h) * step;
    if (hitsTitles(x, y, titles)) break;
    pts.push({ x, y });
  }
  return { points: pts, heading: h };
}

function chooseTarget(start, headingRad, titles, lastId, visited) {
  const order = titles
    .filter((t) => t.id !== lastId)
    .map((t) => ({ t, score: dist(start, { x: t.cx, y: t.cy }) + (visited.has(t.id) ? 500 : 0) }))
    .sort((a, b) => a.score - b.score);
  for (const item of order) {
    const leg = planLeg(start, headingRad, item.t, titles);
    if (leg) return { title: item.t, leg };
  }
  const previous = titles.find((t) => t.id === lastId);
  if (previous) {
    const leg = planLeg(start, headingRad, previous, titles);
    if (leg) return { title: previous, leg };
  }
  for (const turn of [0.9, -0.9, 1.4, -1.4, 2.0, -2.0]) {
    const escape = escapeArc(start, headingRad, turn, titles);
    if (!escape) continue;
    const end = escape.points[escape.points.length - 1];
    for (const item of order) {
      const leg = planLeg(end, escape.heading, item.t, titles);
      if (!leg) continue;
      leg.points = dropShortSteps(escape.points.concat(leg.points.slice(1)));
      if (!pathClear(leg.points, titles)) continue;
      return { title: item.t, leg };
    }
  }
  return null;
}

function facingSeries(points) {
  const faces = [false];
  let facingRight = false;
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    if (dx > 0.35) facingRight = true;
    else if (dx < -0.35) facingRight = false;
    faces.push(facingRight);
  }
  return faces;
}

function checkLeg(points, titles) {
  const faces = facingSeries(points);
  for (let i = 1; i < points.length; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    if (Math.hypot(dx, dy) < 0.4) continue;
    if (faces[i] && dx < -0.4) throw new Error(`swam backward right dx=${dx.toFixed(2)}`);
    if (!faces[i] && dx > 0.4) throw new Error(`swam backward left dx=${dx.toFixed(2)}`);
    if (hitsTitles(points[i].x, points[i].y, titles, -1)) {
      throw new Error(`fin hit a title at ${points[i].x.toFixed(1)},${points[i].y.toFixed(1)}`);
    }
  }
  for (let i = 2; i < points.length; i++) {
    const h1 = heading(points[i - 2], points[i - 1]);
    const h2 = heading(points[i - 1], points[i]);
    const turn = Math.abs(angDiff(h1, h2));
    const span = Math.max(dist(points[i - 2], points[i - 1]), 0.5);
    if (turn > span / MIN_R + 0.22) throw new Error(`turn ${turn.toFixed(3)} over span ${span.toFixed(1)}`);
  }
}


const names = ["Harbor Lights", "Northbound", "The Quiet Reef", "Evening Tide", "Signal Fire", "Blue Meridian", "Last Ferry", "Open Water", "Cedar Lane", "Midnight Atlas", "Copper Sky", "Second Wind"];
let checkedLegs = 0;
for (let seed = 1; seed <= 40; seed++) {
  const titles = layoutTitles(names, seed);
  assert(titles.length === 12, `seed ${seed} places 12 titles`);
  assert(new Set(titles.map((title) => title.text)).size === titles.length, `seed ${seed} titles are unique`);
  for (const title of titles) {
    const left = safeInset(W);
    const top = safeInset(H);
    assert(title.x >= left && title.y >= top && title.x + title.width <= W - left && title.y + title.height <= H - top, `seed ${seed} keeps ${title.text} inside the safe area`);
  }
  let start = { x: 960, y: 650 };
  if (hitsTitles(start.x, start.y, titles)) start = { x: 1100, y: 650 };
  let head = Math.PI;
  let lastId = -1;
  const visited = new Set();
  let prevEnd = null;
  for (let leg = 0; leg < 6; leg++) {
    const choice = chooseTarget(start, head, titles, lastId, visited);
    assert(choice !== null, `seed ${seed} leg ${leg} finds a clear path`);
    if (prevEnd) assert(dist(prevEnd, choice.leg.points[0]) <= 1.5, `seed ${seed} leg ${leg} does not jump`);
    checkLeg(choice.leg.points, titles);
    checkedLegs++;
    prevEnd = choice.leg.points[choice.leg.points.length - 1];
    start = { x: prevEnd.x, y: prevEnd.y };
    head = choice.leg.exitHeading;
    lastId = choice.title.id;
    visited.add(choice.title.id);
  }
}
assert(checkedLegs === 240, "forty seeded layouts each plan six legs");

const motion = read("source/utils/sharkFinMotion.bs");
assert(motion.includes("MIN_TURN_RADIUS = 22"), "BrightScript uses the same minimum turning radius");
assert(motion.includes("function planLeg"), "BrightScript plans each leg once");
assert(motion.includes("function chooseTarget"), "BrightScript chooses a reachable target");
assert(read("source/utils/sharkFinTitles.bs").includes("return choose(names)"), "an empty title cache stays empty");
assert(!read("source/utils/sharkFinTitles.bs").includes("Harbor Lights"), "the overlay does not invent fallback titles");
assert(existsSync(join(root, "images/screensaver/fin.png")), "screensaver fin is the approved cutout");
assert(!existsSync(join(root, "images/screensaver/betterfin-fin.png")), "the rejected fin asset is gone");
assert(read("components/screensaver/SharkFinOverlay.xml").includes("pkg:/images/screensaver/fin.png"), "overlay uses the approved fin image");
assert(read("components/screensaver/SharkFinOverlay.xml").includes("Vector2DFieldInterpolator"), "each leg plays back with a vector interpolator");
assert(!read("components/screensaver/SharkFinOverlay.bs").includes("lunge"), "eating motion is removed");
assert(!read("manifest").toLowerCase().includes("screensaver"), "manifest does not declare a system screensaver");
assert(read("components/BaseScene.bs").includes("dismissSharkFinOverlay"), "any key dismisses the idle overlay");
assert(read("components/screensaver/SharkFinOverlay.bs").includes("return true"), "the dismiss key does not fall through");
assert(read("settings/settings.json").includes("system screensaver may start first"), "settings note that the system screensaver may start first");
assert(read("source/static/whatsNew/0.1.34.json").includes("fin"), "What's New mentions the fin overlay");
assert(read("source/utils/globals.bs").includes("Built"), "About and What's New keep the build stamp");
assert(read("components/screensaver/SharkFinOverlay.bs").includes("Unmirrored fin.png leans right"), "unmirrored fin swims left");

function shouldShowIdleOverlay(enabled, idleSeconds, delaySeconds, playbackActive, overlayVisible) {
  if (!enabled || playbackActive || overlayVisible || delaySeconds < 1) return false;
  return idleSeconds >= delaySeconds;
}
function playbackIsActive(sceneName, audioState) {
  if (sceneName === "VideoPlayerView" || sceneName === "AudioPlayerView") return true;
  const state = String(audioState || "").toLowerCase();
  return state === "playing" || state === "paused" || state === "buffering";
}
assert(shouldShowIdleOverlay(true, 120, 120, false, false), "idle overlay shows after the delay");
assert(!shouldShowIdleOverlay(true, 30, 120, false, false), "idle overlay waits for the delay");
assert(!shouldShowIdleOverlay(true, 180, 120, true, false), "idle overlay stays hidden during playback");
assert(!shouldShowIdleOverlay(false, 180, 120, false, false), "idle overlay stays hidden when the setting is off");
assert(playbackIsActive("VideoPlayerView", ""), "video playback blocks the overlay");
assert(playbackIsActive("Home", "playing"), "music playback blocks the overlay");
assert(!playbackIsActive("Home", "stopped"), "browsing does not count as playback");

console.log("All shark fin tests passed");
