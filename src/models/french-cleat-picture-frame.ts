/**
 * Model entry (one file = one STL): the picture-frame variant — small 60mm,
 * 8mm stock, 12mm plate, 2× M3 counterbores. Single printable part.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleatPictureFrame } from '../cleat/index.js';

export const main = (): Geom3 => frenchCleatPictureFrame();

export default main;
