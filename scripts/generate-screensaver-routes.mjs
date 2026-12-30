#!/usr/bin/env node
/**
 * Build-time screensaver routes.
 * Water-plane y is stretched so each target orbit is a circle. Consecutive
 * circles are joined by common tangents, like a belt around pulleys.
 */
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(root, "source/static/screensaverRoutes.json");

const W = 1920;
const H = 1080;
const SAFE_X = 96;
const SAFE_Y = 54;
const HORIZON = 145;
const STRETCH = 2;
const MIN_R = 56;
const FIN_MARGIN = 12;
const SAMPLE = 8;
const HEADING_JUMP = 0.18;
const CIRCLE_SECONDS = 5.5;
const CROSS_MIN = 3;
const CROSS_MAX = 5;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function dist(a, b) { return Math.hypot(b.x - a.x, b.y - a.y); }
function headingOf(a, b) { return Math.atan2(b.y - a.y, b.x - a.x); }
function angDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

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
  return box.x >= SAFE_X && box.y >= SAFE_Y && box.x + box.width <= W - SAFE_X && box.y + box.height <= H - SAFE_Y;
}

function slotMetrics(y, over = {}) {
  const depth = clamp((y - HORIZON) / (H - HORIZON), 0, 1);
  const size = over.size ?? Math.round(26 + depth * 20);
  const maxChars = over.maxChars ?? (size < 30 ? 12 : size < 38 ? 11 : 10);
  const lines = over.lines ?? 2;
  const width = Math.min(220, Math.round(maxChars * size * 0.56));
  const height = Math.round(size * 1.15 * lines);
  return { size, maxChars, lines, width, height };
}

function makeSlots(defs) {
  return defs.map((def, id) => {
    const metrics = slotMetrics(def.y, def);
    const label = def.target ? 34 : 0;
    return {
      id,
      x: def.x,
      y: def.y,
      target: !!def.target,
      size: metrics.size,
      maxChars: metrics.maxChars,
      lines: metrics.lines,
      w: metrics.width,
      h: metrics.height + label,
      label,
    };
  });
}

function slotBox(slot) {
  const topExtra = slot.label;
  return {
    x: slot.x - slot.w / 2,
    y: slot.y - slot.h / 2 - topExtra * 0.15,
    width: slot.w,
    height: slot.h,
  };
}

function inflate(slot, extra) {
  const box = slotBox(slot);
  return { x: box.x - extra, y: box.y - extra, width: box.width + extra * 2, height: box.height + extra * 2 };
}

function hitsSlots(x, y, slots) {
  if (!inSafe(x, y)) return true;
  const box = finBox(x, y);
  for (const slot of slots) {
    if (overlaps(box, inflate(slot, FIN_MARGIN))) return true;
  }
  return false;
}

function pathHits(points, slots) {
  for (let i = 0; i < points.length; i++) {
    if (hitsSlots(points[i].x, points[i].y, slots)) return true;
    if (i > 0) {
      const mx = (points[i].x + points[i - 1].x) / 2;
      const my = (points[i].y + points[i - 1].y) / 2;
      if (hitsSlots(mx, my, slots)) return true;
    }
  }
  return false;
}

function toWater(p) { return { x: p.x, y: p.y * STRETCH }; }
function toScreen(p) { return { x: p.x, y: p.y / STRETCH }; }

function circlePoint(circle, phi) {
  return toScreen({
    x: circle.cx + circle.r * Math.cos(phi),
    y: circle.cy * STRETCH + circle.r * Math.sin(phi),
  });
}

function circleTravelHeading(circle, phi, dir) {
  const a = circlePoint(circle, phi);
  const b = circlePoint(circle, phi + dir * 0.01);
  return headingOf(a, b);
}

function circleFor(slot, slots) {
  const fin = finSize(slot.y);
  const box = slotBox(slot);
  const needRx = box.width / 2 + fin.w / 2 + 18;
  const needRy = Math.max(box.height / 2 + fin.h * 0.98 + 16, box.height / 2 + 28);
  let r = Math.max(needRx, needRy * STRETCH, MIN_R * STRETCH * STRETCH);
  for (let step = 0; step < 40; step++) {
    const circle = { cx: slot.x, cy: slot.y + 8, r, slot: slot.id };
    let clear = true;
    let prev = circlePoint(circle, 0);
    for (let i = 1; i <= 180; i++) {
      const p = circlePoint(circle, (i / 180) * Math.PI * 2);
      if (hitsSlots(p.x, p.y, slots) || hitsSlots((prev.x + p.x) / 2, (prev.y + p.y) / 2, slots)) {
        clear = false;
        break;
      }
      prev = p;
    }
    const aspect = STRETCH;
    const screenMinR = (r / STRETCH) * (r / STRETCH) / r;
    if (clear && aspect >= 1.6 && aspect <= 2.2 && screenMinR >= MIN_R) return circle;
    r *= 1.025;
  }
  return null;
}

function tangentCandidates(a, b, internal) {
  const aw = toWater({ x: a.cx, y: a.cy });
  const bw = toWater({ x: b.cx, y: b.cy });
  const dx = bw.x - aw.x;
  const dy = bw.y - aw.y;
  const d = Math.hypot(dx, dy);
  if (d < 1) return [];
  const ux = dx / d;
  const uy = dy / d;
  const out = [];
  if (!internal) {
    const c = (a.r - b.r) / d;
    if (Math.abs(c) > 1) return [];
    const s = Math.sqrt(Math.max(0, 1 - c * c));
    for (const sign of [1, -1]) {
      const nx = ux * c - uy * s * sign;
      const ny = uy * c + ux * s * sign;
      out.push({
        p1: { x: aw.x + a.r * nx, y: aw.y + a.r * ny },
        p2: { x: bw.x + b.r * nx, y: bw.y + b.r * ny },
      });
    }
  } else {
    const c = (a.r + b.r) / d;
    if (c > 1) return [];
    const s = Math.sqrt(Math.max(0, 1 - c * c));
    for (const sign of [1, -1]) {
      const nx = ux * c - uy * s * sign;
      const ny = uy * c + ux * s * sign;
      out.push({
        p1: { x: aw.x + a.r * nx, y: aw.y + a.r * ny },
        p2: { x: bw.x - b.r * nx, y: bw.y - b.r * ny },
      });
    }
  }
  return out;
}

function chooseTangent(a, b, dirA, dirB) {
  const internal = dirA !== dirB;
  const candidates = tangentCandidates(a, b, internal);
  let best = null;
  for (const candidate of candidates) {
    const p1 = toScreen(candidate.p1);
    const p2 = toScreen(candidate.p2);
    if (dist(p1, p2) < 8) continue;
    const travel = headingOf(p1, p2);
    const phi1 = Math.atan2(candidate.p1.y - a.cy * STRETCH, candidate.p1.x - a.cx);
    const phi2 = Math.atan2(candidate.p2.y - b.cy * STRETCH, candidate.p2.x - b.cx);
    const h1 = circleTravelHeading(a, phi1, dirA);
    const h2 = circleTravelHeading(b, phi2, dirB);
    const err = Math.abs(angDiff(h1, travel)) + Math.abs(angDiff(travel, h2));
    if (err > 0.12) continue;
    if (!best || err < best.err) best = { p1, p2, phi1, phi2, err, length: dist(p1, p2) };
  }
  return best;
}

function sampleArc(circle, phi0, phi1, dir) {
  let delta = phi1 - phi0;
  if (dir > 0) while (delta <= 1e-6) delta += Math.PI * 2;
  else while (delta >= -1e-6) delta -= Math.PI * 2;
  const radius = (circle.r + circle.r / STRETCH) / 2;
  const steps = Math.max(8, Math.round(Math.abs(delta) * radius / SAMPLE));
  const pts = [];
  for (let i = 0; i <= steps; i++) pts.push(circlePoint(circle, phi0 + delta * (i / steps)));
  return pts;
}

function sampleLine(a, b) {
  const span = dist(a, b);
  const steps = Math.max(2, Math.round(span / SAMPLE));
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    pts.push({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
  }
  return pts;
}

function append(dst, src) {
  for (let i = dst.length ? 1 : 0; i < src.length; i++) dst.push(src[i]);
  return dst;
}

function resample(points, step = SAMPLE) {
  if (points.length < 2) return points.slice();
  const out = [{ x: points[0].x, y: points[0].y }];
  let carry = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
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
  const last = points[points.length - 1];
  if (dist(out[out.length - 1], last) > 1) out.push({ x: last.x, y: last.y });
  else out[out.length - 1] = { x: last.x, y: last.y };
  return out;
}

function roundJoins(points) {
  if (points.length < 5) return points;
  const out = points.map((p) => ({ x: p.x, y: p.y }));
  for (let pass = 0; pass < 2; pass++) {
    const next = out.map((p) => ({ x: p.x, y: p.y }));
    for (let i = 1; i < out.length - 1; i++) {
      const turn = Math.abs(angDiff(headingOf(out[i - 1], out[i]), headingOf(out[i], out[i + 1])));
      if (turn < 0.012) continue;
      next[i] = {
        x: out[i - 1].x * 0.18 + out[i].x * 0.64 + out[i + 1].x * 0.18,
        y: out[i - 1].y * 0.18 + out[i].y * 0.64 + out[i + 1].y * 0.18,
      };
    }
    for (let i = 0; i < out.length; i++) out[i] = next[i];
  }
  return out;
}

function inspectPath(points, closed = false) {
  let pts = points;
  if (closed) {
    pts = points.slice();
    if (dist(pts[0], pts[pts.length - 1]) < 1.5) pts.pop();
    pts = pts.concat([pts[0], pts[1]]);
  }
  for (let i = 2; i < pts.length; i++) {
    const h0 = headingOf(pts[i - 2], pts[i - 1]);
    const h1 = headingOf(pts[i - 1], pts[i]);
    const turn = Math.abs(angDiff(h0, h1));
    const span = Math.max(dist(pts[i - 2], pts[i - 1]), 0.5);
    if (turn > HEADING_JUMP && turn > span / MIN_R + 0.08) return { ok: false, reason: "heading-jump", i, turn };
    if (turn / span > 1 / MIN_R + 0.006) return { ok: false, reason: "curvature", i, turn, span };
  }
  if (closed) {
    const jump = Math.abs(angDiff(headingOf(points[points.length - 2], points[points.length - 1]), headingOf(points[0], points[1])));
    if (jump > HEADING_JUMP) return { ok: false, reason: "close-heading", jump };
  }
  return { ok: true };
}

function buildLoop(circles, dirs) {
  const n = circles.length;
  const tangents = [];
  for (let i = 0; i < n; i++) {
    const tangent = chooseTangent(circles[i], circles[(i + 1) % n], dirs[i], dirs[(i + 1) % n]);
    if (!tangent) return { ok: false, reason: `no tangent ${i}` };
    tangents.push(tangent);
  }

  const points = [];
  const legs = [];
  for (let i = 0; i < n; i++) {
    const prev = tangents[(i - 1 + n) % n];
    const next = tangents[i];
    const circle = circles[i];
    const dir = dirs[i];
    const entry = prev.phi2;
    const exit = next.phi1;
    const circleStart = points.length ? points.length - 1 : 0;
    append(points, sampleArc(circle, entry, entry + dir * Math.PI * 2, dir));
    append(points, sampleArc(circle, entry, exit, dir));
    const circleEnd = points.length - 1;
    append(points, sampleLine(next.p1, next.p2));
    legs.push({
      target: circle.slot,
      circleStart,
      circleEnd,
      crossEnd: points.length - 1,
    });
  }
  return { ok: true, points, legs, tangents };
}

function pathLength(points, start, end) {
  let sum = 0;
  for (let i = start + 1; i <= end; i++) sum += dist(points[i - 1], points[i]);
  return sum;
}

function planLoop(slots, order, dirs) {
  const circles = order.map((id) => circleFor(slots[id], slots));
  if (circles.some((circle) => !circle)) return { ok: false, reason: "orbit" };
  const built = buildLoop(circles, dirs);
  if (!built.ok) return built;
  const rounded = roundJoins(built.points);
  const points = [];
  const legs = [];
  for (const leg of built.legs) {
    const circlePts = resample(rounded.slice(leg.circleStart, leg.circleEnd + 1), SAMPLE);
    const crossPts = resample(rounded.slice(leg.circleEnd, leg.crossEnd + 1), SAMPLE);
    const circleStart = points.length ? points.length - 1 : 0;
    append(points, circlePts);
    const circleEnd = points.length - 1;
    append(points, crossPts);
    legs.push({ target: leg.target, circleStart, circleEnd, crossEnd: points.length - 1 });
  }
  if (points.length > 2 && dist(points[0], points[points.length - 1]) < 1.5) points.pop();
  if (pathHits(points, slots)) return { ok: false, reason: "clearance" };
  const smooth = inspectPath(points, true);
  if (!smooth.ok) return smooth;

  const timed = [];
  for (let i = 0; i < legs.length; i++) {
    const leg = legs[i];
    const circleLen = pathLength(points, leg.circleStart, leg.circleEnd);
    const crossEnd = i + 1 < legs.length ? legs[i + 1].circleStart : points.length - 1;
    const crossLen = pathLength(points, leg.circleEnd, crossEnd) + (i + 1 === legs.length ? dist(points[points.length - 1], points[0]) : 0);
    const circleSeconds = CIRCLE_SECONDS;
    const speed = circleLen / circleSeconds;
    const crossSeconds = crossLen / speed;
    if (crossSeconds < 0.4 || crossSeconds > 8) {
      return { ok: false, reason: `cross-time ${crossSeconds.toFixed(2)}` };
    }
    timed.push({
      target: leg.target,
      circleStart: leg.circleStart,
      circleEnd: leg.circleEnd,
      crossEnd,
      circleSeconds: +circleSeconds.toFixed(2),
      crossSeconds: +crossSeconds.toFixed(2),
    });
  }

  return {
    ok: true,
    points: points.map((p) => [Math.round(p.x), Math.round(p.y)]),
    legs: timed,
    circles: circles.map((circle) => ({
      slot: circle.slot,
      cx: circle.cx,
      cy: +circle.cy.toFixed(1),
      rx: +circle.r.toFixed(1),
      ry: +(circle.r / STRETCH).toFixed(1),
    })),
  };
}

function nearestIndex(points, target) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < points.length; i++) {
    const d = dist(points[i], target);
    if (d < bestD) { bestD = d; best = i; }
  }
  return best;
}

function permutations(items) {
  if (items.length <= 1) return [items];
  const out = [];
  for (let i = 0; i < items.length; i++) {
    const rest = items.slice(0, i).concat(items.slice(i + 1));
    for (const perm of permutations(rest)) out.push([items[i], ...perm]);
  }
  return out;
}

function directionSets(count) {
  const out = [];
  const total = 1 << count;
  for (let mask = 0; mask < total; mask++) {
    const dirs = [];
    for (let i = 0; i < count; i++) dirs.push((mask & (1 << i)) ? 1 : -1);
    out.push(dirs);
  }
  return out;
}

const LAYOUTS = [
  {
    name: "poster",
    slots: [
      { x: 640, y: 440, target: true }, { x: 1280, y: 440, target: true },
      { x: 640, y: 800, target: true }, { x: 1280, y: 800, target: true },
      { x: 170, y: 165, maxChars: 7, lines: 1 }, { x: 340, y: 158, maxChars: 7, lines: 1 },
      { x: 1580, y: 158, maxChars: 7, lines: 1 }, { x: 1750, y: 165, maxChars: 7, lines: 1 },
      { x: 170, y: 240, maxChars: 7, lines: 1 }, { x: 1750, y: 240, maxChars: 7, lines: 1 },
    ],
  },
  {
    name: "wide",
    slots: [
      { x: 640, y: 440, target: true }, { x: 1280, y: 440, target: true },
      { x: 640, y: 800, target: true }, { x: 1280, y: 800, target: true },
      { x: 174, y: 165, maxChars: 7, lines: 1 }, { x: 344, y: 158, maxChars: 7, lines: 1 },
      { x: 1576, y: 158, maxChars: 7, lines: 1 }, { x: 1746, y: 165, maxChars: 7, lines: 1 },
      { x: 174, y: 240, maxChars: 7, lines: 1 }, { x: 1746, y: 240, maxChars: 7, lines: 1 },
    ],
  },
  {
    name: "drift",
    slots: [
      { x: 640, y: 440, target: true }, { x: 1280, y: 440, target: true },
      { x: 640, y: 800, target: true }, { x: 1280, y: 800, target: true },
      { x: 166, y: 165, maxChars: 7, lines: 1 }, { x: 336, y: 158, maxChars: 7, lines: 1 },
      { x: 1584, y: 158, maxChars: 7, lines: 1 }, { x: 1754, y: 165, maxChars: 7, lines: 1 },
      { x: 166, y: 240, maxChars: 7, lines: 1 }, { x: 1754, y: 240, maxChars: 7, lines: 1 },
    ],
  },
  {
    name: "near",
    slots: [
      { x: 640, y: 440, target: true }, { x: 1280, y: 440, target: true },
      { x: 640, y: 800, target: true }, { x: 1280, y: 800, target: true },
      { x: 172, y: 165, maxChars: 7, lines: 1 }, { x: 342, y: 158, maxChars: 7, lines: 1 },
      { x: 1578, y: 158, maxChars: 7, lines: 1 }, { x: 1748, y: 165, maxChars: 7, lines: 1 },
      { x: 172, y: 240, maxChars: 7, lines: 1 }, { x: 1748, y: 240, maxChars: 7, lines: 1 },
    ],
  },
];

function planLayout(layout) {
  const slots = makeSlots(layout.slots);
  if (slots.length < 10 || slots.length > 12) throw new Error(`${layout.name} needs 10-12 slots`);
  const targets = slots.filter((slot) => slot.target).map((slot) => slot.id);
  if (targets.length < 4 || targets.length > 6) throw new Error(`${layout.name} needs 4-6 targets`);

  let best = null;
  let tried = 0;
  for (const order of permutations(targets)) {
    // Keep the loop from immediately reversing across the same pair twice.
    for (const dirs of directionSets(order.length)) {
      tried++;
      const planned = planLoop(slots, order, dirs);
      if (!planned.ok) continue;
      const length = planned.points.reduce((sum, p, i) => (i ? sum + dist({ x: planned.points[i - 1][0], y: planned.points[i - 1][1] }, { x: p[0], y: p[1] }) : 0), 0);
      if (!best || length < best.length) best = { ...planned, order, dirs, length };
    }
  }
  if (!best) throw new Error(`${layout.name} found no pulley loop after ${tried} tries`);
  return {
    name: layout.name,
    slots: slots.map((slot) => ({
      x: slot.x, y: slot.y, size: slot.size, maxChars: slot.maxChars, lines: slot.lines,
      w: slot.w, h: slot.h, target: slot.target,
    })),
    order: best.order,
    dirs: best.dirs,
    circles: best.circles,
    legs: best.legs,
    points: best.points,
  };
}

function main() {
  const layouts = [];
  for (const layout of LAYOUTS) {
    process.stdout.write(`Planning ${layout.name}... `);
    const planned = planLayout(layout);
    console.log(`${planned.points.length} waypoints, order ${planned.order.join(">")}`);
    layouts.push(planned);
  }
  writeFileSync(OUT, `${JSON.stringify({ stretch: STRETCH, minTurnRadius: MIN_R, layouts })}\n`);
  console.log(`Wrote ${OUT}`);
}

main();
