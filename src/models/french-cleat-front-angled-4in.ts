/**
 * Model entry (one file = one STL): the front-angled-4in variant — 4" (101.6mm)
 * wide, 18mm deep, with two #10 counterbores entering the FRONT (tall) face angled
 * down (tiltU 40°) to exit through the bottom face — the classic angled wall mount.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleatFrontAngled4in } from '../cleat/index.js';

export const main = (): Geom3 => frenchCleatFrontAngled4in();

export default main;
