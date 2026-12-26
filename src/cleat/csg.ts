/**
 * Low-layer CSG primitives shared by the body / holes / features builders.
 *
 * Sits BELOW body/holes/features in the frozen DAG (errata TS-4): it depends only
 * on `@jscad/modeling` and is imported DOWNWARD — no sibling cycle. This is the
 * single home for `EPS` (the surface-overshoot / weld-bite epsilon) and
 * `extrudeSection`, which were byte-identical copies across body/holes/features.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';

const { polygon } = modeling.primitives;
const { extrudeLinear } = modeling.extrusions;

/** Surface overshoot / weld bite so cut faces are clean and unions bind solidly. */
export const EPS = 0.1;

export type Pt2 = [number, number];

/** Extrude a CCW XY cross-section along +Z by `length`. */
export function extrudeSection(points: Pt2[], length: number): Geom3 {
  return extrudeLinear({ height: length }, polygon({ points }) as Geom2);
}
