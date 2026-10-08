# French Cleat — TypeScript + JSCAD-v2 Code Architecture

Status: **historical — implemented.** This is the design record for the
v1 → TS port. The code under `src/cleat/` is the source of truth; for the
current public surface see `docs/CATALOG.md`, and for decisions made during
implementation see `docs/errata-ts.md`. Sections below were corrected where
they named things that do not exist in the code (variant names, module list,
hole-type count); the rest is preserved as written.

Realizes: the v1 parameter contract and geometry (`french-cleat.jscad` + `lib/`,
both in the separate v1 worktree — not in this repo). This is a
**port, not a redesign** — the geometry logic, face `(u,v)` rule, 8 hole types
(a 9th, `counterboreCountersink`, was added later — see
`docs/design/frame-hanger-design.md`),
generators, features, and guardrails are FROZEN by the v1 spec. What changes is
the *packaging*: a browser-single-file JS monolith becomes a decomposed,
strongly-typed ESM module set under this repo's conventions.

The single biggest structural consequence of the target framework: **the
browser self-containment constraint is gone.** The v1 engine was one 1278-line
`.jscad` file because openjscad.org loads a single file with no imports. This
repo builds models in-process via `tsx scripts/build.ts` with real ESM imports.
That deletes the entire monolith rationale — and with it errata E1 (the
`module.exports`/`require(` substring trap) and E4 (the `@jscad/cli` exit-code
masking). See §5.

---

## 1. Module layout

Model entry `src/models/french-cleat.ts`; engine under a new `src/cleat/`
package. Every file is plain functional TS returning `Geom3` (matching
`rack-ear-under-desk.ts` / `unifi-pro-max-16-under-desk-mount.ts`, NOT the
`Model3d` class hierarchy — the cleat is procedural CSG, not a composable part).

| file | responsibility | key exports |
|------|----------------|-------------|
| `src/cleat/params.ts` | ALL typed config: interfaces, discriminated unions, the screw table, defaults. Pure types + `const` data, zero geometry imports (roots). | `FrenchCleatParams`, `HoleSpec`, `GeneratorSpec`, `FeatureSpec`, `ScrewOverride`, `ResolvedConfig`, `ResolvedHole`, `ScrewGeom`, `Face`, `Units`, `HoleType`, `ScrewSpecName`, `Vec3`, `SCREW_SPECS`, `DEFAULTS` |
| `src/cleat/config.ts` | param → resolved: coerce, screw presets, `0=auto` sentinels, Y landmarks, `mateClearance` bevel-drop, per-hole screw resolution. | `resolveConfig`, `resolveScrewSpec`, `resolveHoleScrew` |
| `src/cleat/faces.ts` | the 7-face `(u,v)` rule + silhouette authority + the world-orient helper. | `faceExtent`, `resolveFacePlacement`, `faceThroughSpan`, `bevelYAt`, `pointOnStock`, `orientTool` |
| `src/cleat/csg.ts` | low-layer CSG helpers shared by body/holes/features (errata TS-4). | `EPS`, `Pt2`, `extrudeSection` |
| `src/cleat/spacing.ts` | shared auto-spacing math for generators/features (errata TS-4). | `autoFracs` |
| `src/cleat/body.ts` | `buildCleatBody` — trapezoid, plate step, overhang, returnLip, hookTip chamfer. Built to MATCH `bevelYAt` in `faces.ts` (the single silhouette authority, E6); it does not import it. | `buildCleatBody` |
| `src/cleat/pocket.ts` | pure axial math for the angled toe-screw `counterboreCountersink` hole, shared by `holes.ts` and `guardrails.ts`, plus the backward angle solver. | `POCKET_DEFAULTS`, `pocketAxialPath`, `pocketSeatDepth`, `pocketExitPoint`, `solveToeScrewAngle`, … |
| `src/cleat/holes.ts` | `buildHoleTool` for all 9 types + frozen compound-tilt order + `headFace` reflection. | `buildHoleTool` |
| `src/cleat/generators.ts` | additive schedule: panel-scalar generators → `profileJson`-equivalent typed `generators[]` → explicit `holes[]`. | `expandGenerator`, `buildSchedule` |
| `src/cleat/guardrails.ts` | `assertHard` (throw), `warnSoft` (console.warn), `clampHoleTilts` (per-face thin-wall). | `assertHard`, `warnSoft`, `clampHoleTilts`, `faceTiltBounds` |
| `src/cleat/features.ts` | endStop / alignment / restLip → `{add, cut}`; panel-scalar endStop synthesis. | `buildFeature`, `buildFeatureList` |
| `src/cleat/assembly.ts` | `buildCleat` compose + `previewPair` + `arrayStrip`. | `buildCleat`, `previewPair`, `arrayStrip` |
| `src/cleat/engine.ts` | `frenchCleat(params)` — the frozen orchestration order (§3.8). | `frenchCleat` |
| `src/cleat/variants.ts` | named presets as `Partial<FrenchCleatParams>` constants (`WALL_STANDARD`, …) + `frenchCleat<Name>` builder fns + `VARIANTS` (name → builder). | `VARIANTS`, `frenchCleatWallStandard`, `frenchCleatObjectStandard`, `frenchCleatHeavyShelf`, `frenchCleatPictureFrame`, `frenchCleatWallStandardPrinted`, `frenchCleatBackVertical8in`, `frenchCleatFrontAngled4in`, `frenchCleatSideMount1in`, `frenchCleatFrameHangerRight`, `frenchCleatFrameHangerLeft` |
| `src/cleat/index.ts` | barrel re-export of the public surface. | (re-exports) |
| `src/models/french-cleat.ts` | model entry: `main`, `default`, optional `getParameterDefinitions`, and re-export of the variant builders. | `main`, `default`, `getParameterDefinitions` |
| `src/models/french-cleat-<name>.ts` | one thin wrapper per `VARIANTS` key (one STL each); `scripts/build.ts` fails if a key has no wrapper. | `main`, `default` |

**Files to MODIFY:** none of the existing framework files are edited. `params.ts`
carries the M3–M6/#6–#10 screw table cleat-local (see §4 — deliberately NOT
merged into `hardware/screws.ts`). `scripts/build.ts` is untouched (auto-discovers
`src/models/french-cleat.ts`).

**Naming note:** `src/cleat/features.ts` and `src/cleat/faces.ts` are distinct
from the existing `src/geometry/features.ts` / `src/geometry/anchors.ts` — no
collision (different dir, imported by path).

---

## 2. Typed config — replacing JSON + Zod

The v1 stack needed Zod because non-scalar profile data traveled as a JSON
string through a declared `text` CLI param (`profileJson`), so shape and
vocabulary had to be validated at runtime. **In TS none of that exists**:
profiles are ordinary typed values passed directly into `frenchCleat(params)`.
Validation splits cleanly:

- **Shape / vocabulary → compile time.** Discriminated unions make "keyhole
  missing `bigD`", "unknown face", "unknown hole type", "bad `headFace`" *type
  errors*, not runtime throws. This moves the whole `holeSchema`/
  `generatorSchema`/`featureSchema` drift surface (v1 §5 risk 2) up the guarantee
  ladder to compile-time — the highest-value win of the port.
- **Values → runtime guardrails.** The existing `assertHard`/`warnSoft`/
  `resolveConfig` throws (off-face, off-stock, negative dims, non-finite u/v,
  stepped-front, plate-thinner-than-recess) carry over verbatim. These are
  *geometric* checks a type cannot express; they stay.

No Zod, no `paramsToZod`, no `holeSchema`, no `profileJson`, no `splitParams`,
no `--flag ""` checkbox quirk, no `stripComments`/`extends` merge engine.

### 2.1 Core types (frozen)

```ts
export type Vec3 = readonly [number, number, number];
export type Face = 'back' | 'front' | 'bottom' | 'top' | 'endA' | 'endB' | 'bevel';
export type Units = 'frac' | 'mm';
export type HoleType =
  | 'plain' | 'counterbore' | 'countersink' | 'keyhole'
  | 'slot' | 'captiveNut' | 'insert' | 'tapped';
export type ScrewSpecName = 'custom' | 'M3' | 'M4' | 'M5' | 'M6' | '#6' | '#8' | '#10';
export type HeadFace = 'front' | 'back' | 'top' | 'bottom' | 'endA' | 'endB'; // NO 'bevel' (v1 S4)
export type Depth = 'through' | number;

export interface ScrewGeom {
  shankD: number; headD: number; headDepth: number; countersinkAngle: number;
}

/** Per-hole / per-generator screw + clearance overrides (v1 errata E8). */
export interface ScrewOverride {
  screwSpec?: ScrewSpecName;
  shankD?: number; headD?: number; headDepth?: number; countersinkAngle?: number;
  holeClearance?: number;
}
```

### 2.2 `HoleSpec` — discriminated union over the hole types

As designed (8 types). The implemented union in `src/cleat/params.ts` adds a
9th arm, `counterboreCountersink` (optional `screwLen` / `protrusion` /
`minDrill`), for the frame-hanger toe screw.

```ts
interface HoleCommon extends ScrewOverride {
  face: Face;
  u: number; v: number;
  units?: Units;      // default 'frac'
  depth?: Depth;      // default 'through'
  headFace?: HeadFace;
  tiltU?: number; tiltV?: number;   // face-local degrees (compound if both)
}

export type HoleSpec =
  | (HoleCommon & { type?: 'plain' | 'counterbore' | 'countersink' })
  | (HoleCommon & { type: 'keyhole';    bigD: number; smallD: number; throat: number; dir?: 'u' | 'v' })
  | (HoleCommon & { type: 'slot';       slotLength: number; slotDir?: 'u' | 'v' })
  | (HoleCommon & { type: 'captiveNut'; acrossFlats: number; nutThickness: number; pocketDepth: number })
  | (HoleCommon & { type: 'insert';     insertD: number; insertDepth: number })
  | (HoleCommon & { type: 'tapped';     pilotD: number });
```

`countersink` reads `countersinkAngle` from `ScrewOverride`/global; `plain`/
`counterbore`/`countersink` add no positional fields, so they share one arm.

### 2.3 `GeneratorSpec` — discriminated union over the 4 modes (frozen)

`midpointsOf`'s string `spacing:'midpointsOf:<name>'` becomes an explicit
`mode` + `ref`. Fixed pitch and auto-count separate into `fixedSpacing` / `row`.

```ts
export type HoleOverride = Partial<Omit<HoleSpec, 'u' | 'v' | 'face'>>;

interface GeneratorCommon {
  name: string; face: Face;
  marginU?: number; marginV?: number;
  hole?: HoleOverride;   // row geometry (type/depth/tilt/screw + type-specific)
}

export type GeneratorSpec =
  | (GeneratorCommon & { mode?: 'row';          count?: number; dir?: 'u' | 'v' })
  | (GeneratorCommon & { mode: 'fixedSpacing';  spacing: number; dir?: 'u' | 'v' })
  | (GeneratorCommon & { mode: 'grid';          countU: number; countV: number })
  | (GeneratorCommon & { mode: 'midpointsOf';   ref: string });
```

### 2.4 `FeatureSpec` — discriminated union over the 3 features (frozen)

```ts
export type FeatureSpec =
  | { kind: 'endStop';   ends?: 'A' | 'B' | 'both'; height?: number; thickness?: number }
  | { kind: 'alignment'; nubKind?: 'nub' | 'groove'; face?: Face; count?: number;
      size?: number; positions?: number[]; v?: number }
  | { kind: 'restLip';   height?: number; thickness?: number };
```

### 2.5 `FrenchCleatParams` — every scalar knob + typed structured lists (frozen)

```ts
export interface FrenchCleatParams {
  // Dimensions
  length?: number; cleatThickness?: number;
  // Hook / bevel
  bevelAngle?: number; hookRise?: number; returnLip?: number;
  hookTip?: 'sharp' | 'chamfer' | 'radius'; hookTipSize?: number;
  // Plate
  plateHeight?: number; plateThickness?: number; plateOverhang?: number; plateFillet?: number;
  // Screw defaults
  screwSpec?: ScrewSpecName;
  shankD?: number; headD?: number; headDepth?: number; countersinkAngle?: number;
  // Hole generators (were panel scalars)
  holesPerRail?: number; edgeMargin?: number; backRow?: boolean;
  verticalHoles?: boolean; verticalCount?: number; screwTilt?: number;
  // Feature (was panel scalar)
  endStop?: boolean; endStopHeight?: number;
  // Fit / tolerance
  mateClearance?: number; holeClearance?: number;
  // Assembly
  previewPair?: boolean; interlock?: number; arrayCount?: number; arraySpacing?: number;
  // Quality
  fn?: number;
  // Structured lists — typed arrays replace the profileJson text channel
  generators?: GeneratorSpec[];
  holes?: HoleSpec[];
  features?: FeatureSpec[];
}
```

`DEFAULTS: Required<Omit<FrenchCleatParams, 'generators'|'holes'|'features'>>`
mirrors the v1 `PARAMS` initials; the structured lists default to `[]`.

### 2.6 Resolved types (frozen)

```ts
export interface ResolvedConfig {
  length: number; cleatThickness: number; bevelAngle: number; hookRise: number;
  plateHeight: number; plateThickness: number; plateOverhang: number; plateFillet: number;
  returnLip: number; hookTip: 'sharp' | 'chamfer' | 'radius'; hookTipSize: number;
  mateClearance: number; holeClearance: number; fn: number;
  bevelBaseY: number; bevelTopY: number; bevelDrop: number; backTopY: number; apexY: number;
  lipW: number; topY: number; height: number;
  screw: ScrewGeom;
}

/** A fully-resolved hole (defaults + overrides merged, screw resolved). Engine-internal. */
export interface ResolvedHole {
  face: Face; u: number; v: number; units: Units;
  depth: Depth; headFace?: HeadFace; type: HoleType;
  tiltU: number; tiltV: number; screw: ScrewGeom; holeClearance?: number;
  bigD?: number; smallD?: number; throat?: number; dir?: 'u' | 'v';
  slotLength?: number; slotDir?: 'u' | 'v';
  acrossFlats?: number; nutThickness?: number; pocketDepth?: number;
  insertD?: number; insertDepth?: number; pilotD?: number;
  _clampedU?: { from: number; to: number };
  _clampedV?: { from: number; to: number };
}
```

Unlike v1, `ResolvedConfig` carries **no `_profile`** — structured lists no
longer piggyback on config (there is no injection channel to unify); they flow
as explicit typed arguments into `buildSchedule` / `buildFeatureList`.

### 2.7 The screw table (frozen data, cleat-local)

```ts
export const SCREW_SPECS: Record<Exclude<ScrewSpecName, 'custom'>, ScrewGeom> = {
  // PLACEHOLDER numbers ("typical, tune at build" — v1 §D). NOT authoritative;
  // validate any preset-reliant variant before shipping. Ported from v1 SCREW_SPECS.
  M3:  { shankD: 3.4, headD: 5.5,  headDepth: 3.0, countersinkAngle: 90 },
  M4:  { shankD: 4.5, headD: 7.0,  headDepth: 4.0, countersinkAngle: 90 },
  M5:  { shankD: 5.5, headD: 8.5,  headDepth: 5.0, countersinkAngle: 90 },
  M6:  { shankD: 6.6, headD: 10.0, headDepth: 6.0, countersinkAngle: 90 },
  '#6':  { shankD: 3.8, headD: 6.9, headDepth: 3.5, countersinkAngle: 90 },
  '#8':  { shankD: 4.4, headD: 8.3, headDepth: 4.0, countersinkAngle: 90 },
  '#10': { shankD: 5.1, headD: 9.7, headDepth: 4.5, countersinkAngle: 90 },
};
```

### 2.8 Named variants — exported functions (as implemented)

Each preset is a `Partial<FrenchCleatParams>` constant; each builder spreads it
under the caller's overrides; `VARIANTS` maps the profile name to the BUILDER
(not to the params):

```ts
export const WALL_STANDARD: Partial<FrenchCleatParams> = { length: 100, cleatThickness: 14, /* … */ };
export const HEAVY_SHELF: Partial<FrenchCleatParams> = { ...WALL_STANDARD, cleatThickness: 18, /* … */ };

export function frenchCleatWallStandard(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...WALL_STANDARD, ...overrides });
}

export const VARIANTS: Record<string, (overrides?: Partial<FrenchCleatParams>) => Geom3> = {
  'wall-standard': frenchCleatWallStandard,
  // … object-standard, heavy-shelf, picture-frame, wall-standard-printed,
  //   back-vertical-8in, front-angled-4in, side-mount-1in,
  //   frame-hanger-right, frame-hanger-left
};
```

`extends` composition is replaced by TS object spread; `_comment` keys are
replaced by ordinary code comments. **Per-variant STL assets:** every `VARIANTS`
key `<name>` has a thin `src/models/french-cleat-<name>.ts`
(`export const main = (): Geom3 => frenchCleatHeavyShelf();`) — auto-discovered
by `build.ts`, one file = one asset; `build.ts` fails a full build if a key has
no wrapper. `build.ts` does NOT enumerate exported functions.

### 2.9 `getParameterDefinitions()` for the viewer

Emit it (optional, MakerLab-only) exactly like `unifi-*` does — a static array
built from a `PARAM_DEFS` metadata table in the model file. It covers **scalars
only** (the structured lists have no panel representation, same limit as v1).
It carries zero geometry weight; `main`/variants are the real entry points.

---

## 3. Frozen engine signatures

All functions are pure `(…​) => Geom3 | data`. Angles in **degrees** at the API
boundary (matching the v1 spec/params); converted to radians only inside the
transform calls (v2 `rotate*` take radians — see §7).

### 3.1 `config.ts`

```ts
export function resolveConfig(params: FrenchCleatParams): ResolvedConfig;
//   Coerce + defaults, resolve 0=auto sentinels (hookRise→t·tan(bevel);
//   plateThickness→cleatThickness), derive Y landmarks + mateClearance bevelDrop.
//   THROWS on any negative resolved dimension or a mateClearance that inverts the body.

export function resolveScrewSpec(spec: ScrewSpecName, raw: Partial<ScrewGeom>): ScrewGeom;
//   spec!=='custom' → SCREW_SPECS[spec]; else raw (with countersinkAngle default 90).

export function resolveHoleScrew(geom: ResolvedConfig, rec: ScrewOverride): ScrewGeom;
//   Per-hole preset reads SCREW_SPECS; else raw fields ride on geom.screw
//   (unset inherits global). No overrides ⇒ reproduces geom.screw exactly (E8).
```

### 3.2 `faces.ts`

```ts
export function faceExtent(geom: ResolvedConfig, face: Face): { uLen: number; vLen: number };
//   BOUNDING in-plane rectangle — defines the (u,v) fraction frame ONLY.
//   NOT the real silhouette (top degenerate, ends trapezoidal): that is
//   pointOnStock's job (errata E2/E3). THROWS on an unknown face.

export function resolveFacePlacement(
  geom: ResolvedConfig, face: Face, u: number, v: number, units: Units,
): { point: Vec3; inward: Vec3; uAxis: Vec3; vAxis: Vec3 };
//   The single (u,v) rule for all 7 faces; {uAxis,vAxis,inward} orthonormal on
//   every face incl. bevel. Bevel branch rides the mateClearance-lowered slope
//   (backTopY) so bevel holes stay on stock. Off-face is NOT thrown here.

export function faceThroughSpan(geom: ResolvedConfig, face: Face): number;
//   Stock depth a 'through' bore must span along the inward axis for the face.

export function bevelYAt(geom: ResolvedConfig, x: number): number;
//   SINGLE authority for the body top silhouette: bevel diagonal + returnLip rib
//   + hookTip chamfer. buildCleatBody MUST match it; pointOnStock tests against it.

export function pointOnStock(geom: ResolvedConfig, p: Vec3): boolean;
//   True containment test (0..t × 0..L × y≤bevelYAt(x)) — flags degenerate top,
//   high-v trapezoidal ends, high-v short back. Self-corrects if the profile changes.

export function orientTool(
  tool: Geom3, uAxis: Vec3, vAxis: Vec3, inward: Vec3, point: Vec3,
): Geom3;
//   Map a local-frame tool (drill axis = local +Z into material, u=+X, v=+Y) into
//   world via a mat4 whose columns are [uAxis, vAxis, inward, point]. Uses
//   modeling.maths.mat4 + modeling.transforms.transform. REPLACES v1 CSG.Matrix4x4
//   + tool.transform(m). SEE §7 risk 3 (mat4 layout must be verified by the tracer).
```

### 3.3 `body.ts`

```ts
export function buildCleatBody(geom: ResolvedConfig): Geom3;
//   Cross-section polygon in X(thickness)–Y(height), extrudeLinear along +Z by L.
//   Adds: returnLip rib, plate step (pt≷t), plateOverhang, hookTip chamfer cutter.
//   Imports bevelYAt from faces.ts (single silhouette authority, E6).
//   plateFillet + hookTip 'radius' are carried but WARN-not-built (E6; see §5).
//   v2 mapping: CAG.fromPoints(pts).extrude({offset:[0,0,L]})
//            →  extrudeLinear({ height: L }, polygon({ points: pts })).
```

### 3.4 `holes.ts`

```ts
export function buildHoleTool(geom: ResolvedConfig, hole: ResolvedHole): Geom3;
//   Subtractive tool for all 8 types. Positions via resolveFacePlacement, builds
//   in the face-local frame, applies holeClearance, overshoots faces by EPS, and
//   lengthens the bore by 1/(cos tiltU·cos tiltV) so a tilted bore still clears.
//
//   FROZEN tilt composition (v1 C1): in the local frame, rotateY(tiltV) THEN
//   rotateX(tiltU) (both before orientTool). Non-commuting — do not reorder.
//   FROZEN headFace (v1 E8/F2): a through hole whose headFace names the OPPOSITE
//   face reflects the whole tool about z=span/2 (mirrorZ) so the recess moves to
//   the exit end. v2: mirrorZ(geom); rotateX/Y(radians, geom).
//
//   v2 primitive mapping (verify names at impl — node_modules not installed):
//     cylinder({r,h})              → cylinder({ radius, height, segments })
//     cylinder({r1,r2,h}) [cone]   → cylinderElliptic({ height, startRadius:[r,r],
//                                        endRadius:[r2,r2], segments })   (countersink)
//     hex nut                      → cylinder({ radius:R, height, segments: 6 })
//     hull(CAG.circle,CAG.circle).extrude → hull(circle(a), circle(b)) [geom2]
//                                        then extrudeLinear  (slot/keyhole capsule)
```

### 3.5 `generators.ts`

```ts
export function expandGenerator(
  geom: ResolvedConfig, gen: GeneratorSpec, expandedByName: Map<string, ResolvedHole[]>,
): ResolvedHole[];
//   Dispatch on gen.mode: 'row' (auto count) | 'fixedSpacing' (mm pitch) |
//   'grid' (countU×countV) | 'midpointsOf' (ref, reads expandedByName).
//   THROWS if a midpointsOf ref is unknown/not-yet-expanded (cite ref).
//   NOTE: use a Map (not a bare object) so noUncheckedIndexedAccess is satisfied
//   via has()/get() (§7 risk 4).

export function buildSchedule(
  geom: ResolvedConfig, params: FrenchCleatParams, structured: {
    generators?: GeneratorSpec[]; holes?: HoleSpec[];
  },
): ResolvedHole[];
//   Additive order (v1 §E/§G): (1) synthesize front-row / back-row / vertical-holes
//   generators from scalar params (screwTilt → front/back tiltV, C3);
//   (2) append structured.generators; expand all in declared order;
//   (3) append structured.holes verbatim (defaults merged, screw resolved).
//   Generators never replace explicit holes.
```

### 3.6 `guardrails.ts`

```ts
export function clampHoleTilts(geom: ResolvedConfig, holes: ResolvedHole[]): ResolvedHole[];
//   Per-face thin-wall clamp of tiltU/tiltV; records _clampedU/_clampedV for warnSoft.
export function faceTiltBounds(geom: ResolvedConfig, face: Face): { maxU: number; maxV: number };

export function assertHard(geom: ResolvedConfig, holes: ResolvedHole[], features: FeatureSpec[]): void;
//   THROWS: (0) non-finite u/v FIRST (E5); (1) bad headFace; (2) stepped-front
//   plate-band hole (E7); (3) off-face frac/mm; (4) off-stock (pointOnStock, E2/E3).

export function warnSoft(geom: ResolvedConfig, holes: ResolvedHole[], features: FeatureSpec[]): void;
//   console.warn: tilt clamp fired, centers within shankD, recess deeper than stock.
```

### 3.7 `features.ts`

```ts
export function buildFeature(geom: ResolvedConfig, feature: FeatureSpec): { add: Geom3 | null; cut: Geom3 | null };
//   endStop tabs / restLip shelf → add; alignment nub → add, groove → cut.
//   Uses orientTool (from faces.ts) for alignment placement.
export function buildFeatureList(geom: ResolvedConfig, params: FrenchCleatParams, features: FeatureSpec[]): FeatureSpec[];
//   Synthesize panel endStop (both ends) then append params.features verbatim.
```

### 3.8 `assembly.ts` + `engine.ts`

```ts
export function buildCleat(geom: ResolvedConfig, holes: ResolvedHole[], features: FeatureSpec[]): Geom3;
//   body + feature adds − (hole tools ∪ feature cuts). colorize optional (§4).
export function previewPair(cleat: Geom3, interlock: number): Geom3;   // same part rotateZ(π), offset +Y
export function arrayStrip(cleat: Geom3, count: number, spacing: number): Geom3;

export function frenchCleat(params: FrenchCleatParams): Geom3;
//   FROZEN order (v1 §3.8): resolveConfig → buildSchedule → clampHoleTilts →
//   buildFeatureList → assertHard → warnSoft → buildCleat → assembly wrap
//   (previewPair if params.previewPair; else arrayStrip if arrayCount>1; else single).
```

### 3.9 `src/models/french-cleat.ts`

```ts
export function main(params: FrenchCleatParams = {}): Geom3;   // default: single wall-standard cleat (asset = one part)
export default main;
export function getParameterDefinitions(): ParameterDefinition[];  // optional, scalars only
export { frenchCleatWallStandard, /* … every frenchCleat<Name> builder … */, VARIANTS } from '../cleat/index.js';
```

`main` defaults to a **single** cleat (a built STL asset is one part, per the v1
`previewPair`-off-for-builds rule). `frenchCleat({ previewPair: true })` (or a
`frenchCleatPair` wrapper) shows the interlocking mate.

---

## 4. Reuse map applied

| engine piece | framework primitive reused | built new (where) |
|--------------|----------------------------|-------------------|
| body trapezoid / plate / lip / chamfer | `primitives.polygon` + `extrusions.extrudeLinear` (the `rack-ear` trapezoid idiom), `booleans.union/subtract` | winding/orientation logic — `body.ts` |
| plain bore, counterbore pocket, insert/tapped bores | `primitives.cylinder` | `holes.ts` |
| **counterbore pocket** | `primitives.cylinder` recess (shank ∪ head cylinder) | `holes.ts` — NOT `hardware/screws.ts` (see below) |
| countersink cone | `primitives.cylinderElliptic` (v2 has no `cylinder{r1,r2}`) | `holes.ts` |
| **keyhole / slot (hull)** | `hulls.hull` + `primitives.circle` + `extrudeLinear` | `holes.ts` capsule helper |
| captiveNut hex pocket | `primitives.cylinder({segments:6})` | `holes.ts` |
| face→world orient | `maths.mat4` + `transforms.transform` | `orientTool` in `faces.ts` |
| tilt / mirror / assembly | `transforms.rotateX/Y/Z`, `mirrorZ`, `translate`, `rotate` | direct |
| **M5 / M6 (and #6–#10) specs** | — | `SCREW_SPECS` table in `params.ts` |
| color | `colors.colorize([r,g,b], geom)` (0..1 floats; replaces v1 `.setColor([0..255])`) | `assembly.ts` (optional) |

**Deliberately NOT reused — `hardware/screws.ts`:**
- `countersunkScrewHole(threadDia, headDia, headDepth, depth)` builds only a
  conical countersunk hole via the `Screw`/`ScrewBuilder` class hierarchy, bored
  along a fixed axis with no face-local placement, clearance, tilt, or the other
  7 hole shapes. Adapting it would fight its abstraction; the cleat's
  `buildHoleTool` is procedural over a face frame. Keep cleat-local.
- `Screws.m3*/m4*` / the `Screw` class model a *physical screw* (threads+shank+
  head+tip as renderable solids). The cleat needs *hole tools* + a numeric
  shank/head/depth/angle table. Different concept — do **not** extend
  `hardware/screws.ts` with M5/M6; put them in the cleat's `SCREW_SPECS`. If a
  future task wants a shared screw-dimensions registry, that is its own refactor
  with ≥2 real consumers, not a speculative merge now.
- `holePatterns.linearX/linearY` / `mountingHoles` assume a flat XY face and a
  `Position2D[]`; the cleat places on 7 faces by `(u,v)` fraction. Not applicable.

---

## 5. Errata reconciliation

| v1 erratum | v2 disposition | rationale |
|------------|----------------|-----------|
| **E1** module.exports/`require(` substring trap; hoisted `paramsList()`/`screwSpecs()` | **DROP** | No browser single-file loader, no `isCommonJsModule`. Real ESM `export`. The entire hoisting/computed-key workaround disappears; `SCREW_SPECS`/`DEFAULTS` are plain `const`. |
| **E2** faceExtent bevel-aware; off-stock hard error | **CARRY** | Geometric truth independent of language. Port `bevelYAt`/`pointOnStock` + `assertHard` off-stock check. |
| **E3** containment predicate, not in faceExtent's return | **CARRY** | `faceExtent` stays the bounding-rect frac frame; `pointOnStock` does real containment. Same split. |
| **E4** `@jscad/cli` exits 0 on throw; `renderStl` must detect missing file | **DROP** | Failure class is structurally impossible here: `build.ts` `await import`s and calls `main` in-process; a guardrail `throw` is a real rejection that `build.ts` already surfaces (`process.exitCode = 1` / `process.exit(1)`). No CLI subprocess, no stderr parsing, no ENOENT masking. (Guarantee moves from convention → in-process propagation.) |
| **E5** non-finite u/v hangs CSG; assertHard finite-check first | **CARRY as runtime guard** | Types narrow but don't eliminate: `NaN` is a `number`, and `noUncheckedIndexedAccess` array math (`refUmm[m]`) can yield `undefined`→`NaN`. Keep the finite check FIRST in `assertHard`. |
| **E6** plateFillet + hookTip 'radius' deferred | **KEEP DEFERRED — but now feasible in v2** | v2 `expansions.offset`/`roundedRectangle` make a true cross-section fillet cheap and robust (unlike CSG.js v1, where E6 was a wedging risk). Still out of the initial *port* scope (port geometry, don't grow features). Warn-not-build as v1; note in the doc that a v1.1 bead is now low-risk (round the plate↔hook corner of the body polygon, or `offset({corners:'round'})`). hookTip 'chamfer' ships. |
| **E7** stepped plate desyncs front placement; hard-guarded | **CARRY the guard** | Same single-plane `front` model (`X=cleatThickness`). Keep the `assertHard` front-band throw. True stepped-front placement remains v1.1. |
| **E8** per-hole screw/clearance overrides; headFace; dead global tilt removed | **CARRY** | `resolveHoleScrew`, per-hole `holeClearance`, `headFace` mid-plane reflection all port. In TS these are typed optional fields on `HoleSpec`/`ScrewOverride`; the "dead global tiltU/tiltV" simply never exist in `FrenchCleatParams` (screwTilt is the only tilt scalar). |

Net: **E1 and E4 drop** (both were `@jscad/cli`/browser packaging artifacts);
**E2, E3, E5, E7, E8 carry** (geometry/value truth); **E6 stays deferred** but
is flagged as now-cheap in v2.

---

## 6. Dependency DAG + tracer

Blocking edges `A → B` = A lands before B. Serialized dispatch, one implementer
at a time. Roots are pure data/types.

```
Roots:
  B1  params.ts     (types, discriminated unions, SCREW_SPECS, DEFAULTS)   [-]
  B2  config.ts     (resolveConfig, resolveScrewSpec, resolveHoleScrew)     [B1]

Layer 1:
  B3  faces.ts      (faceExtent, resolveFacePlacement, faceThroughSpan,
                     bevelYAt, pointOnStock, orientTool)                     [B1,B2]

Layer 2:
  B4  body.ts       (buildCleatBody)                                        [B2,B3]
  B5  holes.ts      (buildHoleTool — all 8 types + tilt/headFace; 9th added later) [B2,B3]
  B6  generators.ts (expandGenerator, buildSchedule — additive)            [B2,B3]
  B7  guardrails.ts (assertHard, warnSoft, clampHoleTilts)                 [B2,B3]
  B8  features.ts   (buildFeature, buildFeatureList)                        [B2,B3]

Layer 3:
  B9  assembly.ts   (buildCleat, previewPair, arrayStrip)                   [B4,B5,B8]

Layer 4:
  B10 engine.ts     (frenchCleat orchestration)                            [B2,B6,B7,B8,B9]

Layer 5:
  B11 variants.ts   (VARIANTS + variant fns)                               [B1,B10]
  B12 models/french-cleat.ts (main, default, getParameterDefinitions)
                    + cleat/index.ts barrel                                 [B10,B11]
```

**Bead count: 12 implementation beads** + tracer (thin subset of B1–B6, B7min,
B10, B12) + `tracer-review` + per-layer `coherence:` beads (orchestrator-cut).

### Tracer — smallest real end-to-end slice

Default params → **one cleat body + one counterbore** placed by the front-row
generator (`holesPerRail: 1`) → `Geom3` → STL, through `src/models/french-cleat.ts`
and the REAL `frenchCleat` path (resolveConfig → buildSchedule → clampHoleTilts →
assertHard → buildCleat, single cleat, no preview). No bypass.

Tracer slice = B1 (minimal types + DEFAULTS), B2 (resolveConfig + counterbore
screw), B3 (front placement + bevelYAt/pointOnStock + orientTool), B4 (trapezoid
body), B5 (counterbore only), B6 (front-row `row` mode only), B7 (assertHard:
finite + off-stock), B10 (single-cleat frenchCleat), B12 (main).

Deferred past the tracer: the other 7 hole types, grid/fixedSpacing/midpointsOf
generators, all features, clampHoleTilts breadth, warnSoft, previewPair/array,
variants, getParameterDefinitions.

**Exact commands:**

```sh
# typecheck (must pass — the compile-time contract IS the shape validator)
npm run typecheck                                             # tsc --noEmit

# build the tracer/model STL  → stl/french-cleat.stl
npm run build:model -- --model=src/models/french-cleat.ts

# raster previews (iso/front/right/top PNGs) → previews/french-cleat-*.png
node scripts/render-stl-preview.mjs stl/french-cleat.stl
```

**Tracer gate:** `npm run typecheck` clean, `stl/french-cleat.stl` produced
non-empty, and the previews show a watertight beveled trapezoid with one
counterbore before any fan-out. (No 3MF gate — the v1 3MF/serializer risk is out
of scope; this repo's `build.ts` emits STL only.)

---

## 7. Costs / risks — where review should focus

1. **`extrudeLinear` winding / 2D-profile orientation (body.ts).** v1
   `CAG.fromPoints` auto-normalized winding; v2 `polygon({points})` needs CCW in
   the XY plane or the extruded solid inverts/vanishes. The trapezoid
   `[[0,0],[t,0],[t,apex],[0,backTop]]`, the returnLip rib, the plate slabs, and
   the hookTip half-plane chamfer cutter all need verified winding. `rack-ear`
   sidesteps this with `polyhedron`+`invert`; the cleat uses `polygon` — review
   the winding of every cross-section and confirm `subtract`/`union` produce
   solid (not shell) results. **Highest body-layer risk.**

2. **Face-local compound tilt + mat4 layout (holes.ts + faces.ts).** Three
   coupled hazards: (a) v2 `rotate*` take **radians**, the v1 spec/params are in
   **degrees** — a missed conversion is a silent 57× error; (b) `orientTool`'s
   `mat4` is column-major with translation at indices 12–14 — the basis columns
   `[uAxis,vAxis,inward,point]` must map local +X→uAxis etc.; a transpose bug
   places holes correctly-positioned but wrongly-oriented; (c) the frozen order
   `rotateY(tiltV)` then `rotateX(tiltU)` about a non-orthogonal bevel basis is
   where any composition mistake shows. The tracer's single front counterbore
   only exercises the trivial case — add a **tilted bevel hole** to the
   post-tracer review batch and confirm it bores inward along the real slope.
   **Highest overall risk.**

3. **`noUncheckedIndexedAccess` (whole engine, sharply in generators.ts).**
   Every array/record index is `T | undefined`: `expandedByName.get(ref)`,
   `refUmm[m]`/`refUmm[m+1]` in midpointsOf, `SCREW_SPECS[spec]`,
   `OPPOSITE_FACE[face]`, `points[i]`. This *helps* (it structurally blocks the
   E5 NaN class) but adds guard code — budget for it and prefer `Map` +
   `has()/get()`, typed lookup helpers, and early throws over `!` assertions.
   Review that no `!` non-null assertion hides a real off-by-one in midpointsOf.

4. **v2 primitive substitutions (holes.ts).** `cylinder({r1,r2})` → 
   `cylinderElliptic` for the countersink cone; hex via `cylinder({segments:6})`;
   `hull` on geom2 circles then `extrudeLinear` for slot/keyhole capsules (or
   hull two 3D cylinders — reviewer should confirm the chosen form is watertight,
   not a thin shell). Confirm exact v2 export names at implementation
   (node_modules is not installed in this worktree; names above are the standard
   `@jscad/modeling@2` surface and are used by `rack-ear`).

5. **Silhouette-authority coupling (body.ts ↔ faces.ts).** E6's invariant — the
   body mesh and `bevelYAt` must agree or the off-stock guardrail desyncs — now
   spans a **module boundary** (`body.ts` imports `bevelYAt` from `faces.ts`).
   That is a strength (one authority, enforced by import) but a coherence bead
   must check any new top/bevel feature touches both.

6. **Minor:** `colorize` floats 0..1 vs v1 0..255; `main({})` is the only entry
   `build.ts` calls, so a variant with a guardrail-tripping preset won't be
   caught unless a per-variant model file exists (resolved: every `VARIANTS`
   key ships a wrapper and `build.ts` enforces it); previewPair only faithfully shows rotation-symmetric features (v1
   S6, carried).

**Review focus, priority order:** holes.ts (tilt/radians/mat4/cone) → body.ts
(polygon winding + chamfer cutter + bevelYAt sync) → generators.ts (midpointsOf
under `noUncheckedIndexedAccess`) → guardrails.ts (finite/off-stock/stepped-front
parity with v1) → engine.ts (frozen order).
