/**
 * Model entry (one file = one STL): shell halves of the MOLD_85X30_CABLE8 preset —
 * 85 mm cavity, 30 mm tall, one Ø8 cable exit on the right seam, its bottom 5 mm up.
 * Its base plate is split-cylinder-mold-85x30-cable8-base.ts, on split-cylinder-mold-85x30-cable8-riser.ts.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { MOLD_85X30_CABLE8, splitMold, type SplitMoldParams } from '../mold/index.js';

export function main(overrides: SplitMoldParams = {}): Geom3[] {
  return splitMold({ ...MOLD_85X30_CABLE8, ...overrides });
}

export default main;
