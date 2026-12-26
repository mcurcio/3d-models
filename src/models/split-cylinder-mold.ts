/**
 * Model entry — auto-discovered by scripts/build.ts (one file = one asset).
 *
 * Two-piece cylinder mold, parametric port of the "molds standart 20 mm" Bambu
 * project: a split shell with clamp ears along the parting line, a base flange,
 * and the size (cm) embossed on each half. `main` renders both halves of the
 * 75 mm size laid out for printing; pass `{ diameter }` for any other size
 * (`SOURCE_SIZES_MM` lists the ones the source project shipped).
 *
 * The mold is an assembly of four printed parts sized by ONE params object:
 * these two halves, the base plate (split-cylinder-mold-base.ts), whose tongue
 * seals the floor, and the riser it sits on (split-cylinder-mold-riser.ts). `splitMoldAssembly(params)` gives the closed mold
 * for previewing; it is not a print layout.
 *
 * Cable pass-throughs sit on the seams, any number per side (code-only, like
 * the cleat's hole lists):
 *   splitMold({ cableGaps: [
 *     { side: 'right', z: 20, diameter: 6 },
 *     { side: 'right', z: 50, diameter: 8 },
 *     { side: 'left', z: 35, diameter: 5 },
 *   ] })
 * `z` is the hole centre above the casting floor; the base is unaffected.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { DEFAULTS, splitMold, type SplitMoldParams } from '../mold/index.js';

export { splitMold, splitMoldHalves, moldBase, moldRiser, splitMoldAssembly, SOURCE_SIZES_MM } from '../mold/index.js';

export function main(params: SplitMoldParams = {}): Geom3[] {
  return splitMold(params);
}

export default main;

interface ParameterDefinition {
  name: keyof SplitMoldParams;
  type: 'number';
  initial: number;
  caption: string;
}

export const getParameterDefinitions = (): ParameterDefinition[] => [
  { name: 'diameter', type: 'number', initial: DEFAULTS.diameter, caption: 'Cavity diameter (mm):' },
  { name: 'height', type: 'number', initial: DEFAULTS.height, caption: 'Overall height (mm):' },
  { name: 'wallThickness', type: 'number', initial: DEFAULTS.wallThickness, caption: 'Wall thickness (mm):' },
  { name: 'flangeReach', type: 'number', initial: DEFAULTS.flangeReach, caption: 'Flange/ear reach from cavity (mm):' },
  { name: 'flangeThickness', type: 'number', initial: DEFAULTS.flangeThickness, caption: 'Flange thickness (mm):' },
  { name: 'earThickness', type: 'number', initial: DEFAULTS.earThickness, caption: 'Ear thickness (mm):' },
  { name: 'baseThickness', type: 'number', initial: DEFAULTS.baseThickness, caption: 'Base plate thickness (mm):' },
  { name: 'baseHeight', type: 'number', initial: DEFAULTS.baseHeight, caption: 'Base height, plate + riser (mm):' },
  { name: 'riserInset', type: 'number', initial: DEFAULTS.riserInset, caption: 'Riser inset from plate edge, clip reach (mm):' },
  { name: 'riserPins', type: 'number', initial: DEFAULTS.riserPins, caption: 'Riser locating pins (0 = none):' },
  { name: 'sealClearance', type: 'number', initial: DEFAULTS.sealClearance, caption: 'Seal groove clearance per side (mm):' },
  { name: 'labelRelief', type: 'number', initial: DEFAULTS.labelRelief, caption: 'Label relief (mm, 0 = none):' },
  { name: 'fn', type: 'number', initial: DEFAULTS.fn, caption: 'Roundness facets:' },
];
