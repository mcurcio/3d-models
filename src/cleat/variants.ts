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

/**
 * back-vertical-2in — 2" (50.8mm) wide, 18mm deep. Two counterbores stacked
 * VERTICALLY at mid-width through the BACK (mount) face. holesPerRail:0 suppresses
 * the default horizontal front row, so these two #8 holes are the ONLY holes.
 * plateHeight is raised to 30mm because the back face is only as tall as the plate
 * band — it must fit two stacked counterbores. Explicit mm placement is used: a
 * `dir:'v'` generator uses vLen=height (48mm) and would place the top hole above
 * the 30mm-tall back face, going off-stock.
 */
export const BACK_VERTICAL_2IN: Partial<FrenchCleatParams> = {
  length: 50.8,          // 2" wide
  cleatThickness: 18,    // depth
  bevelAngle: 45,
  plateHeight: 30,       // tall enough that both through-bores exit on the flat back face
  holesPerRail: 0,       // suppress synthesized front row
  screwSpec: '#8',
  // Two screws, one above the other, boring straight FRONT-to-back: heads recessed
  // on the front (tall) face, exiting the flat back face. u = mid-width (Z), v = height (Y).
  holes: [
    { face: 'front', u: 25.4, v: 8,  units: 'mm', type: 'counterbore' },
    { face: 'front', u: 25.4, v: 22, units: 'mm', type: 'counterbore' },
  ],
};

/**
 * front-angled-4in — 4" (101.6mm) wide, 18mm deep. Two angled mounting screws
 * entering the FRONT (tall) face and exiting the CENTER of the BOTTOM — the classic
 * angled wall mount. Each screw is built from TWO explicit holes at the same entry
 * point: a FACE-ALIGNED (straight) counterbore head pocket + a separate angled
 * PLAIN shank. A counterbore tilted coaxially with the bore would open as a slanted
 * recess whose up-slope side is buried under the flat front face — you can't insert
 * a screw head. The straight pocket gives a clean full-circle opening on the front
 * face, while the angled shank exits the bottom center: entry v=8mm, tiltU 41.63°,
 * exit x = 18 - 8/tan(41.63°) = 9 = cleatThickness/2. tiltU is under the ~43.4°
 * front-face thin-wall clamp so it survives. NOTE: the built-in screwTilt param
 * can't produce this — it maps to tiltV (sideways along width), not tiltU (down).
 */
export const FRONT_ANGLED_4IN: Partial<FrenchCleatParams> = {
  length: 101.6,         // 4" wide
  cleatThickness: 18,    // depth
  bevelAngle: 45,
  plateHeight: 16,
  holesPerRail: 0,       // suppress synthesized front row
  screwSpec: '#10',
  // Two angled mounting screws: a true counterbore projected COAXIALLY along the
  // tilt axis (head recess perpendicular to the screw, so the head seats square to
  // it — the angled recess leaning into the material is intended). Entry v=8mm on
  // the tall front face, tiltU 41.63° so the shank exits the CENTER of the bottom:
  // exit x = 18 - 8/tan(41.63°) = 9 = cleatThickness/2. tiltU < front-face clamp ~43.4°;
  // the recess (semi-axis headR/cos41.63 ≈ 6.5mm) stays on the front face, clear of
  // the top and bottom edges.
  holes: [
    { face: 'front', u: 25.4, v: 8, units: 'mm', type: 'counterbore', tiltU: 41.63 },
    { face: 'front', u: 76.2, v: 8, units: 'mm', type: 'counterbore', tiltU: 41.63 },
  ],
};

/**
 * side-mount-1in — 1" (25.4mm) wide, 18mm deep. Two counterbores stacked
 * VERTICALLY through ONE side (the endA end face), bored along the length. The end
 * face is a bevel-cut trapezoid, so both holes are placed by explicit mm to sit in
 * the solid rectangular plate band; a dir:'v' generator would run up into the
 * trapezoid and go off-stock. plateHeight is raised to 30mm to give two #8 heads room.
 */
export const SIDE_MOUNT_1IN: Partial<FrenchCleatParams> = {
  length: 25.4,          // 1"
  cleatThickness: 18,
  bevelAngle: 45,
  plateHeight: 30,       // taller solid band so two side holes fit
  holesPerRail: 0,
  screwSpec: '#8',
  holes: [
    { face: 'endA', u: 9, v: 10, units: 'mm', type: 'counterbore' },
    { face: 'endA', u: 9, v: 22, units: 'mm', type: 'counterbore' },
  ],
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

export function frenchCleatBackVertical2in(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...BACK_VERTICAL_2IN, ...overrides });
}

export function frenchCleatFrontAngled4in(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...FRONT_ANGLED_4IN, ...overrides });
}

export function frenchCleatSideMount1in(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...SIDE_MOUNT_1IN, ...overrides });
}

/** name → builder registry, mirroring the v1 profile names. */
export const VARIANTS: Record<string, (overrides?: Partial<FrenchCleatParams>) => Geom3> = {
  'wall-standard': frenchCleatWallStandard,
  'object-standard': frenchCleatObjectStandard,
  'heavy-shelf': frenchCleatHeavyShelf,
  'picture-frame': frenchCleatPictureFrame,
  'wall-standard-printed': frenchCleatWallStandardPrinted,
  'back-vertical-2in': frenchCleatBackVertical2in,
  'front-angled-4in': frenchCleatFrontAngled4in,
  'side-mount-1in': frenchCleatSideMount1in,
};
