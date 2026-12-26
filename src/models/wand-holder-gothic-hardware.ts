/**
 * Model entry (one file = one STL): the gothic wand holder's loose parts on one plate, two
 * cradles per wand and the bow-tie keys that join the panel halves. Print in the panel's
 * dark colour, as laid out, with no supports.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { wandHolderHardware, type WandHolderParams } from '../wand-holder/index.js';

export const main = (params: WandHolderParams = {}): Geom3[] => wandHolderHardware(params);

export default main;
