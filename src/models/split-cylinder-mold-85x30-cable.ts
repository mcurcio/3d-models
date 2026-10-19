/**
 * Model entry (one file = one STL): shell halves of the MOLD_85X30_CABLE preset —
 * 85 mm cavity, 30 mm tall, Ø3 (right) and Ø5 (left) cable gaps 10 mm up.
 * Its base plate is split-cylinder-mold-85x30-cable-base.ts, on split-cylinder-mold-85x30-cable-riser.ts.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { MOLD_85X30_CABLE, splitMold, type SplitMoldParams } from '../mold/index.js';

export function main(overrides: SplitMoldParams = {}): Geom3[] {
  return splitMold({ ...MOLD_85X30_CABLE, ...overrides });
}

export default main;
