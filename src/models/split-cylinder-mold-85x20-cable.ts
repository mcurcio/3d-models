/**
 * Model entry (one file = one STL): shell halves of the MOLD_85X20_CABLE preset —
 * 85 mm cavity, 20 mm tall, Ø3 (right) and Ø5 (left) cable gaps 10 mm up.
 * Its base plate is split-cylinder-mold-85x20-cable-base.ts.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { MOLD_85X20_CABLE, splitMold, type SplitMoldParams } from '../mold/index.js';

export function main(overrides: SplitMoldParams = {}): Geom3[] {
  return splitMold({ ...MOLD_85X20_CABLE, ...overrides });
}

export default main;
