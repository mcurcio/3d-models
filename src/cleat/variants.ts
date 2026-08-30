/**
 * Named variant presets — the TS port of the v1 `profiles/*.json` parameter sets.
 *
 * Each preset is a `Partial<FrenchCleatParams>` of sparse overrides (the unset
 * scalars fall back to engine `DEFAULTS`, exactly like a v1 sparse profile). The
 * v1 `extends: "wall-standard"` chain is replaced by TS object spread: every
 * derived preset spreads `WALL_STANDARD` first, then its own overrides. The v1
 * `_comment` documentation keys become ordinary code comments.
 *
 * Builder functions return a `Geom3` through the real `frenchCleat` path and take
 * an optional final `overrides` object (the "dial it in, then hand-edit" flow).
 * `VARIANTS` is a name → builder registry mirroring the v1 profile names, so the
 * five shipped presets can be enumerated (e.g. by per-asset model wrappers).
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { FrenchCleatParams } from './params.js';
import { frenchCleat } from './engine.js';

/**
 * wall-standard — role-free base cleat: 100mm long, 14mm stock, a 3-hole front
 * row of M4 counterbores. This is the WALL piece; the OBJECT piece is the same
 * part rotated 180° to interlock. (v1 profiles/wall-standard.json)
 */
export const WALL_STANDARD: Partial<FrenchCleatParams> = {
  length: 100,
  cleatThickness: 14,
  bevelAngle: 45,
  plateHeight: 16,
  screwSpec: 'M4',
  holesPerRail: 3,
  edgeMargin: 10,
};

/**
 * object-standard — wall-standard plus vertical top-down mounting holes through
 * the bottom PLATE (the up-facing top once the part is rotated 180° to mate).
 * verticalCount 0 = auto: at the midpoints of the front row (collision-free).
 * (v1 profiles/object-standard.json)
 */
export const OBJECT_STANDARD: Partial<FrenchCleatParams> = {
  ...WALL_STANDARD,
  verticalHoles: true,
  verticalCount: 0,
};

/**
 * heavy-shelf — thicker 18mm stock, taller 20mm plate, five M6 counterbore
 * screws across the front row for a high-load mount.
 * (v1 profiles/heavy-shelf.json)
 */
export const HEAVY_SHELF: Partial<FrenchCleatParams> = {
  ...WALL_STANDARD,
  cleatThickness: 18,
  plateHeight: 20,
  screwSpec: 'M6',
  holesPerRail: 5,
};

/**
 * picture-frame — small: 60mm long, thin 8mm stock, short 12mm plate, two M3
 * screws for light wall art. (v1 profiles/picture-frame.json)
 */
export const PICTURE_FRAME: Partial<FrenchCleatParams> = {
  ...WALL_STANDARD,
  length: 60,
  cleatThickness: 8,
  plateHeight: 12,
  screwSpec: 'M3',
  holesPerRail: 2,
  edgeMargin: 8,
};

/**
 * wall-standard-printed — ready-to-print sliding pair: wall-standard with 0.2mm
 * mate clearance on the bevel and 0.2mm hole clearance for print squish. Print
 * two copies; the same part rotated 180° gives the mate.
 * (v1 profiles/wall-standard-printed.json)
 */
export const WALL_STANDARD_PRINTED: Partial<FrenchCleatParams> = {
  ...WALL_STANDARD,
  mateClearance: 0.2,
  holeClearance: 0.2,
};

export function frenchCleatWallStandard(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...WALL_STANDARD, ...overrides });
}

export function frenchCleatObjectStandard(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...OBJECT_STANDARD, ...overrides });
}

export function frenchCleatHeavyShelf(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...HEAVY_SHELF, ...overrides });
}

export function frenchCleatPictureFrame(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...PICTURE_FRAME, ...overrides });
}

export function frenchCleatWallStandardPrinted(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...WALL_STANDARD_PRINTED, ...overrides });
}

/** name → builder registry, mirroring the v1 profile names. */
export const VARIANTS: Record<string, (overrides?: Partial<FrenchCleatParams>) => Geom3> = {
  'wall-standard': frenchCleatWallStandard,
  'object-standard': frenchCleatObjectStandard,
  'heavy-shelf': frenchCleatHeavyShelf,
  'picture-frame': frenchCleatPictureFrame,
  'wall-standard-printed': frenchCleatWallStandardPrinted,
};
