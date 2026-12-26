/**
 * Model entry (one file = one STL): the bottom half of the gothic wand holder's wall panel.
 * Prints back face down with no supports. Change to gold filament at z = 6 mm
 * (`panelThickness`); everything above that is raised detail.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { wandHolderPanel, type WandHolderParams } from '../wand-holder/index.js';

export const main = (params: WandHolderParams = {}): Geom3 => wandHolderPanel('bottom', params);

export default main;
