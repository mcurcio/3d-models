/**
 * Model entry (one file = one STL): the gothic wand holder's loose parts on one plate: a
 * narrow and a wide cradle per wand, and the bow-tie keys that join the panel halves.
 * Print in the panel's dark colour, as laid out, with no supports.
 *
 * Assembly: lay the panel halves face down with the seam closed and glue the keys into the
 * three bow-tie pockets. Push each cradle through its slot from behind until its flange
 * sits in the recess (seen from the front: narrow ones left, wide ones right). Hang the
 * panel on two #8 pan-head screws, level and 120 mm apart. Rest each wand with the middle
 * of its handle in the wide cradle, so it cannot tip.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { wandHolderHardware, type WandHolderParams } from '../wand-holder/index.js';

export const main = (params: WandHolderParams = {}): Geom3[] => wandHolderHardware(params);

export default main;
