/**
 * Named split-mold presets — sparse overrides on `DEFAULTS`, one per shipped
 * assembly. Each preset drives every part (shell halves and base plate) so the
 * parts always match; model wrappers in src/models/ build one STL per part.
 */

import type { SplitMoldParams } from './params.js';

/**
 * 85 mm cavity, 20 mm deep, with one cable gap on each seam 10 mm above the
 * casting floor: Ø3 on the right, Ø5 on the left.
 */
export const MOLD_85X20_CABLE: SplitMoldParams = {
  diameter: 85,
  height: 20,
  cableGaps: [
    { side: 'right', z: 10, diameter: 3 },
    { side: 'left', z: 10, diameter: 5 },
  ],
};
