/**
 * Model entry (one file = one STL): a small sample of the gothic wand holder's joints, to
 * check the snap fits before printing the panels. Close the two panel pieces along the
 * tongue and groove, snap the key in from behind, and push the cradle through until it clicks.
 * Print in one colour with the panel's settings and no supports.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { wandHolderFitTest, type WandHolderParams } from '../wand-holder/index.js';

export const main = (params: WandHolderParams = {}): Geom3[] => wandHolderFitTest(params);

export default main;
