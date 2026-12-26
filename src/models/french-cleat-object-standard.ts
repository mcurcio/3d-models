/**
 * Model entry (one file = one STL): the object-standard variant — wall-standard
 * plus vertical top-down holes through the bottom plate. Single printable part.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleatObjectStandard } from '../cleat/index.js';

export const main = (): Geom3 => frenchCleatObjectStandard();

export default main;
