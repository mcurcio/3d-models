/**
 * Mesh repair for JSCAD boolean output.
 *
 * @module core
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';

const { geom3, poly3 } = modeling.geometries;

type Vec3 = [number, number, number];

/** Vertices closer than this (mm) are the same vertex. */
const WELD_TOLERANCE = 1e-5;

/**
 * Inserts every vertex that lies on a polygon edge into that edge, so neighbouring faces
 * share identical edges and the exported mesh is watertight.
 *
 * JSCAD booleans re-tessellate coplanar faces, which can put a vertex on one face's edge
 * but not on the adjoining face's (a T-junction; it exports as open edges). JSCAD's own
 * `generalize({ triangulate: true })` matches vertices by exact value, so the float drift
 * booleans leave behind defeats it; this matches within WELD_TOLERANCE instead. A polygon
 * that gains vertices comes back as triangles fanned from its centre, so none is zero-area.
 */
export function weldTJunctions(geometry: Geom3): Geom3 {
  const polygons = geom3.toPolygons(geometry).map((p) => p.vertices as Vec3[]);

  const canonical = new Map<string, Vec3>();
  const keyOf = (v: Vec3): string => v.map((n) => Math.round(n / WELD_TOLERANCE)).join(',');
  const weld = (v: Vec3): Vec3 => {
    const key = keyOf(v);
    const existing = canonical.get(key);
    if (existing) return existing;
    canonical.set(key, v);
    return v;
  };
  const welded = polygons.map((vertices) => vertices.map(weld));
  const vertices = [...canonical.values()];

  return geom3.create(
    welded.flatMap((ring) => {
      const repaired = ring.flatMap((start, i): Vec3[] => {
        const end = ring[(i + 1) % ring.length]!;
        return [start, ...verticesInsideEdge(start, end, vertices)];
      });
      if (repaired.length === ring.length) return [poly3.create(repaired)];
      // A ring with inserted vertices has points in a line along an edge, and any fan from
      // one of its vertices (as STL export triangulates) makes a zero-area triangle wherever
      // an edge at that vertex holds one. A fan from the centre (inside the convex ring)
      // never does, and leaves every edge as it is.
      const centre = repaired
        .reduce((sum, v): Vec3 => [sum[0] + v[0], sum[1] + v[1], sum[2] + v[2]], [0, 0, 0])
        .map((n) => n / repaired.length) as Vec3;
      return repaired.map((v, i) => poly3.create([centre, v, repaired[(i + 1) % repaired.length]!]));
    }),
  );
}

/** Vertices strictly between `start` and `end` on that segment, ordered from `start`. */
function verticesInsideEdge(start: Vec3, end: Vec3, vertices: readonly Vec3[]): Vec3[] {
  const edge: Vec3 = [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
  const lengthSq = edge[0] ** 2 + edge[1] ** 2 + edge[2] ** 2;
  if (lengthSq === 0) return [];

  return vertices
    .map((v) => {
      const rel: Vec3 = [v[0] - start[0], v[1] - start[1], v[2] - start[2]];
      const t = (rel[0] * edge[0] + rel[1] * edge[1] + rel[2] * edge[2]) / lengthSq;
      const offSq =
        (rel[0] - t * edge[0]) ** 2 + (rel[1] - t * edge[1]) ** 2 + (rel[2] - t * edge[2]) ** 2;
      return { v, t, offSq };
    })
    .filter(({ t, offSq }) => {
      const along = t * Math.sqrt(lengthSq);
      return along > WELD_TOLERANCE && along < Math.sqrt(lengthSq) - WELD_TOLERANCE
        && offSq < WELD_TOLERANCE ** 2;
    })
    .sort((a, b) => a.t - b.t)
    .map(({ v }) => v);
}

/**
 * Splits every polygon into a fan of triangles, after dropping vertices that sit on a
 * straight edge (which would fan into zero-area slivers; weldTJunctions on the result puts
 * any that are needed back). A face that a snap has left slightly non-planar then stops
 * misleading later booleans: JSCAD's BSP takes each polygon's plane from its vertices and
 * can misclassify the space beside a non-planar one, dropping a solid fused onto it.
 * Triangles are always planar. JSCAD's polygons are convex, so a fan is exact.
 */
export function triangulated(geometry: Geom3): Geom3 {
  return geom3.create(
    geom3.toPolygons(geometry).flatMap((polygon) => {
      const ring = polygon.vertices as Vec3[];
      const corners = ring.filter((v, i) => {
        const prev = ring[(i + ring.length - 1) % ring.length]!;
        const next = ring[(i + 1) % ring.length]!;
        return verticesInsideEdge(prev, next, [v]).length === 0;
      });
      const [first, ...rest] = corners;
      return rest.slice(0, -1).map((v, i) => poly3.create([first!, v, rest[i + 1]!]));
    }),
  );
}
