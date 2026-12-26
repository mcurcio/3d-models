#!/usr/bin/env node
/**
 * Proves a print-in-place STL has no fused parts: splits the mesh into its separate bodies
 * (triangles joined through shared vertices) and measures the exact smallest distance
 * between every pair of bodies (triangle to triangle, including any interpenetration as 0).
 * Exits 1 if fewer than --bodies bodies are found or any pair is closer than --min, less
 * --tolerance for the vertex drift JSCAD booleans leave (a few 1e-4 mm).
 *
 * Usage: node scripts/check-clearance.mjs <file.stl> [--min=0.25] [--bodies=2] [--tolerance=0.001]
 */
import { readBinaryStl } from './stl-io.mjs';

const args = process.argv.slice(2);
const file = args.find((a) => !a.startsWith('--'));
const option = (name, fallback) => Number(args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1] ?? fallback);
const minGap = option('min', 0.25);
const minBodies = option('bodies', 2);
const tolerance = option('tolerance', 0.001);
/** Pairs further apart than this are only reported as "> SEARCH". */
const SEARCH = 2;

if (!file) {
  console.error('Usage: node scripts/check-clearance.mjs <file.stl> [--min=0.25] [--bodies=2] [--tolerance=0.001]');
  process.exit(1);
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const scale = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dist = (a, b) => Math.hypot(...sub(a, b));
const clamp01 = (t) => Math.max(0, Math.min(1, t));

/** Closest point on triangle abc to p (Ericson, Real-Time Collision Detection 5.1.5). */
function closestOnTriangle(p, a, b, c) {
  const ab = sub(b, a);
  const ac = sub(c, a);
  const ap = sub(p, a);
  const d1 = dot(ab, ap);
  const d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return a;
  const bp = sub(p, b);
  const d3 = dot(ab, bp);
  const d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return b;
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return add(a, scale(ab, d1 / (d1 - d3)));
  const cp = sub(p, c);
  const d5 = dot(ab, cp);
  const d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return c;
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return add(a, scale(ac, d2 / (d2 - d6)));
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return add(b, scale(sub(c, b), (d4 - d3) / (d4 - d3 + (d5 - d6))));
  const denom = 1 / (va + vb + vc);
  return add(a, add(scale(ab, vb * denom), scale(ac, vc * denom)));
}

/** Closest points [on p1q1, on p2q2] of two segments (Ericson 5.1.9). */
function closestOnSegments(p1, q1, p2, q2) {
  const d1 = sub(q1, p1);
  const d2 = sub(q2, p2);
  const r = sub(p1, p2);
  const a = dot(d1, d1);
  const e = dot(d2, d2);
  const f = dot(d2, r);
  let s;
  let t;
  if (a <= 1e-12 && e <= 1e-12) return [p1, p2];
  if (a <= 1e-12) {
    s = 0;
    t = clamp01(f / e);
  } else {
    const c = dot(d1, r);
    if (e <= 1e-12) {
      t = 0;
      s = clamp01(-c / a);
    } else {
      const b = dot(d1, d2);
      const denom = a * e - b * b;
      s = denom > 1e-12 ? clamp01((b * f - c * e) / denom) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = clamp01(-c / a);
      } else if (t > 1) {
        t = 1;
        s = clamp01((b - c) / a);
      }
    }
  }
  return [add(p1, scale(d1, s)), add(p2, scale(d2, t))];
}

/** True if segment pq crosses triangle abc (Moller-Trumbore). */
function segmentHitsTriangle(p, q, a, b, c) {
  const dir = sub(q, p);
  const e1 = sub(b, a);
  const e2 = sub(c, a);
  const h = cross(dir, e2);
  const det = dot(e1, h);
  if (Math.abs(det) < 1e-12) return false;
  const inv = 1 / det;
  const s = sub(p, a);
  const u = inv * dot(s, h);
  if (u < 0 || u > 1) return false;
  const qv = cross(s, e1);
  const v = inv * dot(dir, qv);
  if (v < 0 || u + v > 1) return false;
  const t = inv * dot(e2, qv);
  return t >= 0 && t <= 1;
}

/** Closest pair of points [on t1, on t2] of two triangles; null if they cross. */
function closestOnTriangles(t1, t2) {
  const edges = (t) => [[t[0], t[1]], [t[1], t[2]], [t[2], t[0]]];
  for (const [p, q] of edges(t1)) if (segmentHitsTriangle(p, q, ...t2)) return null;
  for (const [p, q] of edges(t2)) if (segmentHitsTriangle(p, q, ...t1)) return null;
  const pairs = [
    ...t1.map((p) => [p, closestOnTriangle(p, ...t2)]),
    ...t2.map((p) => [closestOnTriangle(p, ...t1), p]),
    ...edges(t1).flatMap(([p1, q1]) => edges(t2).map(([p2, q2]) => closestOnSegments(p1, q1, p2, q2))),
  ];
  return pairs.reduce((best, pair) => (dist(...pair) < dist(...best) ? pair : best));
}

/** Bodies: triangles joined through shared vertices (same 1e-5 mm weld as inspect-stl). */
function splitBodies(triangles) {
  const key = (v) => v.map((n) => Math.round(n * 1e5)).join(',');
  const parent = new Map();
  const find = (k) => {
    let root = k;
    while (parent.get(root) !== root) root = parent.get(root);
    parent.set(k, root);
    return root;
  };
  for (const tri of triangles) {
    const keys = tri.map(key);
    for (const k of keys) if (!parent.has(k)) parent.set(k, k);
    for (const k of keys.slice(1)) parent.set(find(k), find(keys[0]));
  }
  const bodies = new Map();
  for (const tri of triangles) {
    const root = find(key(tri[0]));
    if (!bodies.has(root)) bodies.set(root, []);
    bodies.get(root).push(tri);
  }
  return [...bodies.values()].sort((a, b) => b.length - a.length);
}

const bounds = (tri) => [0, 1, 2].map((i) => [Math.min(...tri.map((v) => v[i])), Math.max(...tri.map((v) => v[i]))]);

/** Smallest distance between two bodies (exact for distances up to SEARCH) and the closest pair of points. */
function bodyDistance(a, b) {
  const cell = SEARCH;
  const grid = new Map();
  const cellsOf = (box, pad) => {
    const lo = box.map(([min]) => Math.floor((min - pad) / cell));
    const hi = box.map(([, max]) => Math.floor((max + pad) / cell));
    const out = [];
    for (let x = lo[0]; x <= hi[0]; x += 1) for (let y = lo[1]; y <= hi[1]; y += 1) for (let z = lo[2]; z <= hi[2]; z += 1) out.push(`${x},${y},${z}`);
    return out;
  };
  b.forEach((tri, i) => {
    for (const c of cellsOf(bounds(tri), 0)) {
      if (!grid.has(c)) grid.set(c, []);
      grid.get(c).push(i);
    }
  });
  let best = Infinity;
  let where = null;
  const seen = new Int32Array(b.length).fill(-1);
  a.forEach((tri, i) => {
    for (const c of cellsOf(bounds(tri), SEARCH)) {
      for (const j of grid.get(c) ?? []) {
        if (seen[j] === i) continue;
        seen[j] = i;
        const pair = closestOnTriangles(tri, b[j]);
        const d = pair ? dist(...pair) : 0;
        if (d < best) {
          best = d;
          where = pair ?? [tri[0], tri[0]];
        }
      }
    }
  });
  return { distance: best, where };
}

const bodies = splitBodies(readBinaryStl(file));
console.log(`file=${file}`);
console.log(`required gap=${minGap} mm (tolerance ${tolerance} mm)`);
console.log(`bodies=${bodies.length} (triangles: ${bodies.map((b) => b.length).join(', ')})`);
let ok = bodies.length >= minBodies;
if (!ok) console.log(`FAIL: expected at least ${minBodies} separate bodies`);
for (let i = 0; i < bodies.length; i += 1) {
  for (let j = i + 1; j < bodies.length; j += 1) {
    const { distance, where } = bodyDistance(bodies[i], bodies[j]);
    const shown = Number.isFinite(distance) ? distance.toFixed(4) : `> ${SEARCH}`;
    const point = (v) => `(${v.map((n) => n.toFixed(3)).join(', ')})`;
    const at = where ? ` between ${point(where[0])} and ${point(where[1])}` : '';
    const pass = distance >= minGap - tolerance;
    if (!pass) ok = false;
    console.log(`body ${i} - body ${j}: min gap ${shown} mm${at} ${pass ? 'ok' : `FAIL (< ${minGap})`}`);
  }
}
process.exit(ok ? 0 : 1);
