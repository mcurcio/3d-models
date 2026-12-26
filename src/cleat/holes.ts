/**
 * Subtractive hole tools for all 9 `type`s: plain, counterbore, countersink,
 * keyhole, slot, captiveNut, insert, tapped, counterboreCountersink.
 *
 * Each tool is built in the face-local frame (drill axis = local +Z into material
 * from the surface at z = 0), applies holeClearance, overshoots the surface by EPS,
 * and lengthens the through bore by 1/(cos tiltU·cos tiltV) so a tilted bore still
 * clears the far surface. Counterbore/countersink head recesses are TILT-AWARE:
 * a coaxial recess in a tilted hole only opens on its down-slope half at the face,
 * so it is enlarged along the drill axis by extra = headR·tan A (cos A = cos tiltU·
 * cos tiltV) — the full head opening breaches the face (insertable) and the seated
 * head sits flush-or-below. At tilt 0, extra = 0 (exact no-op). Then the FROZEN
 * handling runs:
 *   - v2 rotate* take RADIANS (v1 spec is degrees) — convert at the boundary.
 *   - headFace naming the OPPOSITE face reflects the tool about z = span/2 (mirrorZ)
 *     so the recess/cone/slot-head/pocket moves to the exit end.
 *   - tilt order: rotateY(tiltV) THEN rotateX(tiltU), both before orientTool.
 *     Non-commuting — do not reorder.
 *
 * v2 primitive substitutions vs v1: cylinder{r1,r2} → cylinderElliptic (countersink
 * cone); CAG.circle + hull + .extrude → hull(circle, circle) (Geom2) + extrudeLinear
 * (slot/keyhole capsule); hex nut → cylinder({segments:6}). v2 cylinder/cylinderElliptic
 * are CENTERED on the origin, so each primitive is translated to run z = -EPS..h-EPS.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';
import type { Face, ResolvedConfig, ResolvedHole } from './params.js';
import { faceThroughSpan, orientTool, resolveFacePlacement } from './faces.js';
import { pocketAxialPath, pocketSeatDepth } from './pocket.js';
import { EPS } from './csg.js';

const { cylinder, cylinderElliptic, circle } = modeling.primitives;
const { extrudeLinear } = modeling.extrusions;
const { hull } = modeling.hulls;
const { union } = modeling.booleans;
const { translate, rotateX, rotateY, mirrorZ } = modeling.transforms;

const DEG = Math.PI / 180;

const OPPOSITE_FACE: Partial<Record<Face, Face>> = {
  front: 'back', back: 'front', top: 'bottom', bottom: 'top', endA: 'endB', endB: 'endA',
};

/** Require a numeric type-specific field, narrowing `number | undefined` → number. */
function req(hole: ResolvedHole, field: keyof ResolvedHole): number {
  const v = hole[field];
  if (typeof v !== 'number' || !Number.isFinite(v)) {
    throw new Error(`buildHoleTool: type '${hole.type}' requires numeric field '${String(field)}'`);
  }
  return v;
}

/**
 * Subtractive tool for a hole (all 9 types). Positions via resolveFacePlacement,
 * builds in the face-local frame, applies the frozen headFace/tilt handling, then
 * orients into world along the inward axis.
 */
export function buildHoleTool(geom: ResolvedConfig, hole: ResolvedHole): Geom3 {
  const place = resolveFacePlacement(geom, hole.face, hole.u, hole.v, hole.units);
  const fn = geom.fn;
  const s = hole.screw;
  const clear = hole.holeClearance != null ? Number(hole.holeClearance) : (geom.holeClearance || 0);

  const shankR = (s.shankD + clear) / 2;
  const headR = s.headD / 2;
  const headDepth = s.headDepth;

  // counterboreCountersink is 'through'-only and always auto-derives the axial path W
  // from geometry (numeric depth is rejected HARD in guardrails §3.5). Keep lenScale
  // below for this type too: throughLen ≈ 2·W deliberately overshoots the side exit by
  // 1/cosθ into air so the exit cut is clean — do NOT "correct" it to W (design §1.6a).
  const span = hole.type === 'counterboreCountersink'
    ? pocketAxialPath(geom, hole)
    : (hole.depth === 'through' ? faceThroughSpan(geom, hole.face) : Number(hole.depth));

  const tiltU = hole.tiltU || 0;
  const tiltV = hole.tiltV || 0;
  const cU = Math.cos(tiltU * DEG);
  const cV = Math.cos(tiltV * DEG);
  const lenScale = 1 / Math.max(0.1, cU * cV);
  const throughLen = (span + 2 * EPS) * lenScale;

  // Tilt-aware recess sizing. The drill axis makes angle A with the face normal
  // (local +Z), cos A = cos(tiltU)·cos(tiltV). A coaxial head recess in a tilted
  // hole only opens on its down-slope half at the face, so the face opening is
  // smaller than the head (head can't be inserted) and the head's up-slope corner
  // pokes above the face. Enlarging the recess along the drill axis by
  // extra = headR·tan A makes the FULL head cross-section breach the face (the
  // outer end clears the face → face-plane cut is the full head opening, insertable)
  // and drops the seated head to at/below the face (flush-or-below). At tilt 0,
  // tan A = 0 → extra = 0, an exact no-op (see recessTilt).
  const cosA = Math.max(1e-6, cU * cV);
  const tanA = Math.sqrt(Math.max(0, 1 - cosA * cosA)) / cosA;
  const headExtra = headR * tanA;

  // Local-frame primitives. v2 cylinder is centered, so shift to run z = -EPS..h-EPS.
  const bore = (r: number): Geom3 =>
    translate([0, 0, throughLen / 2 - EPS], cylinder({ radius: r, height: throughLen, segments: fn }));
  const recess = (r: number, depth: number): Geom3 =>
    translate([0, 0, (depth + EPS) / 2 - EPS], cylinder({ radius: r, height: depth + EPS, segments: fn }));
  // Recess enlarged along the drill axis for tilt: full head opening breaches the
  // face (insertable) and the seated head sits flush-or-below (see header note).
  // At tilt 0 (headExtra = 0) this reduces exactly to `recess`: zOut = -EPS,
  // zIn = depth, same center and height.
  const recessTilt = (r: number, depth: number): Geom3 => {
    const zOut = -(headExtra + EPS);
    const zIn = depth + headExtra;
    const h = zIn - zOut;
    return translate([0, 0, (zOut + zIn) / 2], cylinder({ radius: r, height: h, segments: fn }));
  };
  // 2D-capsule (racetrack) cross-section extruded along the drill axis. hull of two
  // 2D circles → Geom2, then extrudeLinear; shifted so it runs z = -EPS..h-EPS.
  const capsule = (
    r: number, ax: number, ay: number, bx: number, by: number, h: number,
  ): Geom3 => {
    const cap = hull(
      circle({ center: [ax, ay], radius: r, segments: fn }),
      circle({ center: [bx, by], radius: r, segments: fn }),
    ) as Geom2;
    return translate([0, 0, -EPS], extrudeLinear({ height: h }, cap));
  };

  let tool: Geom3;
  switch (hole.type) {
    case 'plain':
      // Straight bore, no recess.
      tool = bore(shankR);
      break;
    case 'counterbore':
      // Shank bore + flat cylindrical head recess (tilt-aware: full head opening
      // breaches the face and the seated head sits flush-or-below).
      tool = union(bore(shankR), recessTilt(headR, headDepth));
      break;
    case 'countersink': {
      // Conical head recess: cone from ~headR at the surface down to shankR at
      // coneDepth (from the countersink half-angle), then the shank bore continues.
      // v2 cylinderElliptic is centered; startRadius (bottom) = rTop, endRadius
      // (top) = shankR, shifted so the wide end breaches the surface at z = -EPS.
      const half = ((s.countersinkAngle || 90) / 2) * DEG;
      const tan = Math.tan(half);
      const coneDepth = tan > 1e-6 ? (headR - shankR) / tan : headDepth;
      const rTop = headR + EPS * tan;   // radius where the cone breaches the surface (z = -EPS)
      const coneH = coneDepth + EPS;
      // Tilt-aware: shift the cone inward by headExtra so its rim seats at
      // z = headExtra (below the face on the up-slope side, flush-or-below), and
      // add an outward clearance cylinder (radius rTop, z = -(headExtra+EPS)..
      // headExtra) so the full rim opening breaches the face (insertable). At tilt 0
      // (headExtra = 0) the cone is unshifted and the clearance cylinder degenerates
      // to a -EPS..0 disk, matching the current untilted countersink.
      const cone = translate(
        [0, 0, coneH / 2 - EPS + headExtra],
        cylinderElliptic({
          height: coneH,
          startRadius: [rTop, rTop],
          endRadius: [shankR, shankR],
          segments: fn,
        }),
      );
      const czOut = -(headExtra + EPS);
      const czIn = headExtra;
      const clearance = translate(
        [0, 0, (czOut + czIn) / 2],
        cylinder({ radius: rTop, height: czIn - czOut, segments: fn }),
      );
      tool = union(bore(shankR), cone, clearance);
      break;
    }
    case 'keyhole': {
      // Big entry bore → narrow throat capsule along `dir` (hang on a set screw,
      // then slide so the shank rides the throat and the head is captured behind).
      const bigD = req(hole, 'bigD');
      const smallD = req(hole, 'smallD');
      const throat = req(hole, 'throat');
      const dir: [number, number] = hole.dir === 'u' ? [1, 0] : [0, 1];  // throat along +u or +v
      const ex = dir[0] * throat, ey = dir[1] * throat;
      const big = bore(bigD / 2);
      const throatTool = capsule(smallD / 2, 0, 0, ex, ey, throughLen);
      tool = union(big, throatTool);
      break;
    }
    case 'slot': {
      // Elongated (racetrack) bore of length slotLength along slotDir, with a
      // matching racetrack head recess over the same footprint.
      const slotLength = req(hole, 'slotLength');
      const sdir: [number, number] = hole.slotDir === 'v' ? [0, 1] : [1, 0];
      const hl = slotLength / 2;
      const ax = sdir[0] * hl, ay = sdir[1] * hl;
      const shankSlot = capsule(shankR, ax, ay, -ax, -ay, throughLen);
      const headSlot = capsule(headR, ax, ay, -ax, -ay, headDepth + EPS);
      tool = union(shankSlot, headSlot);
      break;
    }
    case 'captiveNut': {
      // Shank bore + an internal hex pocket (nut slides in). Hex circumradius
      // R = acrossFlats/√3; pocket sits at pocketDepth, nutThickness tall.
      const acrossFlats = req(hole, 'acrossFlats');
      const nutThickness = req(hole, 'nutThickness');
      const pocketDepth = req(hole, 'pocketDepth');
      const R = acrossFlats / Math.sqrt(3);
      const hex = translate(
        [0, 0, pocketDepth + nutThickness / 2],
        cylinder({ radius: R, height: nutThickness, segments: 6 }),
      );
      tool = union(bore(shankR), hex);
      break;
    }
    case 'insert': {
      // Shank bore + a wider counter-bore for a heat-set brass insert.
      const insertD = req(hole, 'insertD');
      const insertDepth = req(hole, 'insertDepth');
      tool = union(bore(shankR), recess(insertD / 2, insertDepth));
      break;
    }
    case 'tapped': {
      // Pilot-diameter bore only (thread-forming); no clearance, no recess.
      const pilotD = req(hole, 'pilotD');
      tool = translate(
        [0, 0, throughLen / 2 - EPS],
        cylinder({ radius: pilotD / 2, height: throughLen, segments: fn }),
      );
      break;
    }
    case 'counterboreCountersink': {
      // Angled toe screw (design §1.6b): a drill-clearance counterbore cylinder down
      // to depth D, a countersink cone seated at its BOTTOM (z=D, not at the surface),
      // then the shank bore continuing to the side exit. D comes from pocket.ts.
      //
      // DO NOT reuse `recessTilt` for the drill cylinder: it extends BOTH ends by
      // headExtra, which at θ=60° (headExtra=7.19mm) would swallow the 1.95mm cone and
      // turn the seat into a flat bottom — the exact defect the brief forbids. Here only
      // the OUTER end is extended (for the tilted face breach); the inner end is exactly
      // z=D so the cone below it is the true seat (design §1.6 / §7.3).
      const half = ((s.countersinkAngle || 90) / 2) * DEG;
      const tan = Math.tan(half);
      const coneDepth = tan > 1e-6 ? (headR - shankR) / tan : headDepth;
      const D = pocketSeatDepth(geom, hole);
      // Drill-clearance cylinder: outer end extended by headExtra for the tilted face
      // breach; inner end at exactly z = D.
      const dzOut = -(headExtra + EPS);
      const dzIn = D;
      const drillClear = translate(
        [0, 0, (dzOut + dzIn) / 2],
        cylinder({ radius: headR, height: dzIn - dzOut, segments: fn }),
      );
      // Countersink cone: wide end (headR) welds EPS INTO the cylinder at z = D−EPS,
      // narrow end (shankR) at z = D+coneDepth. The EPS overlap is the repo's weld-bite
      // invariant (csg.ts:17-18); a coincident face at z=D would leave a non-welded
      // internal wall. Mirrors the sibling countersink weld (holes.ts clearance→cone).
      const coneH = coneDepth + EPS;
      const cone = translate(
        [0, 0, (D - EPS) + coneH / 2],
        cylinderElliptic({
          height: coneH,
          startRadius: [headR, headR],
          endRadius: [shankR, shankR],
          segments: fn,
        }),
      );
      tool = union(bore(shankR), drillClear, cone);
      break;
    }
    default: {
      const exhaustive: never = hole.type;
      throw new Error(`buildHoleTool: unknown type '${String(exhaustive)}'`);
    }
  }

  // headFace: a through hole whose headFace names the OPPOSITE face reflects the
  // whole tool about z = span/2 so the recess/cone/slot-head/pocket moves to the
  // exit end (the original wall/object "heads on opposite faces" pattern). A blind
  // hole ignores headFace (its recess is at the drilled surface by definition).
  if (hole.depth === 'through' && hole.headFace && hole.headFace === OPPOSITE_FACE[hole.face]
      && hole.type !== 'counterboreCountersink') {
    tool = translate([0, 0, span / 2], mirrorZ(translate([0, 0, -span / 2], tool)));
  }

  // Frozen tilt order (no-op at 0): tiltV about vAxis(+Y), then tiltU about uAxis(+X).
  if (tiltV) tool = rotateY(tiltV * DEG, tool);
  if (tiltU) tool = rotateX(tiltU * DEG, tool);

  return orientTool(tool, place.uAxis, place.vAxis, place.inward, place.point);
}
