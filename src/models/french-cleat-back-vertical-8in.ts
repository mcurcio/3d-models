/**
 * Model entry (one file = one STL): the back-vertical-8in variant — 8" (203.2mm)
 * wide, 18mm deep, with #8 truss screws in vertical pairs repeated every 3/4"
 * along the length through the BACK (mount) face — each hole a 12mm-dia × 6mm-deep
 * counterbore over a #8 shank (plateHeight raised to 30mm so both of a pair fit;
 * the default horizontal front row suppressed via holesPerRail:0).
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleatBackVertical8in } from '../cleat/index.js';

export const main = (): Geom3 => frenchCleatBackVertical8in();

export default main;
