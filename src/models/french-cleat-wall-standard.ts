/**
 * Model entry (one file = one STL): the wall-standard variant — 100mm base cleat,
 * 3× M4 front-row counterbores. A single printable part (no preview pair).
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleatWallStandard } from '../cleat/index.js';

export const main = (): Geom3 => frenchCleatWallStandard();

export default main;
