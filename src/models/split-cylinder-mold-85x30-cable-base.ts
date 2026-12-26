/**
 * Model entry (one file = one STL): base plate of the MOLD_85X30_CABLE preset,
 * sized to seal under split-cylinder-mold-85x30-cable.ts.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { MOLD_85X30_CABLE, moldBase, type SplitMoldParams } from '../mold/index.js';

export function main(overrides: SplitMoldParams = {}): Geom3 {
  return moldBase({ ...MOLD_85X30_CABLE, ...overrides });
}

export default main;
