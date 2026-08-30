/**
 * Model entry (one file = one STL): the heavy-shelf variant — 18mm stock, 20mm
 * plate, 5× M6 front-row counterbores. Single printable part.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleatHeavyShelf } from '../cleat/index.js';

export const main = (): Geom3 => frenchCleatHeavyShelf();

export default main;
