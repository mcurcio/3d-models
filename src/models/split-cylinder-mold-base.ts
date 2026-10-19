/**
 * Model entry (one file = one STL): the base plate for split-cylinder-mold —
 * a sealed floor whose tongue ring seats in the groove under both shell halves.
 * Takes the same params as the shell, so one params object sizes the whole mold.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { moldBase, type SplitMoldParams } from '../mold/index.js';

export { getParameterDefinitions } from './split-cylinder-mold.js';

export function main(params: SplitMoldParams = {}): Geom3 {
  return moldBase(params);
}

export default main;
