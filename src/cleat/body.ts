/**
 * The beveled-trapezoid cleat body: cross-section polygon in X(thickness)–Y(height)
 * extruded along +Z by length, plus the independent mounting-plate step and the
 * body-shape scalars — returnLip (front-top catch rib), plateOverhang (plate-only Z
 * extension past both ends), hookTip 'chamfer' (45° apex cut) and mateClearance (the
 * bevel set-back, already folded into geom.backTopY/apexY by resolveConfig).
 *
 * CRITICAL: v2 `polygon` needs CCW winding in XY or the extruded solid inverts /
 * empties. Every cross-section below is authored CCW (positive shoelace area).
 *
 * SILHOUETTE AUTHORITY (E6): `bevelYAt` in faces.ts is the single authority for the
 * body top profile; this file constructs geometry to MATCH it (same raw corners,
 * same returnLip rib, same 45° chamfer). The base trapezoid uses the RAW corners
 * geom.backTopY/geom.apexY (not bevelYAt(x), which folds in the chamfer) so the
 * chamfer is applied once, by the cutter — keeping body and bevelYAt in agreement.
 *
 * plateFillet + hookTip 'radius' remain deferred (warn-not-built) — see errata TS-2.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';
import type { ResolvedConfig } from './params.js';

const { polygon } = modeling.primitives;
const { extrudeLinear } = modeling.extrusions;
const { union, subtract } = modeling.booleans;
const { translate } = modeling.transforms;

const EPS = 0.1;   // face overshoot so cut faces are clean

type Pt2 = [number, number];

/** Extrude a CCW XY cross-section along +Z by `length`. */
function extrudeSection(points: Pt2[], length: number): Geom3 {
  return extrudeLinear({ height: length }, polygon({ points }) as Geom2);
}

/**
 * The trapezoid, plate step (pt ≷ t), returnLip rib, plateOverhang and hookTip
 * chamfer. Bevel runs from the (effective) back-top corner (0, backTop) up to the
 * front-top apex (t, apex), both mateClearance-lowered by resolveConfig.
 */
export function buildCleatBody(geom: ResolvedConfig): Geom3 {
  const t = geom.cleatThickness;
  const pt = geom.plateThickness;
  const ph = geom.plateHeight;
  const L = geom.length;
  const backTop = geom.backTopY;   // effective back-top corner (mateClearance-lowered)
  const apex = geom.apexY;         // effective front-top apex (mateClearance-lowered)

  // CCW cross-section: bottom edge → up the front → across the bevel → down the back.
  let body = extrudeSection([[0, 0], [t, 0], [t, apex], [0, backTop]], L);

  // Return lip: a vertical catch rib welded along the front-top edge, rising
  // returnLip above the hook tip. Its base sits on the (lowered) bevel — bevel Y at
  // x = t-lipW, biased down by EPS — so the union is solidly connected; its flat top
  // is topY. Matches bevelYAt's rib branch exactly.
  if (geom.returnLip > 0 && geom.lipW > 0) {
    const lipW = geom.lipW;
    const baseAtBack = backTop + (geom.hookRise / (t || 1)) * (t - lipW);
    const lip = extrudeSection([
      [t - lipW, baseAtBack - EPS],
      [t, baseAtBack - EPS],
      [t, geom.topY],
      [t - lipW, geom.topY],
    ], L);
    body = union(body, lip);
  }

  if (pt > t) {
    // Stepped-back plate: add a thicker slab over the plate band, capped at backTop
    // so the slab never pokes above the lowered back-top corner (bevelYAt sync).
    const slab = extrudeSection([[0, 0], [pt, 0], [pt, backTop], [0, backTop]], L);
    body = union(body, slab);
  } else if (pt < t) {
    // Thinner plate: trim the plate band's front down to plateThickness (Y 0..ph).
    const cut = extrudeSection([[pt, 0], [t, 0], [t, ph], [pt, ph]], L);
    body = subtract(body, cut);
  }

  // Plate overhang: extend the mounting plate (X 0..pt, Y 0..ph) beyond BOTH cleat
  // ends along Z by plateOverhang. Plate-only — the hook/bevel (Y > ph) is not
  // extended. Union spans Z -oh .. L+oh; over [0, L] it coincides with the plate band.
  if (geom.plateOverhang > 0) {
    const oh = geom.plateOverhang;
    const plateSlab = translate(
      [0, 0, -oh],
      extrudeSection([[0, 0], [pt, 0], [pt, ph], [0, ph]], L + 2 * oh),
    );
    body = union(body, plateSlab);
  }

  // Hook-tip chamfer: slice the top-front corner at 45° by hookTipSize. The cut is
  // the half-plane x + y >= C (C = t + topY - hookTipSize); the cutter is that
  // half-plane within a generous first-quadrant box, extruded over the full
  // (overhang-aware) length. Matches bevelYAt's chamfer branch.
  if (geom.hookTip === 'chamfer' && geom.hookTipSize > 0) {
    const C = t + geom.topY - geom.hookTipSize;
    const BIG = t + geom.height + geom.length + 100;
    const oh2 = geom.plateOverhang || 0;
    const cutter = translate(
      [0, 0, -oh2 - 1],
      extrudeSection([[C, 0], [BIG, 0], [BIG, BIG], [0, BIG], [0, C]], L + 2 * oh2 + 2),
    );
    body = subtract(body, cutter);
  }

  // Deferred body-shape features (params validated + carried; geometry is a later
  // bead — errata TS-2 / v1 E6). Warn loudly rather than silently faking a round,
  // which would bloat triangles and fight the single-silhouette-authority contract.
  if (geom.plateFillet > 0) {
    console.warn(
      `buildCleatBody: plateFillet ${geom.plateFillet}mm is not yet realized ` +
      `(deferred — errata TS-2); rendering a sharp plate/hook junction`,
    );
  }
  if (geom.hookTip === 'radius' && geom.hookTipSize > 0) {
    console.warn(
      `buildCleatBody: hookTip 'radius' is not yet realized (deferred — errata TS-2); ` +
      `rendering a sharp tip. Use hookTip 'chamfer' for a cut tip`,
    );
  }

  return body;
}
