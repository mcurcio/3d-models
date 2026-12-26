/**
 * Model entry (one file = one STL): the riser for split-cylinder-mold — an open
 * ring with spokes that lifts the base plate to `baseHeight` so binder clips on
 * the plate's edge hang clear of the table. Prints upright with no supports.
 * Takes the same params as the shell, so one params object sizes the whole mold.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { moldRiser, type SplitMoldParams } from '../mold/index.js';

export { getParameterDefinitions } from './split-cylinder-mold.js';

export function main(params: SplitMoldParams = {}): Geom3 {
  return moldRiser(params);
}

export default main;
