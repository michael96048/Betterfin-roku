#!/usr/bin/env node
/**
 * Resample the shared screensaver routes with a closed Catmull-Rom spline
 * and precompute facing and narrowing keyframes.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = join(root, "scripts/screensaverRoutes.source.json");
const OUT = join(root, "source/static/screensaverRoutes.json");
const OUT_HZ = 20;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (
    2 * p1
    + (-p0 + p2) * t
    + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2
    + (-p0 + 3 * p1 - 3 * p2 + p3) * t3
  );
}

function resample(waypoints, sourceHz, outHz) {
  const n = waypoints.length;
  const duration = n / sourceHz;
  const count = Math.max(8, Math.round(duration * outHz));
  const points = [];
  for (let i = 0; i < count; i++) {
    const u = (i / count) * n;
    const i1 = Math.floor(u) % n;
    const t = u - Math.floor(u);
    const p0 = waypoints[(i1 - 1 + n) % n];
    const p1 = waypoints[i1];
    const p2 = waypoints[(i1 + 1) % n];
    const p3 = waypoints[(i1 + 2) % n];
    points.push([
      Math.round(catmull(p0[0], p1[0], p2[0], p3[0], t)),
      Math.round(catmull(p0[1], p1[1], p2[1], p3[1], t)),
    ]);
  }
  return points;
}

function keyframes(points, floor) {
  const n = points.length;
  const vx = [];
  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const next = points[(i + 1) % n];
    vx.push((next[0] - prev[0]) / 2);
  }
  const smooth = vx.map((_, i) => {
    let sum = 0;
    let weight = 0;
    for (let k = -3; k <= 3; k++) {
      const w = 4 - Math.abs(k);
      sum += vx[(i + k + n) % n] * w;
      weight += w;
    }
    return sum / weight;
  });
    const facing = [];
    const narrow = [];
    let scaleX = smooth[0] > 0 ? -1 : 1;
    for (let i = 0; i < n; i++) {
      const prev = points[(i - 1 + n) % n];
      const next = points[(i + 1) % n];
      const speed = Math.hypot(next[0] - prev[0], next[1] - prev[1]) / 2 || 1;
      if (smooth[i] > 0.35) scaleX = -1;
      else if (smooth[i] < -0.35) scaleX = 1;
      facing.push(scaleX);
    const portion = Math.min(1, Math.abs(smooth[i]) / speed);
    narrow.push(Math.round((floor + (1 - floor) * portion) * 100) / 100);
  }
  return { facing, narrow };
}

function main() {
  const source = JSON.parse(readFileSync(SOURCE, "utf8"));
  const layouts = source.layouts.map((layout) => {
    const points = resample(layout.waypoints, layout.sampleHz, OUT_HZ);
    const keys = keyframes(points, source.fin.narrowFloor);
    return {
      id: layout.id,
      name: layout.name,
      durationMs: layout.durationMs,
      sampleHz: OUT_HZ,
      slots: layout.slots,
      targets: layout.targets,
      visits: layout.visits,
      points,
      facing: keys.facing,
      narrow: keys.narrow,
    };
  });
  const packed = {
    canvas: source.canvas,
    safeArea: source.safeArea,
    fin: source.fin,
    playbackRate: source.playbackRate,
    sampleHz: OUT_HZ,
    layouts,
  };
  writeFileSync(OUT, `${JSON.stringify(packed)}\n`);
  console.log(`Packed ${layouts.length} layouts at ${OUT_HZ} Hz`);
}

main();
