/**
 * Model entry (one file = one STL): the wall-standard-printed variant —
 * wall-standard with 0.2mm mate clearance on the bevel and 0.2mm hole clearance
 * for print squish. Print two copies; one rotated 180° is the mate.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleatWallStandardPrinted } from '../cleat/index.js';

export const main = (): Geom3 => frenchCleatWallStandardPrinted();

export default main;
