/**
 * Model entry (one file = one STL): the side-mount-1in variant — 1" (25.4mm) wide,
 * 18mm deep, with two #8 counterbores through the endA side face (bored along the
 * length), placed by explicit mm inside the 30mm solid plate band.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleatSideMount1in } from '../cleat/index.js';

export const main = (): Geom3 => frenchCleatSideMount1in();

export default main;
