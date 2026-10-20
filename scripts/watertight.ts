/**
 * Watertight STL export.
 *
 * JSCAD's CSG leaves hairline cracks (well under 1 µm) where one face's edge passes
 * through another's vertex without sharing it, and @jscad/stl-serializer's own
 * T-junction pass misses them because the vertex is a fraction of a micrometre off
 * the edge rather than exactly on it. Slicers count every such edge as open and
 * report the mesh as broken. This module closes them:
 *
 *   1. triangulate (JSCAD generalize), 2. weld vertices closer than WELD_TOLERANCE,
 *   3. split any triangle whose open edge has another vertex lying on it,
 *   4. write a binary STL from the shared vertex list.
 *
 * Every vertex moves by at most WELD_TOLERANCE, far below any printable feature.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';

// JSCAD's index.d.ts re-exports a default that generalize.d.ts doesn't declare; the
// runtime value is the function, so type it as the declared named export.
type Generalize = typeof import('@jscad/modeling/src/operations/modifiers/generalize').generalize;
const generalize = modeling.modifiers.generalize as unknown as Generalize;
const { geom3 } = modeling.geometries;

/** Vertices closer than this are one vertex; a vertex this close to an edge lies on it (mm). */
export const WELD_TOLERANCE = 0.002;

type Vec3 = [number, number, number];
type Tri = [number, number, number];

export interface Mesh {
  vertices: Vec3[];
  triangles: Tri[];
}

export interface MeshHealth {
  openEdges: number;
  overSharedEdges: number;
}

/** Triangulate, weld and stitch geometries into one closed triangle mesh. */
export function watertightMesh(geometries: Geom3 | Geom3[]): Mesh {
  const list = Array.isArray(geometries) ? geometries : [geometries];
  const vertices: Vec3[] = [];
  const weld = new Map<string, number[]>();
  const cell = (v: Vec3) => v.map((c) => Math.floor(c / WELD_TOLERANCE));
  const indexOf = (v: Vec3): number => {
    const [cx, cy, cz] = cell(v);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const i of weld.get(`${cx! + dx},${cy! + dy},${cz! + dz}`) ?? []) {
        const w = vertices[i]!;
        if (Math.hypot(w[0] - v[0], w[1] - v[1], w[2] - v[2]) < WELD_TOLERANCE) return i;
      }
    }
    vertices.push(v);
    const key = `${cx},${cy},${cz}`;
    weld.set(key, [...(weld.get(key) ?? []), vertices.length - 1]);
    return vertices.length - 1;
  };

  let triangles: Tri[] = [];
  for (const g of list) {
    const generalized = generalize({ snap: true, triangulate: true }, g) as Geom3;
    for (const poly of geom3.toPolygons(generalized)) {
      const ids = poly.vertices.map((v) => indexOf([v[0], v[1], v[2]]));
      for (let k = 1; k + 1 < ids.length; k++) triangles.push([ids[0]!, ids[k]!, ids[k + 1]!]);
    }
  }
  triangles = triangles.filter(isProper);

  // Stitch: split triangles along open edges at the vertices lying on them, until
  // no open edge has a vertex on it (each pass splits each triangle at most once).
  for (let pass = 0; pass < 20; pass++) {
    const open = openEdges(triangles);
    if (open.length === 0) break;
    const candidates = [...new Set(open.flat())];
    const splits = new Map<string, number[]>();
    for (const [a, b] of open) {
      const on = candidates.filter((c) => c !== a && c !== b && onSegment(vertices[c]!, vertices[a]!, vertices[b]!));
      if (on.length) splits.set(edgeKey(a, b), on);
    }
    if (splits.size === 0) break;
    const next: Tri[] = [];
    for (const t of triangles) {
      const edge = ([0, 1, 2] as const).find((k) => splits.has(edgeKey(t[k], t[(k + 1) % 3]!)));
      if (edge === undefined) { next.push(t); continue; }
      const a = t[edge], b = t[(edge + 1) % 3]!, c = t[(edge + 2) % 3]!;
      const pa = vertices[a]!, pb = vertices[b]!;
      const along = (i: number) => dot(sub(vertices[i]!, pa), sub(pb, pa));
      const chain = [a, ...splits.get(edgeKey(a, b))!.sort((x, y) => along(x) - along(y)), b];
      for (let k = 0; k + 1 < chain.length; k++) next.push([chain[k]!, chain[k + 1]!, c]);
    }
    triangles = next.filter(isProper);
  }
  return { vertices, triangles };
}

/** Open edges (used by one triangle) and over-shared edges (used by more than two). */
export function meshHealth(mesh: Mesh): MeshHealth {
  const counts = edgeCounts(mesh.triangles);
  let openEdges = 0, overSharedEdges = 0;
  for (const n of counts.values()) {
    if (n === 1) openEdges++;
    else if (n > 2) overSharedEdges++;
  }
  return { openEdges, overSharedEdges };
}

/** Binary STL bytes for a mesh. */
export function toBinaryStl(mesh: Mesh): Buffer {
  const buf = Buffer.alloc(84 + mesh.triangles.length * 50);
  buf.write('3d-models watertight export', 0, 'ascii');
  buf.writeUInt32LE(mesh.triangles.length, 80);
  mesh.triangles.forEach((t, i) => {
    const [p, q, r] = t.map((k) => mesh.vertices[k]!) as [Vec3, Vec3, Vec3];
    const n = cross(sub(q, p), sub(r, p));
    const len = Math.hypot(...n) || 1;
    const o = 84 + i * 50;
    [n[0] / len, n[1] / len, n[2] / len, ...p, ...q, ...r].forEach((v, k) => buf.writeFloatLE(v, o + k * 4));
  });
  return buf;
}

function isProper(t: Tri): boolean {
  return t[0] !== t[1] && t[1] !== t[2] && t[0] !== t[2];
}

function edgeKey(a: number, b: number): string {
  return a < b ? `${a},${b}` : `${b},${a}`;
}

function edgeCounts(triangles: Tri[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const t of triangles) for (let k = 0; k < 3; k++) {
    const key = edgeKey(t[k]!, t[(k + 1) % 3]!);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

function openEdges(triangles: Tri[]): [number, number][] {
  return [...edgeCounts(triangles)].filter(([, n]) => n === 1).map(([k]) => k.split(',').map(Number) as [number, number]);
}

/** True when p lies strictly inside segment ab, within WELD_TOLERANCE of it. */
function onSegment(p: Vec3, a: Vec3, b: Vec3): boolean {
  const ab = sub(b, a);
  const len2 = dot(ab, ab);
  const t = dot(sub(p, a), ab) / len2;
  if (t <= 0 || t >= 1) return false;
  const foot: Vec3 = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
  return Math.hypot(p[0] - foot[0], p[1] - foot[1], p[2] - foot[2]) < WELD_TOLERANCE;
}

function sub(a: Vec3, b: Vec3): Vec3 { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a: Vec3, b: Vec3): number { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a: Vec3, b: Vec3): Vec3 {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
