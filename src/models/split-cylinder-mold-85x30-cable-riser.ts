/**
 * Model entry (one file = one STL): riser of the MOLD_85X30_CABLE preset, lifting
 * split-cylinder-mold-85x30-cable-base.ts to a 20 mm casting floor.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { MOLD_85X30_CABLE, moldRiser, type SplitMoldParams } from '../mold/index.js';

export function main(overrides: SplitMoldParams = {}): Geom3 {
  return moldRiser({ ...MOLD_85X30_CABLE, ...overrides });
}

export default main;
