/**
 * Subtractive hole tools. Tracer scope: the `counterbore` (shank bore ∪ flat head
 * recess) and its degenerate `plain` (shank only). The other 6 types are later
 * beads (they throw here) but the ResolvedHole type already fixes their shape.
 *
 * The FROZEN tilt/headFace handling is ported in full even though the tracer runs
 * tilt=0 / no headFace, so the (radians, non-commuting order, mid-plane mirror)
 * contract is locked in from the tracer:
 *   - v2 rotate* take RADIANS (v1 spec is degrees) — convert at the boundary.
 *   - tilt order: rotateY(tiltV) THEN rotateX(tiltU), both before orientTool.
 *   - headFace naming the OPPOSITE face reflects the tool about z = span/2.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { Face, ResolvedConfig, ResolvedHole } from './params.js';
import { faceThroughSpan, orientTool, resolveFacePlacement } from './faces.js';

const { cylinder } = modeling.primitives;
const { union } = modeling.booleans;
const { translate, rotateX, rotateY, mirrorZ } = modeling.transforms;

const EPS = 0.1;   // face overshoot so cut faces are clean
const DEG = Math.PI / 180;

const OPPOSITE_FACE: Partial<Record<Face, Face>> = {
  front: 'back', back: 'front', top: 'bottom', bottom: 'top', endA: 'endB', endB: 'endA',
};

/**
 * Subtractive tool for a hole. Positions via resolveFacePlacement, builds in the
 * face-local frame (drill axis = local +Z into material), applies holeClearance,
 * overshoots the surface by EPS and lengthens the bore by 1/(cos tiltU·cos tiltV)
 * so a tilted bore still clears, then orients into world.
 */
export function buildHoleTool(geom: ResolvedConfig, hole: ResolvedHole): Geom3 {
  const place = resolveFacePlacement(geom, hole.face, hole.u, hole.v, hole.units);
  const fn = geom.fn;
  const s = hole.screw;
  const clear = hole.holeClearance != null ? Number(hole.holeClearance) : (geom.holeClearance || 0);

  const shankR = (s.shankD + clear) / 2;
  const headR = s.headD / 2;
  const headDepth = s.headDepth;

  const span = hole.depth === 'through' ? faceThroughSpan(geom, hole.face) : Number(hole.depth);

  const tiltU = hole.tiltU || 0;
  const tiltV = hole.tiltV || 0;
  const cU = Math.cos(tiltU * DEG);
  const cV = Math.cos(tiltV * DEG);
  const lenScale = 1 / Math.max(0.1, cU * cV);
  const throughLen = (span + 2 * EPS) * lenScale;

  // Local-frame primitives: v2 cylinder is centered, so shift to run z = -EPS..h-EPS.
  const bore = (r: number): Geom3 =>
    translate([0, 0, throughLen / 2 - EPS], cylinder({ radius: r, height: throughLen, segments: fn }));
  const recess = (r: number, depth: number): Geom3 =>
    translate([0, 0, (depth + EPS) / 2 - EPS], cylinder({ radius: r, height: depth + EPS, segments: fn }));

  let tool: Geom3;
  switch (hole.type) {
    case 'plain':
      tool = bore(shankR);
      break;
    case 'counterbore':
      tool = union(bore(shankR), recess(headR, headDepth));
      break;
    default:
      throw new Error(
        `buildHoleTool: type '${hole.type}' is not yet implemented (tracer builds plain|counterbore only)`,
      );
  }

  // headFace: a through hole whose headFace names the OPPOSITE face reflects the
  // whole tool about z = span/2 so the recess moves to the exit end.
  if (hole.depth === 'through' && hole.headFace && hole.headFace === OPPOSITE_FACE[hole.face]) {
    tool = translate([0, 0, span / 2], mirrorZ(translate([0, 0, -span / 2], tool)));
  }

  // Frozen tilt order (no-op at 0): tiltV about vAxis(+Y), then tiltU about uAxis(+X).
  if (tiltV) tool = rotateY(tiltV * DEG, tool);
  if (tiltU) tool = rotateX(tiltU * DEG, tool);

  return orientTool(tool, place.uAxis, place.vAxis, place.inward, place.point);
}
