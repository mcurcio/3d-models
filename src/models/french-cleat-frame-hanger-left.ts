/**
 * Model entry (one file = one STL): the frame-hanger-left variant — the exact mirror
 * of frame-hanger-right about the mid-length plane Z=L/2. 30mm long, 18mm deep, two
 * stacked #8 angled toe screws (counterboreCountersink) entering the tall front face at
 * tiltV −68° (entry u=L−7.72) and exiting the center of the endA end face.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleatFrameHangerLeft } from '../cleat/index.js';

export const main = (): Geom3 => frenchCleatFrameHangerLeft();

export default main;
