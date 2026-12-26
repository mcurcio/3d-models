/**
 * Model entry (one file = one STL): the frame-hanger-right variant — 30mm long,
 * 18mm deep, with two stacked #8 angled toe screws (counterboreCountersink) entering
 * the tall front face at tiltV +68° (entry u=7.72) and exiting the center of the endB end face, each
 * with a drill-access counterbore + a countersink cone seated at its bottom.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleatFrameHangerRight } from '../cleat/index.js';

export const main = (): Geom3 => frenchCleatFrameHangerRight();

export default main;
