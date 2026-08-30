/**
 * Model entry (one file = one STL): the back-vertical-2in variant — 2" (50.8mm)
 * wide, 18mm deep, with two #8 counterbores stacked vertically at mid-width through
 * the BACK (mount) face (plateHeight raised to 30mm so both fit; the default
 * horizontal front row suppressed via holesPerRail:0).
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleatBackVertical2in } from '../cleat/index.js';

export const main = (): Geom3 => frenchCleatBackVertical2in();

export default main;
