/**
 * Model entry — auto-discovered by scripts/build.ts (one file = one asset).
 *
 * Two-piece cylinder mold, parametric port of the "molds standart 20 mm" Bambu
 * project: a split shell with clamp ears along the parting line, a base flange,
 * and the size (cm) embossed on each half. `main` renders both halves of the
 * 75 mm size laid out for printing; pass `{ diameter }` for any other size
 * (`SOURCE_SIZES_MM` lists the ones the source project shipped).
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { DEFAULTS, splitMold, type SplitMoldParams } from '../mold/index.js';

export { splitMold, splitMoldHalf, SOURCE_SIZES_MM } from '../mold/index.js';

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
  { name: 'labelRelief', type: 'number', initial: DEFAULTS.labelRelief, caption: 'Label relief (mm, 0 = none):' },
  { name: 'fn', type: 'number', initial: DEFAULTS.fn, caption: 'Roundness facets:' },
];
