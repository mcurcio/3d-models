/**
 * French cleat — typed configuration surface.
 *
 * Pure types + `const` data ONLY (zero geometry imports) so this file is a
 * dependency-graph root. The discriminated unions here move the whole
 * shape/vocabulary validation surface (v1's Zod `holeSchema`/`generatorSchema`/
 * `featureSchema`) up to compile time. Runtime guardrails still own *values*.
 *
 * Frame of reference (v1 spec): X = thickness (0 = back/mount face, + toward
 * front), Y = height (0 = bottom, + up), Z = length (0..length).
 */

export type Vec3 = readonly [number, number, number];

export type Face = 'back' | 'front' | 'bottom' | 'top' | 'endA' | 'endB' | 'bevel';

export type Units = 'frac' | 'mm';

export type HoleType =
  | 'plain' | 'counterbore' | 'countersink' | 'keyhole'
  | 'slot' | 'captiveNut' | 'insert' | 'tapped'
  | 'counterboreCountersink';

export type ScrewSpecName = 'custom' | 'M3' | 'M4' | 'M5' | 'M6' | '#6' | '#8' | '#10';

/** A through hole's head recess may sit on the placement face or its opposite. NO 'bevel' (v1 S4). */
export type HeadFace = 'front' | 'back' | 'top' | 'bottom' | 'endA' | 'endB';

export type Depth = 'through' | number;

export interface ScrewGeom {
  shankD: number;
  headD: number;
  headDepth: number;
  countersinkAngle: number;
}

/** Per-hole / per-generator screw + clearance overrides (v1 errata E8). */
export interface ScrewOverride {
  screwSpec?: ScrewSpecName;
  shankD?: number;
  headD?: number;
  headDepth?: number;
  countersinkAngle?: number;
  holeClearance?: number;
}

interface HoleCommon extends ScrewOverride {
  face: Face;
  u: number;
  v: number;
  units?: Units;      // default 'frac'
  depth?: Depth;      // default 'through'
  headFace?: HeadFace;
  tiltU?: number;     // face-local degrees (compound if both)
  tiltV?: number;
}

/** Discriminated union over the 9 hole types (frozen). */
export type HoleSpec =
  | (HoleCommon & { type?: 'plain' | 'counterbore' | 'countersink' })
  | (HoleCommon & { type: 'keyhole';    bigD: number; smallD: number; throat: number; dir?: 'u' | 'v' })
  | (HoleCommon & { type: 'slot';       slotLength: number; slotDir?: 'u' | 'v' })
  | (HoleCommon & { type: 'captiveNut'; acrossFlats: number; nutThickness: number; pocketDepth: number })
  | (HoleCommon & { type: 'insert';     insertD: number; insertDepth: number })
  | (HoleCommon & { type: 'tapped';     pilotD: number })
  | (HoleCommon & {
      type: 'counterboreCountersink';
      /** Total screw length (mm). Default 19.05 (#8 × 3/4"). */
      screwLen?: number;
      /** Tip protrusion past the exit face into the frame (mm). Default 6.35 (1/4"). */
      protrusion?: number;
      /** Drill/driver-access floor for the counterbore depth D (mm). Default 10 (req #3). */
      minDrill?: number;
    });

export type HoleOverride = Partial<Omit<HoleSpec, 'u' | 'v' | 'face'>>;

interface GeneratorCommon {
  name: string;
  face: Face;
  marginU?: number;
  marginV?: number;
  hole?: HoleOverride;   // row geometry (type/depth/tilt/screw + type-specific)
  /**
   * Cross-axis seat (v-fraction) for the generated holes (errata TS-1 resolution).
   * The frozen `HoleOverride` Omits `u`/`v`, so a row/grid/midpointsOf generator had
   * no channel to seat its holes on the cross axis — but v1 seats the front/back
   * screw row MID-PLATE (`rowVFrac = plateHeight·0.5 / height`) via a cross-axis `v`.
   * `seatV` restores that seat explicitly. Applies where a row varies along `u`
   * (its cross axis is `v`), to the midpoints holes, and is ignored by a `grid`
   * (which fills `v` via `countV`). Default: face center (0.5).
   */
  seatV?: number;
}

/** Discriminated union over the 4 generator modes (frozen). */
export type GeneratorSpec =
  | (GeneratorCommon & { mode?: 'row';          count?: number; dir?: 'u' | 'v' })
  | (GeneratorCommon & { mode: 'fixedSpacing';  spacing: number; dir?: 'u' | 'v' })
  | (GeneratorCommon & { mode: 'grid';          countU: number; countV: number })
  | (GeneratorCommon & { mode: 'midpointsOf';   ref: string });

/** Discriminated union over the 3 registration features (frozen). */
export type FeatureSpec =
  | { kind: 'endStop';   ends?: 'A' | 'B' | 'both'; height?: number; thickness?: number }
  | { kind: 'alignment'; nubKind?: 'nub' | 'groove'; face?: Face; count?: number;
      size?: number; positions?: number[]; v?: number }
  | { kind: 'restLip';   height?: number; thickness?: number };

/** Every scalar knob + the typed structured lists (frozen). */
export interface FrenchCleatParams {
  // Dimensions
  length?: number;
  cleatThickness?: number;
  // Hook / bevel
  bevelAngle?: number;
  hookRise?: number;
  returnLip?: number;
  hookTip?: 'sharp' | 'chamfer' | 'radius';
  hookTipSize?: number;
  // Plate
  plateHeight?: number;
  plateThickness?: number;
  plateOverhang?: number;
  plateFillet?: number;
  // Screw defaults
  screwSpec?: ScrewSpecName;
  shankD?: number;
  headD?: number;
  headDepth?: number;
  countersinkAngle?: number;
  // Hole generators (were panel scalars)
  holesPerRail?: number;
  edgeMargin?: number;
  backRow?: boolean;
  verticalHoles?: boolean;
  verticalCount?: number;
  screwTilt?: number;
  // Feature (was panel scalar)
  endStop?: boolean;
  endStopHeight?: number;
  // Fit / tolerance
  mateClearance?: number;
  holeClearance?: number;
  // Assembly
  previewPair?: boolean;
  interlock?: number;
  arrayCount?: number;
  arraySpacing?: number;
  // Quality
  fn?: number;
  // Structured lists — typed arrays replace the profileJson text channel
  generators?: GeneratorSpec[];
  holes?: HoleSpec[];
  features?: FeatureSpec[];
}

/** Scalar defaults (mirror v1 PARAMS initials); the structured lists default to []. */
export const DEFAULTS: Required<Omit<FrenchCleatParams, 'generators' | 'holes' | 'features'>> = {
  length: 100,
  cleatThickness: 14,
  bevelAngle: 45,
  hookRise: 0,
  returnLip: 0,
  hookTip: 'sharp',
  hookTipSize: 0,
  plateHeight: 16,
  plateThickness: 0,
  plateOverhang: 0,
  plateFillet: 0,
  screwSpec: 'custom',
  shankD: 4.5,
  headD: 10.5,
  headDepth: 4.5,
  countersinkAngle: 90,
  holesPerRail: 3,
  edgeMargin: 8,
  backRow: false,
  verticalHoles: false,
  verticalCount: 0,
  screwTilt: 0,
  endStop: false,
  endStopHeight: 8,
  mateClearance: 0,
  holeClearance: 0,
  previewPair: false,
  interlock: 20,
  arrayCount: 1,
  arraySpacing: 0,
  fn: 48,
};

/**
 * PLACEHOLDER numbers ("typical, tune at build" — v1 §D). NOT authoritative;
 * validate any preset-reliant variant before shipping. Ported from v1 SCREW_SPECS.
 */
export const SCREW_SPECS: Record<Exclude<ScrewSpecName, 'custom'>, ScrewGeom> = {
  M3:  { shankD: 3.4, headD: 5.5,  headDepth: 3.0, countersinkAngle: 90 },
  M4:  { shankD: 4.5, headD: 7.0,  headDepth: 4.0, countersinkAngle: 90 },
  M5:  { shankD: 5.5, headD: 8.5,  headDepth: 5.0, countersinkAngle: 90 },
  M6:  { shankD: 6.6, headD: 10.0, headDepth: 6.0, countersinkAngle: 90 },
  '#6':  { shankD: 3.8, headD: 6.9, headDepth: 3.5, countersinkAngle: 90 },
  '#8':  { shankD: 4.4, headD: 8.3, headDepth: 4.0, countersinkAngle: 90 },
  '#10': { shankD: 5.1, headD: 9.7, headDepth: 4.5, countersinkAngle: 90 },
};

/** A fully-resolved cleat frame (defaults + sentinels + derived Y landmarks). */
export interface ResolvedConfig {
  length: number;
  cleatThickness: number;
  bevelAngle: number;
  hookRise: number;
  plateHeight: number;
  plateThickness: number;
  plateOverhang: number;
  plateFillet: number;
  returnLip: number;
  hookTip: 'sharp' | 'chamfer' | 'radius';
  hookTipSize: number;
  mateClearance: number;
  holeClearance: number;
  fn: number;
  bevelBaseY: number;
  bevelTopY: number;
  bevelDrop: number;
  backTopY: number;
  apexY: number;
  lipW: number;
  topY: number;
  height: number;
  screw: ScrewGeom;
}

/** A fully-resolved hole (defaults + overrides merged, screw resolved). Engine-internal. */
export interface ResolvedHole {
  face: Face;
  u: number;
  v: number;
  units: Units;
  depth: Depth;
  headFace?: HeadFace;
  type: HoleType;
  tiltU: number;
  tiltV: number;
  screw: ScrewGeom;
  holeClearance?: number;
  bigD?: number;
  smallD?: number;
  throat?: number;
  dir?: 'u' | 'v';
  slotLength?: number;
  slotDir?: 'u' | 'v';
  acrossFlats?: number;
  nutThickness?: number;
  pocketDepth?: number;
  insertD?: number;
  insertDepth?: number;
  pilotD?: number;
  screwLen?: number;
  protrusion?: number;
  minDrill?: number;
  _clampedU?: { from: number; to: number };
  _clampedV?: { from: number; to: number };
}
