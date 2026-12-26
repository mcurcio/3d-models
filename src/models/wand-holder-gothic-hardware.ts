/**
 * Model entry (one file = one STL): the gothic wand holder's loose parts on one plate: a
 * wide handle cradle and a narrow shaft cradle per wand, and the keys that join the panel
 * halves. Print in the panel's dark colour, as laid out, with no supports.
 *
 * Assembly, with no glue needed: lay the panel halves face down and slide the seam closed so
 * the tongue enters the groove. Press the keys into the three pockets until they snap. Push
 * each cradle through its slot from behind, narrow on the left as seen from the front, until
 * its latch clicks out over the front face; press the latch down to remove it. Hang the panel
 * on two #8 pan-head screws, level and 120 mm apart. Rest each wand with the middle of its
 * handle in the right-hand cradle, so it cannot tip.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { wandHolderHardware, type WandHolderParams } from '../wand-holder/index.js';

export const main = (params: WandHolderParams = {}): Geom3[] => wandHolderHardware(params);

export default main;
