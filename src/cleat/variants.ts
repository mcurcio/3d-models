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
 * `VARIANTS` is a name → builder registry (the v1 profile names plus the TS-only
 * presets), so every shipped preset can be enumerated. Each key `<name>` must have
 * a model wrapper `src/models/french-cleat-<name>.ts`; scripts/build.ts fails the
 * build when one is missing.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { FrenchCleatParams, HoleSpec } from './params.js';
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
 * back-vertical-8in — 8" (203.2mm) wide, 18mm deep. #8 truss screws in vertical
 * PAIRS, the pair repeated every 3/4" (19.05mm) along the length, boring straight
 * FRONT-to-back: heads recessed on the front (tall) face, exiting the flat back
 * face. Each hole is an explicit counterbore carrying headD:12, headDepth:6 (and
 * NO per-hole screwSpec) so `resolveHoleScrew` resolves 'custom' with the shankD
 * inherited from the #8 global (4.4mm) — a #8 shank with a 12mm-dia × 6mm-deep
 * counterbore that recesses the wide truss head. holesPerRail:0 suppresses the
 * default horizontal front row, so these pair holes are the ONLY holes.
 * plateHeight is raised to 30mm because the back face — where the bores exit — is
 * only as tall as the plate band; it must fit both stacked counterbores (v:8/v:22).
 * Explicit mm placement is used: a `dir:'v'` generator uses vLen=height (48mm) and
 * would place the top hole above the 30mm-tall back face, going off-stock.
 */
const BV8_PITCH = 25.4 * 0.75;   // 19.05mm = 3/4"
const BV8_MIN_MARGIN = 12;       // head radius 6mm + clearance so heads don't overhang the ends
const BV8_PAIR_V = [8, 22];      // vertical pair heights (mm) — unchanged from the 2in model

function backVertical8inHoles(length: number): HoleSpec[] {
  // centered uniform pitch along the length (u); vertical pair (v) at each u.
  const span = Math.floor((length - 2 * BV8_MIN_MARGIN) / BV8_PITCH) * BV8_PITCH;
  const start = (length - span) / 2;
  const n = Math.round(span / BV8_PITCH) + 1;
  const holes: HoleSpec[] = [];
  for (let i = 0; i < n; i++) {
    const u = start + i * BV8_PITCH;
    for (const v of BV8_PAIR_V) {
      holes.push({ face: 'front', u, v, units: 'mm', type: 'counterbore', headD: 12, headDepth: 6 });
    }
  }
  return holes;
}

export const BACK_VERTICAL_8IN: Partial<FrenchCleatParams> = {
  length: 203.2,         // 8" wide
  cleatThickness: 18,    // depth
  bevelAngle: 45,
  plateHeight: 30,       // tall enough that both through-bores exit on the flat back face
  holesPerRail: 0,       // suppress synthesized front row
  screwSpec: '#8',
  // Vertical #8 truss-screw pairs repeated every 3/4" along the length, boring straight
  // FRONT-to-back: heads recessed on the front (tall) face, exiting the flat back face.
  holes: backVertical8inHoles(203.2),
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

/**
 * frame-hanger — picture-frame toe-screw hanger. Two stacked angled #8 toe screws
 * (`counterboreCountersink`) entering the tall FRONT face and exiting the CENTER of a
 * side end face, each with a drill-access counterbore + a countersink cone seated at
 * its bottom. Handedness is the SIGN of tiltV; entry `u` is mirrored about L/2 so the
 * left/right pair are exact geometric mirrors (identical W/D/X_exit). `units:'mm'` is
 * MANDATORY on each hole — the default 'frac' would read u=8 as a fraction and throw
 * off-face at the assertHard side-exit check (design §4.1).
 */
const FRAME_HANGER_LENGTH = 30;

function frameHangerHoles(handSign: 1 | -1): HoleSpec[] {
  const u = handSign > 0 ? 7.72 : FRAME_HANGER_LENGTH - 7.72;   // mirror about Z = L/2
  const tiltV = handSign * 68;
  return [10, 22].map((v): HoleSpec => ({
    face: 'front', type: 'counterboreCountersink', units: 'mm', u, v, tiltV,
    // 1/8" (3.175mm) deeper counterbore than the 6.35mm (1/4") default: the deeper
    // head seat pushes the screw tip 1/8" further out the side exit.
    protrusion: 9.525,
  }));
}

const FRAME_HANGER_BASE: Partial<FrenchCleatParams> = {
  length: FRAME_HANGER_LENGTH,
  cleatThickness: 18,
  bevelAngle: 45,
  plateHeight: 30,
  holesPerRail: 0,
  screwSpec: '#8',
};

/** frame-hanger-right — tiltV +68°, exits endB (Z=L); entry u=7.72. */
export const FRAME_HANGER_RIGHT: Partial<FrenchCleatParams> = {
  ...FRAME_HANGER_BASE,
  holes: frameHangerHoles(1),
};

/** frame-hanger-left — tiltV −68°, exits endA (Z=0); entry u=L−7.72, the mirror of right. */
export const FRAME_HANGER_LEFT: Partial<FrenchCleatParams> = {
  ...FRAME_HANGER_BASE,
  holes: frameHangerHoles(-1),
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

export function frenchCleatBackVertical8in(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...BACK_VERTICAL_8IN, ...overrides });
}

export function frenchCleatFrontAngled4in(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...FRONT_ANGLED_4IN, ...overrides });
}

export function frenchCleatSideMount1in(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...SIDE_MOUNT_1IN, ...overrides });
}

export function frenchCleatFrameHangerRight(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...FRAME_HANGER_RIGHT, ...overrides });
}

export function frenchCleatFrameHangerLeft(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...FRAME_HANGER_LEFT, ...overrides });
}

/** name → builder registry, mirroring the v1 profile names. */
export const VARIANTS: Record<string, (overrides?: Partial<FrenchCleatParams>) => Geom3> = {
  'wall-standard': frenchCleatWallStandard,
  'object-standard': frenchCleatObjectStandard,
  'heavy-shelf': frenchCleatHeavyShelf,
  'picture-frame': frenchCleatPictureFrame,
  'wall-standard-printed': frenchCleatWallStandardPrinted,
  'back-vertical-8in': frenchCleatBackVertical8in,
  'front-angled-4in': frenchCleatFrontAngled4in,
  'side-mount-1in': frenchCleatSideMount1in,
  'frame-hanger-right': frenchCleatFrameHangerRight,
  'frame-hanger-left': frenchCleatFrameHangerLeft,
};
