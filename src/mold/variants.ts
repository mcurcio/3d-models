/**
 * Named split-mold presets — sparse overrides on `DEFAULTS`, one per shipped
 * assembly. Each preset drives every part (shell halves, base plate, riser) so the
 * parts always match; model wrappers in src/models/ build one STL per part.
 */

import type { SplitMoldParams } from './params.js';

/** 85 mm cavity, 30 mm deep — the shared size of the 85x30 presets below. */
const MOLD_85X30: SplitMoldParams = {
  diameter: 85,
  height: 30,
};

/**
 * 85x30 with one cable gap on each seam 10 mm above the casting floor:
 * Ø3 on the right, Ø5 on the left.
 */
export const MOLD_85X30_CABLE: SplitMoldParams = {
  ...MOLD_85X30,
  cableGaps: [
    { side: 'right', z: 10, diameter: 3 },
    { side: 'left', z: 10, diameter: 5 },
  ],
};

/**
 * 85x30 with a single Ø8 cable exit on the right seam, its bottom edge 5 mm above
 * the casting floor (centre at 5 + 8/2 = 9 mm).
 */
export const MOLD_85X30_CABLE8: SplitMoldParams = {
  ...MOLD_85X30,
  cableGaps: [{ side: 'right', z: 5 + 8 / 2, diameter: 8 }],
};
