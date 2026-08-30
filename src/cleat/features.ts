/**
 * Anti-slide / registration features (v1 §H). Each feature resolves to
 * `{ add, cut }`: POSITIVE geometry (endStop tabs, restLip shelf, alignment nubs) is
 * unioned to the body; a groove is subtracted. buildCleat wires adds before the
 * holes/grooves are cut.
 *
 *   - endStop:  a raised tab welded across the FULL end cross-section (X 0..t,
 *       Y 0..height+esH, Z `thickness` long) at end A / B / both — a wall the mated
 *       object butts against, blocking sideways (+Z) slide.
 *   - restLip:  a shelf running the full length along the FRONT-BOTTOM edge
 *       (X t..t+thickness, Y 0..height) the object rests on.
 *   - alignment: discrete nubs (protruding cylinders) or grooves (cylindrical
 *       pockets) on a named face at `positions` (u-fractions) or `count` auto-spaced;
 *       `size` is the nub/groove diameter, `v` (frac) the cross-face seat (default center).
 *
 * v2 mapping: CAG.fromPoints(pts).extrude → extrudeLinear(polygon(pts)) with CCW
 * winding (matches body.ts); v2 cylinder is CENTERED, so each nub/groove is shifted
 * to run the intended local-Z span before orientTool maps it onto the face.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';
import type { Face, FeatureSpec, FrenchCleatParams, ResolvedConfig } from './params.js';
import { orientTool, resolveFacePlacement } from './faces.js';

const { polygon, cylinder } = modeling.primitives;
const { extrudeLinear } = modeling.extrusions;
const { union } = modeling.booleans;
const { translate } = modeling.transforms;

const EPS = 0.1;   // surface overshoot / weld bite

type Pt2 = [number, number];

/** Extrude a CCW XY cross-section along +Z by `length`. */
function extrudeSection(points: Pt2[], length: number): Geom3 {
  return extrudeLinear({ height: length }, polygon({ points }) as Geom2);
}

/** n evenly-spaced fractions (0..1) between the two margins; n<=1 centers at 0.5.
 *  Local copy (kept off the generators.ts sibling to respect the frozen DAG). */
function autoFracs(n: number, len: number, margin: number): number[] {
  if (n <= 1) return [0.5];
  const span = len - 2 * margin;
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push((margin + i * span / (n - 1)) / len);
  return out;
}

/**
 * Build a feature into `{ add, cut }`. endStop tabs / restLip shelf / alignment nubs
 * are adds; alignment grooves are cuts. Positions alignment tools via orientTool.
 */
export function buildFeature(
  geom: ResolvedConfig, feature: FeatureSpec,
): { add: Geom3 | null; cut: Geom3 | null } {
  const t = geom.cleatThickness;
  const L = geom.length;
  const H = geom.height;

  switch (feature.kind) {
    case 'endStop': {
      const esH = feature.height != null ? Number(feature.height) : 8;
      const esT = feature.thickness != null ? Number(feature.thickness) : 5;  // +Z tab length
      const ends = feature.ends ?? 'both';
      const tab = (z0: number): Geom3 =>
        translate([0, 0, z0], extrudeSection([[0, 0], [t, 0], [t, H + esH], [0, H + esH]], esT));
      const tabs: Geom3[] = [];
      if (ends === 'A' || ends === 'both') tabs.push(tab(0));
      if (ends === 'B' || ends === 'both') tabs.push(tab(L - esT));
      if (tabs.length === 0) {
        throw new Error(`buildFeature: endStop ends '${ends}' selects no end (use A|B|both)`);
      }
      return { add: tabs.length > 1 ? union(tabs) : tabs[0]!, cut: null };
    }
    case 'restLip': {
      const lh = feature.height != null ? Number(feature.height) : 6;      // +Y catch height
      const lt = feature.thickness != null ? Number(feature.thickness) : 4; // +X protrusion
      const lip = extrudeSection([[t, 0], [t + lt, 0], [t + lt, lh], [t, lh]], L);
      return { add: lip, cut: null };
    }
    case 'alignment': {
      const face = feature.face ?? 'front';
      const size = feature.size != null ? Number(feature.size) : 4;
      const isNub = (feature.nubKind ?? 'nub') !== 'groove';
      const vSeat = feature.v != null ? Number(feature.v) : 0.5;
      const ufracs = feature.positions ?? autoFracs(Math.max(1, feature.count ?? 1), faceULen(geom, face), size);
      const r = size / 2;
      const adds: Geom3[] = [];
      const cuts: Geom3[] = [];
      for (const uf of ufracs) {
        const place = resolveFacePlacement(geom, face, uf, vSeat, 'frac');
        // Nub protrudes outward (local -Z) with a small EPS bite; groove pockets in
        // (local +Z) with an EPS surface overshoot. v2 cylinder is centered → shift.
        const h = r + EPS;
        const zCenter = isNub ? (-r + EPS) / 2 : (r - EPS) / 2;
        let tool: Geom3 = translate(
          [0, 0, zCenter],
          cylinder({ radius: r, height: h, segments: geom.fn }),
        );
        tool = orientTool(tool, place.uAxis, place.vAxis, place.inward, place.point);
        if (isNub) adds.push(tool); else cuts.push(tool);
      }
      return {
        add: adds.length ? (adds.length > 1 ? union(adds) : adds[0]!) : null,
        cut: cuts.length ? (cuts.length > 1 ? union(cuts) : cuts[0]!) : null,
      };
    }
    default: {
      const exhaustive: never = feature;
      throw new Error(`buildFeature: unknown feature ${JSON.stringify(exhaustive)}`);
    }
  }
}

/** The u-length of a face (alignment auto-spacing domain): length on the five long
 *  faces + bevel, thickness on the two ends. Mirrors faces.ts faceExtent's uLen. */
function faceULen(geom: ResolvedConfig, face: Face): number {
  return face === 'endA' || face === 'endB' ? geom.cleatThickness : geom.length;
}

/**
 * Synthesize the panel endStop scalar (both ends) then append params.features
 * verbatim. Returns the full FeatureSpec[] for assertHard/warnSoft + buildCleat.
 */
export function buildFeatureList(
  geom: ResolvedConfig, params: FrenchCleatParams, features: FeatureSpec[],
): FeatureSpec[] {
  void geom;
  const feats: FeatureSpec[] = [];
  if (params.endStop) {
    feats.push({ kind: 'endStop', ends: 'both', height: Number(params.endStopHeight) || 8 });
  }
  return feats.concat(features);
}
