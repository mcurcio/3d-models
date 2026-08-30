/**
 * The beveled-trapezoid cleat body: cross-section polygon in X(thickness)–Y(height)
 * extruded along +Z by length, plus the independent mounting-plate step.
 *
 * CRITICAL: v2 `polygon` needs CCW winding in XY or the extruded solid inverts /
 * empties. The frozen cross-section [[0,0],[t,0],[t,apex],[0,backTop]] is CCW
 * (positive shoelace area), so extrudeLinear yields a real solid.
 *
 * Imports bevelYAt from faces.ts so the top silhouette has ONE authority (E6):
 * the two top corners are read from bevelYAt(0)/bevelYAt(t).
 *
 * Tracer scope: the base trapezoid + plate step build for real. returnLip,
 * plateOverhang, hookTip chamfer, plateFillet and hookTip 'radius' are later beads
 * — carried in config, warned-not-built here.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { ResolvedConfig } from './params.js';
import { bevelYAt } from './faces.js';

const { polygon } = modeling.primitives;
const { extrudeLinear } = modeling.extrusions;
const { union, subtract } = modeling.booleans;

type Pt2 = [number, number];

/** Extrude a CCW XY cross-section along +Z by the cleat length. */
function extrudeSection(points: Pt2[], length: number): Geom3 {
  return extrudeLinear({ height: length }, polygon({ points }));
}

/**
 * The trapezoid, plate step (pt ≷ t). Bevel runs from the back-top corner
 * (0, backTop) up to the front-top apex (t, apex), both taken from bevelYAt.
 */
export function buildCleatBody(geom: ResolvedConfig): Geom3 {
  const t = geom.cleatThickness;
  const pt = geom.plateThickness;
  const ph = geom.plateHeight;
  const L = geom.length;
  const backTop = bevelYAt(geom, 0);   // effective back-top corner
  const apex = bevelYAt(geom, t);      // effective front-top apex

  // CCW cross-section: bottom edge → up the front → across the bevel → down the back.
  let body = extrudeSection([[0, 0], [t, 0], [t, apex], [0, backTop]], L);

  if (pt > t) {
    // Stepped-back plate: add a thicker slab over the plate band, capped at backTop.
    const slab = extrudeSection([[0, 0], [pt, 0], [pt, backTop], [0, backTop]], L);
    body = union(body, slab);
  } else if (pt < t) {
    // Thinner plate: trim the plate band's front down to plateThickness (Y 0..ph).
    const cut = extrudeSection([[pt, 0], [t, 0], [t, ph], [pt, ph]], L);
    body = subtract(body, cut);
  }

  // Deferred body-shape features (carried in config; geometry is a later bead).
  if (geom.returnLip > 0) {
    console.warn(`buildCleatBody: returnLip ${geom.returnLip}mm is not yet built (later bead)`);
  }
  if (geom.plateOverhang > 0) {
    console.warn(`buildCleatBody: plateOverhang ${geom.plateOverhang}mm is not yet built (later bead)`);
  }
  if (geom.hookTip === 'chamfer' && geom.hookTipSize > 0) {
    console.warn(`buildCleatBody: hookTip 'chamfer' is not yet built (later bead)`);
  }
  if (geom.plateFillet > 0) {
    console.warn(`buildCleatBody: plateFillet ${geom.plateFillet}mm is deferred (v1.1 — errata E6)`);
  }
  if (geom.hookTip === 'radius' && geom.hookTipSize > 0) {
    console.warn(`buildCleatBody: hookTip 'radius' is deferred (v1.1 — errata E6)`);
  }

  return body;
}
