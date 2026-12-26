/**
 * Model entry — auto-discovered by scripts/build.ts (one file = one asset).
 *
 * `main` renders the BASE single cleat (engine `DEFAULTS`: 100mm, 14mm stock, a
 * 3-hole front row of counterbores) — a single printable part, not the preview
 * pair (built assets are one part, per the v1 `previewPair`-off-for-builds rule).
 * Pass `{ previewPair: true }` for the interactive mated-pair view.
 *
 * Every named preset in `VARIANTS` ships as its own model file
 * (french-cleat-<name>.ts) so each yields one STL — scripts/build.ts fails if one
 * is missing. The builder fns are re-exported here for convenience.
 * `getParameterDefinitions()` exposes the scalar knobs to the MakerLab viewer
 * (scalars only — structured holes/generators/features stay code-only, same
 * panel↔JSON split as v1). build.ts ignores it.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { FrenchCleatParams } from '../cleat/params.js';
import { DEFAULTS, frenchCleat } from '../cleat/index.js';

export {
  frenchCleatWallStandard, frenchCleatObjectStandard, frenchCleatHeavyShelf,
  frenchCleatPictureFrame, frenchCleatWallStandardPrinted,
  frenchCleatBackVertical8in, frenchCleatFrontAngled4in, frenchCleatSideMount1in,
  frenchCleatFrameHangerRight, frenchCleatFrameHangerLeft,
  VARIANTS,
} from '../cleat/index.js';

export function main(params: FrenchCleatParams = {}): Geom3 {
  return frenchCleat(params);
}

export default main;

/** A section header row (its `name` is a label, not a param). */
interface GroupDefinition {
  name: string;
  type: 'group';
  caption: string;
}

/**
 * A numeric scalar control. Its `name` is bound to `keyof FrenchCleatParams`, so a
 * param rename (or a typo) is a COMPILE error here rather than silent panel drift —
 * the panel can only expose knobs the engine actually reads.
 */
interface ControlDefinition {
  name: keyof FrenchCleatParams;
  type: 'number';
  initial?: number;
  caption: string;
}

type ParameterDefinition = GroupDefinition | ControlDefinition;

/**
 * Scalar-only viewer controls, grouped by the v1 panel groups. Choice knobs
 * (screwSpec/hookTip) and booleans (backRow/verticalHoles/endStop/previewPair)
 * and the structured lists have no numeric-scalar representation and are omitted
 * — they are driven in code, matching the v1 panel↔JSON split.
 *
 * `endStopHeight` is a numeric scalar but is intentionally omitted: it is inert
 * unless the code-driven boolean `endStop` is true (which the panel cannot toggle),
 * so exposing it alone would be a control that does nothing in the default build.
 */
export const getParameterDefinitions = (): ParameterDefinition[] => [
  { name: 'grpDimensions', type: 'group', caption: 'Dimensions' },
  { name: 'length', type: 'number', initial: DEFAULTS.length, caption: 'Overall length (mm):' },
  { name: 'cleatThickness', type: 'number', initial: DEFAULTS.cleatThickness, caption: 'Stock thickness (mm):' },

  { name: 'grpHookBevel', type: 'group', caption: 'Hook / bevel' },
  { name: 'bevelAngle', type: 'number', initial: DEFAULTS.bevelAngle, caption: 'Bevel angle (deg, 1..89):' },
  { name: 'hookRise', type: 'number', initial: DEFAULTS.hookRise, caption: 'Hook rise (mm, 0 = auto):' },
  { name: 'returnLip', type: 'number', initial: DEFAULTS.returnLip, caption: 'Return lip (mm, 0 = none):' },
  { name: 'hookTipSize', type: 'number', initial: DEFAULTS.hookTipSize, caption: 'Hook-tip chamfer size (mm):' },

  { name: 'grpPlate', type: 'group', caption: 'Plate' },
  { name: 'plateHeight', type: 'number', initial: DEFAULTS.plateHeight, caption: 'Mounting-band height (mm):' },
  { name: 'plateThickness', type: 'number', initial: DEFAULTS.plateThickness, caption: 'Plate thickness (mm, 0 = auto):' },
  { name: 'plateOverhang', type: 'number', initial: DEFAULTS.plateOverhang, caption: 'Plate overhang each end (mm):' },

  { name: 'grpScrew', type: 'group', caption: 'Screw (custom spec)' },
  { name: 'shankD', type: 'number', initial: DEFAULTS.shankD, caption: 'Shank diameter (mm):' },
  { name: 'headD', type: 'number', initial: DEFAULTS.headD, caption: 'Head diameter (mm):' },
  { name: 'headDepth', type: 'number', initial: DEFAULTS.headDepth, caption: 'Head recess depth (mm):' },
  { name: 'countersinkAngle', type: 'number', initial: DEFAULTS.countersinkAngle, caption: 'Countersink angle (deg):' },

  { name: 'grpHoles', type: 'group', caption: 'Holes' },
  { name: 'holesPerRail', type: 'number', initial: DEFAULTS.holesPerRail, caption: 'Front-row hole count:' },
  { name: 'edgeMargin', type: 'number', initial: DEFAULTS.edgeMargin, caption: 'Row inset from each end (mm):' },
  { name: 'verticalCount', type: 'number', initial: DEFAULTS.verticalCount, caption: 'Vertical hole count (0 = auto):' },
  { name: 'screwTilt', type: 'number', initial: DEFAULTS.screwTilt, caption: 'Front-row tilt (deg, ±80):' },

  { name: 'grpFit', type: 'group', caption: 'Fit / tolerance' },
  { name: 'mateClearance', type: 'number', initial: DEFAULTS.mateClearance, caption: 'Mating-bevel clearance (mm):' },
  { name: 'holeClearance', type: 'number', initial: DEFAULTS.holeClearance, caption: 'Hole clearance (mm):' },

  { name: 'grpAssembly', type: 'group', caption: 'Assembly' },
  { name: 'interlock', type: 'number', initial: DEFAULTS.interlock, caption: 'Mated-pair offset (mm):' },
  { name: 'arrayCount', type: 'number', initial: DEFAULTS.arrayCount, caption: 'Strip repeat count:' },
  { name: 'arraySpacing', type: 'number', initial: DEFAULTS.arraySpacing, caption: 'Strip pitch (mm, 0 = auto):' },

  { name: 'grpQuality', type: 'group', caption: 'Quality' },
  { name: 'fn', type: 'number', initial: DEFAULTS.fn, caption: 'Roundness facets:' },
];
