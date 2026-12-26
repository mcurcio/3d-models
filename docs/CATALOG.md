# Building-block catalog

Every reusable export in `src/`, grouped by module, with `file:line`, signature,
and purpose. Use it to find a part before writing a new one. Line numbers are
the declaration line at the time of writing; if one has drifted, search for the
symbol name.

All geometry is `Geom3` from `@jscad/modeling` v2, units are millimetres, and
angles at the cleat API are degrees (`@jscad/modeling` transforms take radians).

Contents: [French cleat engine](#french-cleat-engine-srccleat) ·
[Variants](#variants-srccleatvariantsts) ·
[Bespoke model blocks](#bespoke-model-blocks-srcmodels) ·
[Core classes](#core-classes-srccore) · [Anchors](#anchors-srcgeometryanchorsts) ·
[Units](#units-srcunits) · [SKÅDIS](#skådis-srchardwareskadists) ·
[Text and ornament](#text-srctext-and-ornament-srcornament) · [Gothic wand holder](#gothic-wand-holder-srcwand-holder) ·
[Composition examples](#composition-examples) ·
[Being redesigned — do not use yet](#being-redesigned--do-not-use-yet)

---

## French cleat engine (`src/cleat/`)

Import from the barrel `src/cleat/index.ts` (`'../cleat/index.js'` from a
model). `csg.ts`, `spacing.ts` and `pocket.ts` are not re-exported by the
barrel; import them by path.

**Frame** (whole cleat family): X = stock thickness (0 = back/wall face, +
toward front), Y = height (0 = bottom, + up), Z = length (0..`length`). The part
sits in the positive octant; it is not centred.

### Entry point

| Symbol | Where | Signature | Purpose |
|--------|-------|-----------|---------|
| `frenchCleat` | `src/cleat/engine.ts:16` | `(params: FrenchCleatParams) => Geom3` | Build a cleat. Fixed order: resolveConfig → buildSchedule → clampHoleTilts → buildFeatureList → assertHard → warnSoft → buildCleat → optional previewPair / arrayStrip. Throws on hard guardrail failures; `console.warn`s soft ones. |

### Cleat landmarks and which side is which

The cross-section (X–Y) is a quadrilateral: back face X = 0 from Y 0 to
`backTopY`, front face X = `cleatThickness` from Y 0 to `apexY`, and the bevel
joining their tops (it rises toward the front). `resolveConfig(params)`
(`src/cleat/config.ts:60`) returns these as `ResolvedConfig` fields:

| Field | Meaning | Default cleat |
|-------|---------|---------------|
| `plateHeight` | Height of the flat mounting band. | 16 |
| `hookRise` | Bevel rise (0 param = auto `cleatThickness·tan(bevelAngle)`). | 14 |
| `bevelBaseY` / `bevelTopY` | Bevel start at the back (= `plateHeight`) / end at the front (= `plateHeight + hookRise`). | 16 / 30 |
| `bevelDrop` | How far `mateClearance` lowers the bevel (0 without clearance). | 0 |
| `backTopY` / `apexY` | Actual back-top corner / front-top apex after `bevelDrop`. | 16 / 30 |
| `topY` | `apexY + returnLip`. | 30 |
| `height` | Overall Y extent, `max(topY, plateHeight)`. | 30 |
| `cleatThickness`, `plateThickness`, `length` | X depth, plate X depth (0 param = `cleatThickness`), Z length. | 14, 14, 100 |

- **Back (X = 0) is the mount face** — the short side. Screw it to the wall for
  the wall piece. The tall front face points away from the wall, and the bevel
  slopes down toward the wall.
- **The object piece is the same part rotated 180° about Z** (the length axis):
  its back face mounts to the object, its bevel faces down, and it hooks over
  the wall piece. No separate "object" geometry exists — see the comment on
  `WALL_STANDARD` (`src/cleat/variants.ts:22`).
- `previewPair(cleat, interlock)` (`src/cleat/assembly.ts:41`) is
  `union(cleat, translate([0, interlock, 0], rotateZ(Math.PI, cleat)))`; it is a
  viewing aid (`params.previewPair`), not a print layout.
- To give a bespoke part a cleat, union the part against the cleat's back face
  (the part in X ≤ 0), then orient the whole thing with `rotate*`/`translate`
  so the bevel faces down (object piece).

### What a guardrail failure looks like

Geometry that `assertHard` (`src/cleat/guardrails.ts:59`) rejects throws during
`frenchCleat`, and the build reports `❌ Failed to build …` and exits 1. Hole
indices count the synthesized rows first (the default 3-hole front row is
`holes[0..2]`, so your first explicit hole is `holes[3]`):

```
frenchCleat({ holes: [{ face: 'front', u: 1.2, v: 0.5 }] })
→ Error: holes[3] u=1.2 off 'front', must be 0..1
frenchCleat({ holes: [{ face: 'back', u: 0.5, v: 0.9 }] })
→ Error: holes[3] on 'back' does not land on stock — its center is above the bevel line ('back' is bevel-bounded here) — lower v, or use 'front'/'bevel'
```

`warnSoft` only prints, e.g.
`holes[3] and holes[5] centers 1.92mm apart (< shankD 5.1mm) — likely collision`
— treat it as a bug in your layout.

### Params and data (`src/cleat/params.ts`)

| Symbol | Line | What |
|--------|------|------|
| `FrenchCleatParams` | 112 | Every knob; all optional (unset → `DEFAULTS`). Key fields: `length`, `cleatThickness`, `bevelAngle` (0 < a < 90), `plateHeight`, `screwSpec`, `holesPerRail` (0 = no synthesized front row), `edgeMargin`, `backRow`, `verticalHoles`/`verticalCount`, `screwTilt` (→ `tiltV` of the front row), `endStop`/`endStopHeight`, `mateClearance`, `holeClearance`, `previewPair`/`interlock`, `arrayCount`/`arraySpacing`, `fn`, plus structured `holes`, `generators`, `features`. |
| `DEFAULTS` | 160 | Scalar defaults (100 long, 14 thick, 45°, plateHeight 16, 3 holes, `screwSpec: 'custom'`, `fn: 48`, …). |
| `SCREW_SPECS` | 198 | `M3 M4 M5 M6 #6 #8 #10` → `{ shankD, headD, headDepth, countersinkAngle }`. Marked placeholder numbers in the source. |
| `HoleSpec` | 60 | Discriminated union, one arm per hole type (below). Common fields: `face`, `u`, `v`, `units` (`'frac'` default \| `'mm'`), `depth` (`'through'` default \| mm), `headFace`, `tiltU`, `tiltV`, plus per-hole `ScrewOverride`. |
| `HoleType` | 19 | The 9 type names. |
| `GeneratorSpec` | 98 | 4 modes (below). Common: `name`, `face`, `marginU`, `marginV`, `hole` (a `HoleOverride`), `seatV`. |
| `FeatureSpec` | 105 | 3 kinds (below). |
| `HoleOverride` | 77 | Common hole fields only (type/depth/tilt/screw/units) — generators cannot carry type-specific geometry. |
| `ScrewOverride` | 39 | `screwSpec`, `shankD`, `headD`, `headDepth`, `countersinkAngle`, `holeClearance`. |
| `Face` | 15 | `'back' \| 'front' \| 'bottom' \| 'top' \| 'endA' \| 'endB' \| 'bevel'`. |
| `ScrewSpecName`, `Units`, `HeadFace`, `Depth`, `Vec3`, `ScrewGeom` | 24, 17, 27, 29, 13, 31 | Supporting types. |
| `ResolvedConfig`, `ResolvedHole` | 209, 236 | Engine-internal resolved forms (inputs to the low-level builders). |

**Face `(u, v)` rule** (`src/cleat/faces.ts`): origin at each face's
lowest-coordinate corner; +u runs along +Z on the long faces (front, back,
top, bottom, bevel) and along +X on `endA`/`endB`; +v points toward the
higher coordinate (up the slope on `bevel`). `units: 'frac'` scales u/v by
`faceExtent`; `'mm'` uses them directly. `endA` is Z = 0, `endB` is Z = length.

### Hole types (`HoleSpec.type`, built by `buildHoleTool`, `src/cleat/holes.ts:60`)

| `type` | Extra fields | Notes |
|--------|--------------|-------|
| `plain` | — | Straight bore, `shankD`. |
| `counterbore` (default) | — | Flat-bottom head recess `headD` × `headDepth`. Tilt-aware: recess is enlarged so a tilted head still inserts. |
| `countersink` | — | Cone at `countersinkAngle`. |
| `keyhole` | `bigD`, `smallD`, `throat`, `dir?` | Hang-on-a-screw-head slot. |
| `slot` | `slotLength`, `slotDir?` | Capsule slot. |
| `captiveNut` | `acrossFlats`, `nutThickness`, `pocketDepth` | Hex pocket. |
| `insert` | `insertD`, `insertDepth` | Heat-set insert bore. |
| `tapped` | `pilotD` | Pilot hole for self-tapping. |
| `counterboreCountersink` | `screwLen?`, `protrusion?`, `minDrill?` | Angled toe screw that exits an end face (frame hangers). Through only. Math in `pocket.ts`. Needs `units: 'mm'` in practice. |

`headFace` naming the opposite face moves the recess to the exit side. Tilt
order is `rotateY(tiltV)` then `rotateX(tiltU)`. `tiltU` tilts toward ±v (e.g.
down into the bottom); `tiltV` tilts toward ±u (sideways along the length).
`clampHoleTilts` caps tilts per face (except `counterboreCountersink`).

### Generators (`GeneratorSpec.mode`, `src/cleat/generators.ts`)

| `mode` | Fields | Places |
|--------|--------|--------|
| `row` (default) | `count?`, `dir?` (`'u'`) | `count` holes evenly spaced along `dir` between margins. |
| `fixedSpacing` | `spacing` (mm), `dir?` | Holes every `spacing` mm from the margin. |
| `grid` | `countU`, `countV` | countU × countV grid. |
| `midpointsOf` | `ref` | Midpoints of an earlier generator's holes (by `name`). |

| Symbol | Line | Signature | Purpose |
|--------|------|-----------|---------|
| `expandGenerator` | 81 | `(geom, gen, expandedByName) => ResolvedHole[]` | Expand one generator. |
| `buildSchedule` | 158 | `(geom, params, { generators?, holes? }) => ResolvedHole[]` | Synthesized rows (front/back/vertical) + `generators[]` in order + explicit `holes[]` appended. |

### Features (`FeatureSpec.kind`, `src/cleat/features.ts`)

| `kind` | Fields (defaults) | Effect |
|--------|-------------------|--------|
| `endStop` | `ends` (`'both'`), `height` (8), `thickness` (5) | Raised tab across one/both end cross-sections; blocks sideways slide. |
| `restLip` | `height` (6), `thickness` (4) | Shelf along the front-bottom edge, full length. |
| `alignment` | `nubKind` (`'nub'` \| `'groove'`), `face` (`'front'`), `count`, `size` (4), `positions`, `v` (0.5) | Cylindrical nubs (added) or grooves (cut) on a face. |

| Symbol | Line | Signature | Purpose |
|--------|------|-----------|---------|
| `buildFeature` | 36 | `(geom, feature) => { add: Geom3 \| null; cut: Geom3 \| null }` | Geometry for one feature. |
| `buildFeatureList` | 108 | `(geom, params, features) => FeatureSpec[]` | Prepends the `endStop` scalar's feature, then `features`. |

### Lower-level engine functions

| Symbol | Where | Signature | Purpose |
|--------|-------|-----------|---------|
| `resolveConfig` | `src/cleat/config.ts:60` | `(params) => ResolvedConfig` | Defaults, `0 = auto` sentinels, derived Y landmarks; throws on bad dims/angle. |
| `resolveScrewSpec` | `src/cleat/config.ts:16` | `(spec, raw) => ScrewGeom` | Preset lookup or custom fields. |
| `resolveHoleScrew` | `src/cleat/config.ts:37` | `(geom, override) => ScrewGeom` | Per-hole screw (unset fields inherit the global). |
| `faceExtent` | `src/cleat/faces.ts:22` | `(geom, face) => { uLen, vLen }` | Bounding rectangle used for `'frac'` units. |
| `resolveFacePlacement` | `src/cleat/faces.ts:45` | `(geom, face, u, v, units) => { point, inward, uAxis, vAxis }` | World point + local axes for a face coordinate. |
| `faceThroughSpan` | `src/cleat/faces.ts:87` | `(geom, face) => number` | Stock depth a through bore crosses. |
| `bevelYAt` | `src/cleat/faces.ts:109` | `(geom, x) => number` | Top silhouette height at X (single authority). |
| `pointOnStock` | `src/cleat/faces.ts:129` | `(geom, p) => boolean` | Is a world point inside the solid. |
| `orientTool` | `src/cleat/faces.ts:145` | `(tool, uAxis, vAxis, inward, point) => Geom3` | Map a local tool (drill = +Z) onto a face. |
| `buildCleatBody` | `src/cleat/body.ts:33` | `(geom) => Geom3` | Body without holes/features. |
| `buildHoleTool` | `src/cleat/holes.ts:60` | `(geom, hole: ResolvedHole) => Geom3` | Subtractive tool for one hole. |
| `buildCleat` | `src/cleat/assembly.ts:21` | `(geom, holes, features) => Geom3` | body + feature adds − (holes ∪ feature cuts). |
| `previewPair` | `src/cleat/assembly.ts:41` | `(cleat, interlock) => Geom3` | Cleat + its 180°-rotated mate (viewing only). |
| `arrayStrip` | `src/cleat/assembly.ts:47` | `(cleat, count, spacing) => Geom3` | Repeat along +Z. |
| `assertHard` / `warnSoft` | `src/cleat/guardrails.ts:59` / `:178` | `(geom, holes, features) => void` | Throwing / warning checks. |
| `clampHoleTilts`, `faceTiltBounds` | `src/cleat/guardrails.ts:29`, `:19` | | Per-face tilt clamp. |
| `EPS`, `extrudeSection`, `Pt2` | `src/cleat/csg.ts:18`, `:23`, `:20` | `extrudeSection(points: Pt2[], length) => Geom3` | Extrude a CCW XY polygon along +Z; `EPS = 0.1` overshoot. |
| `autoFracs` | `src/cleat/spacing.ts:10` | `(n, len, margin) => number[]` | n evenly spaced fractions between margins. |
| `POCKET_DEFAULTS` | `src/cleat/pocket.ts:22` | `{ screwLen: 19.05, protrusion: 6.35, minDrill: 10 }` | Toe-screw defaults (#8 × 3/4"). |
| `pocketEntryPoint`, `pocketDrillDir`, `pocketAxialPath`, `pocketExitPoint`, `pocketExitThickness`, `pocketSeatDepth`, `pocketSideExitReachable` | `src/cleat/pocket.ts:35`–`98` | `(geom, hole) => …` | Toe-screw axial geometry shared by holes and guardrails. |
| `solveToeScrewAngle` | `src/cleat/pocket.ts:156` | `(target: ToeScrewTarget) => ToeScrewSolution` | Backward solve: desired exit + protrusion → feasible `tiltV` window and entry `u`. |

### Model entry `src/models/french-cleat.ts`

`main(params: FrenchCleatParams = {})` (line 29) builds a single default cleat;
`getParameterDefinitions` (line 66) exposes the numeric knobs to a viewer; the
file re-exports every variant builder and `VARIANTS`.

---

## Variants (`src/cleat/variants.ts`)

Each preset is a `Partial<FrenchCleatParams>`; each builder is
`(overrides?: Partial<FrenchCleatParams>) => Geom3` = `frenchCleat({ ...PRESET, ...overrides })`.
`VARIANTS` (line 270) maps name → builder. Every key `<name>` has a model file
`src/models/french-cleat-<name>.ts`; `scripts/build.ts` fails if one is missing.
Details of the last five: `docs/french-cleat-profiles.md`.

| `VARIANTS` key | Preset (line) | Builder (line) | Shape |
|----------------|---------------|----------------|-------|
| `wall-standard` | `WALL_STANDARD` (27) | `frenchCleatWallStandard` (229) | 100 long, 14 thick, 3× M4 counterbore front row. |
| `object-standard` | `OBJECT_STANDARD` (43) | `frenchCleatObjectStandard` (233) | wall-standard + vertical holes through the bottom. |
| `heavy-shelf` | `HEAVY_SHELF` (54) | `frenchCleatHeavyShelf` (237) | 18 thick, plateHeight 20, 5× M6. |
| `picture-frame` | `PICTURE_FRAME` (66) | `frenchCleatPictureFrame` (241) | 60 long, 8 thick, 2× M3. |
| `wall-standard-printed` | `WALL_STANDARD_PRINTED` (82) | `frenchCleatWallStandardPrinted` (245) | wall-standard + 0.2 mate and hole clearance. |
| `back-vertical-8in` | `BACK_VERTICAL_8IN` (121) | `frenchCleatBackVertical8in` (249) | 203.2 long, #8 vertical pairs every 3/4", front→back. |
| `front-angled-4in` | `FRONT_ANGLED_4IN` (146) | `frenchCleatFrontAngled4in` (253) | 101.6 long, 2× #10 tilted (`tiltU` 41.63°) exiting the bottom. |
| `side-mount-1in` | `SIDE_MOUNT_1IN` (173) | `frenchCleatSideMount1in` (257) | 25.4 long, 2× #8 through `endA`. |
| `frame-hanger-right` | `FRAME_HANGER_RIGHT` (218) | `frenchCleatFrameHangerRight` (261) | 30 long, 2× #8 toe screws, `tiltV` +68°, exit `endB`. |
| `frame-hanger-left` | `FRAME_HANGER_LEFT` (224) | `frenchCleatFrameHangerLeft` (265) | Mirror of right, `tiltV` −68°, exit `endA`. |

---

## Bespoke model blocks (`src/models/`)

**Where shared code goes.** Every file in `src/models/` is built and must export
`main`/default (the build fails with "No 'main' or 'default' export" otherwise),
so a helpers-only file cannot live there. A model file may additionally export
reusable `<part>Block(placement?)` / `<part>Cutters()` functions, which other
models import (below). A self-contained engine with its own types gets its own
`src/<domain>/` directory with an `index.ts` barrel, as `src/cleat/` does; unit
math belongs in `src/units/`. There is no `src/lib/`, and a shared CSG-helper
layer (for `withPlacement`, `centerBetween`, and the like, currently copied in
`power-supply-under-desk-mount.ts` and `rack-ear-under-desk.ts`) is being
designed — until it lands, keep small geometry helpers local to the model file.

**Holes in a bespoke block.** `buildHoleTool` is cleat-bound: it takes a
`ResolvedConfig` and `ResolvedHole` and places tools via the cleat's face
`(u, v)` rule, so it cannot drill an arbitrary block yet. Build cutters
yourself from `cylinder`s (see "A bespoke block with holes" below), sized from
`SCREW_SPECS` if you want the same screw table as the cleats.

Models whose parts are exported so another model can reuse them. Importing a
model file from another model is fine — `build.ts` builds each file on its own.

### `src/models/power-supply-under-desk-mount.ts`

Frame: X = width (centred), Y = depth (centred), Z up; the desk underside is
Z = 0 and the part hangs below it (built bounds z −48.45..0). Block functions
take an optional `placement?: { offset?: [x, y, z] }` (a translate). Cutters
return arrays to spread into `subtract`.

| Symbol | Line | Signature | Purpose |
|--------|------|-----------|---------|
| `powerSupplyUnderDeskMountSpec` | 22 | `const` | All dimensions (inside box 70×70×31.75, walls 3, flange 24×4, …). |
| `boxFloorBlock` | 128 | `(placement?) => Geom3` | Tray floor. |
| `boxSideWallsBlock` | 138 | `(placement?) => Geom3` | Tray walls. |
| `leftDeskFlangeBlock` / `rightDeskFlangeBlock` | 179 / 198 | `(placement?) => Geom3` | Screw-to-desk flanges. |
| `rearSwitchSupportLedgeBlock` | 202 | `(placement?) => Geom3` | Rear ledge. |
| `screwHoleCutters` | 221 | `() => Geom3[]` | Four flange screw holes. |
| `cableChannelCutters` | 252 | `() => Geom3[]` | Side and rear cable slots. |
| `powerSupplyUnderDeskMountBlocks` | 297 | `() => Record<string, Geom3>` | All blocks by name. |
| `powerSupplyUnderDeskMount` | 307 | `() => Geom3` | Blocks unioned minus cutters. |

### `src/models/rack-ear-under-desk.ts`

Frame: measured from `assets/Rack_Ear.stl`; all-positive coordinates
(built bounds x 4..60, y −2..20, z 0..46.8), desk flange on top at z 42.8..46.8.
Same `placement?` convention as above.

| Symbol | Line | Signature | Purpose |
|--------|------|-----------|---------|
| `measuredRackEar` | 34 | `const` | Measured min/max boxes for each part. |
| `sidePlateBlock`, `deviceRetentionInsetBlock`, `deskFlangeBlock` | 251, 255, 259 | `(placement?) => Geom3` | Rounded plate parts. |
| `rootGussetBlock`, `fullRootGussetBlock` | 263, 308 | `(placement?) => Geom3` | Gusset under the flange (segmented around screws / one piece). |
| `rootGussetSegmentBlock`, `rootGussetSegmentBlocks` | 267, 280 | `(xMin, xMax, placement?) => Geom3`, `() => Geom3[]` | Gusset pieces. |
| `leftSideEdgeWebBlock`, `rightSideEdgeWebBlock` | 321, 334 | `(placement?) => Geom3` | Edge webs. |
| `deviceSlotCutters`, `deskScrewHoleCutters`, `deskScrewClearanceCutters`, `deskMountSlotCutters` | 347, 360, 372, 383 | `() => Geom3[]` | Cutters. |
| `rackEarUnderDeskBlocks` | 390 | `() => Record<string, Geom3>` | Blocks by name. |
| `rackEarUnderDesk`, `mirroredRackEarUnderDesk` | 399, 410 | `() => Geom3`, `(axis: 'x'\|'y'\|'z' = 'x') => Geom3` | Finished part / mirrored copy. |

### `src/models/unifi-pro-max-16-under-desk-mount.ts`

| Symbol | Line | Signature | Purpose |
|--------|------|-----------|---------|
| `UnderDeskMountParams` | 16 | interface | Device size, clearances, flange/shelf/lip, holes. |
| `getParameterDefinitions` | 79 | `() => ParameterDefinition[]` | Viewer knobs. |
| `unifiProMax16UnderDeskMountAssembly` | 184 | `(params?) => Geom3` | Both brackets in installed position (flange z 0..5, wall and shelf below). |
| `unifiProMax16UnderDeskMount` | 193 | `(params?) => Geom3` | Both brackets laid flat for printing (bounds start at 0,0,0). |

`src/index.ts` re-exports `core`, `units`, `geometry`, `patterns`, `hardware`
and uses this model as its `main`. It is not in `src/models/`, so it is not built.

### `src/models/doorbell-bracket.ts`

`doorbellBracket(): Geom3` (line 78, default export). Centred in X/Y, z 0..6.

### `src/models/skadis-test-plate.ts`

`SkadisTestPlate` (line 24, an `AnchoredModel`; options `width`, `height`,
`thickness`), `skadisTestPlate` (108), `skadisTestPlateSmall` (113). The built
STL spans y −44.25..42.68 and z −60..120 while the plate itself is 160 × 3 × 120
centred, so the hooks land well outside the plate — check hook placement before
reusing it.

---

## Core classes (`src/core/`)

| Symbol | Where | Signature | Purpose |
|--------|-------|-----------|---------|
| `I3d` | `src/core/types.ts:29` | `{ render(): Geom3 }` | Anything renderable. |
| `Transform3d` | `src/core/types.ts:53` | `{ translate?, rotate?, scale? }` | Applied scale → rotate (radians) → translate. |
| `Model3d` | `src/core/modeling.ts:44` | abstract; `render()`, `.translate(v)`, `.rotate(r)`, `.scale(s)` | Base class with fluent transforms (each returns a `TransformedModel`). |
| `TransformedModel` | `src/core/modeling.ts:118` | `new TransformedModel(source: I3d, transform: Transform3d)` | Wrapper produced by the fluent methods. |
| `Composite` | `src/core/modeling.ts:173` | `.add(child)`, `.addAll(children)`, `.render()` | Union of children; throws if empty. |
| `AnchoredModel` | `src/core/anchored.ts:35` | abstract; `getAnchors()`, `getBounds()`; `.place()`, `.with()` | `Model3d` with named anchors. `getAnchors`/`getBounds` are stable; `.place()`/`.with()` build on `Placement` (see below). |

## Anchors (`src/geometry/anchors.ts`)

Convention: X left(−)/right(+), Y bottom(−)/top(+), Z back(−)/front(+), centred
on the origin unless a centre is passed.

| Symbol | Line | Signature | Purpose |
|--------|------|-----------|---------|
| `AnchorName` | 29 | union of 27 names | `center`, 6 faces, 12 edges (`top-left`), 8 corners (`top-left-front`). |
| `Anchor` | 54 | `{ name, point, normal }` | One anchor. |
| `Anchorable` | 78 | `{ getAnchors(); getBounds() }` | Interface `AnchoredModel` implements. |
| `NORMALS` | 99 | `const` | Unit normals per face. |
| `computeBoxAnchors` | 119 | `(bounds: Bounds, center = [0,0,0]) => Record<AnchorName, Anchor>` | All 27 anchors of a box. |
| `isAnchorName` | 202 | `(name: string) => name is AnchorName` | Type guard. |

## Units (`src/units/`)

| Symbol | Where | Signature | Purpose |
|--------|-------|-----------|---------|
| `MM`, `Inches`, `Percent`, `Length`, `Offset`, `Spacing` | `src/units/types.ts:24`–`55` | branded `number` types | Compile-time unit tags (erased at runtime). |
| `Bounds` | `src/units/types.ts:61` | `{ width, height, depth }` | X/Y/Z extents. |
| `mm`, `inches`, `pct` | `src/units/helpers.ts:24`, `:40`, `:57` | `(n) => MM`, `(n) => MM` (× 25.4), `(n) => Percent` (clamped 0..100) | Unit constructors. |
| `offset3d`, `offset2d` | `src/units/helpers.ts:129`, `:145` | tuple builders | `[x, y, z]` offsets (`offset2d` sets z = `mm(0)`). |
| `resolveOffset`, `resolveOffset3d`, `resolveSpacing` | `src/units/helpers.ts:80`, `:156`, `:112` | `(offset, bounds, axis)`, `(offsets, bounds)`, `(spacing)` | To mm. **Caution:** at runtime any value 0..100 is treated as a percent, so `resolveOffset(mm(10), {width: 200, …}, 'x')` returns 20, not 10. |

## SKÅDIS (`src/hardware/skadis.ts`)

IKEA SKÅDIS pegboard hooks (40 mm grid, 5 × 15 mm holes).

| Symbol | Line | Signature | Purpose |
|--------|------|-----------|---------|
| `SkadisGrid` | 32 | `const` | Spacing 40, stagger 20, hole 5 × 15, hook thickness 3.5, depth 8. |
| `SkadisHookConfig` | 52 | interface | `thickness`, `depth`, `width`, `backingHeight`, `backingThickness`. |
| `SkadisHook` | 73 | `new SkadisHook(config?)`; `.render()`, `.renderMountingCutout()` | One hook (`AnchoredModel`). |
| `SkadisMount` | 229 | `new SkadisMount({ positions, hookConfig?, includeBackingPlate?, backingWidth?, backingHeight? })`; `.render()`, `.renderMountingCutouts()` | Hooks at 2-D positions. |
| `distributeSkadisHooks` | 161 | `(width, height, { minEdgeDistance? }) => Position2D[]` | Grid positions centred on a face. |
| `Skadis` | 320 | `{ hook, mountForFace, distribute, … }` | Factories (`twoHookMount`, `distributedMount`, `positions`, `twoHookPositions` are deprecated). |
| `withSkadisMounting` | 391 | `(model: AnchoredModel, { face?, hookConfig?, minEdgeDistance? }) => Composite` | Model + hooks on one face. |
| `skadisPositions`, `skadisTwoHookPositions` | 201, 217 | | Deprecated; use `distributeSkadisHooks`. |

---

## Text (`src/text/`) and ornament (`src/ornament/`)

2D shapes for raised or engraved detail. Each is one closed outline built without 2D
booleans, so it extrudes cleanly; sink the extrusion a little (0.4 mm) into the part it
sits on so the two fuse.

| Symbol | Where | Signature | Purpose |
|--------|-------|-----------|---------|
| `outlinedText` | `src/text/outlined-text.ts:140` | `({ text, font, width, tracking?, tolerance? }) => Geom2[]` | Filled lettering from a real font, one shape per glyph with its holes, scaled to `width`, centred on x = 0, baseline y = 0. |
| `FONTS` | `src/text/outlined-text.ts:23` | `const` | Available fonts. Add one by installing its `@fontsource/<font>@5` package (v6 dropped the `.woff` files this reads) and adding a key. |
| `gothicArchPoints`, `gothicArchBand`, `gothicArchHalfWidthAt` | `src/ornament/outlines.ts:37`, `:65`, `:52` | `(arch: GothicArch, inset?, …)` | Pointed arch outline, a parallel line inside it, and its half width at a height. |
| `fourPointStar`, `crescent` | `src/ornament/outlines.ts:72`, `:83` | `(centre, radius, …) => Geom2` | Star and moon. |
| `scrollPath`, `mirrored`, `ribbon` | `src/ornament/outlines.ts:119`, `:135`, `:96` | path builders; `ribbon(path, width) => Geom2` | Spiral scrollwork: build a centreline, then give it width. The path must not cross itself. |

## Gothic wand holder (`src/wand-holder/`)

Frame: X centred, Y up from the panel's bottom edge, Z out from the wall (0 = back). Parts
print in that pose. Models: `wand-holder-gothic-top`, `-bottom`, `-hardware`
and `-fit-test`. Joints hold without glue: tongue and groove plus snap-in keys at the seam, latches on the cradles.

| Symbol | Where | Signature | Purpose |
|--------|-------|-----------|---------|
| `WandHolderParams`, `WAND_HOLDER_DEFAULTS`, `CONSTRUCTION` | `src/wand-holder/params.ts:16`, `:51`, `:71` | | Wand count, sizes and title; fixed joint, fit and keyhole dimensions. |
| `resolveWandHolder` | `src/wand-holder/params.ts:136` | `(params?) => ResolvedWandHolder` | Derived landmarks; throws when wands, cradles or title would not fit. |
| `wandHolderPanel` | `src/wand-holder/engine.ts:253` | `(half: 'top' \| 'bottom', params?) => Geom3` | Panel half. Everything above z = `panelThickness` is the second colour. |
| `wandHolderHardware` | `src/wand-holder/engine.ts:264` | `(params?) => Geom3[]` | Cradles and seam keys laid out for printing. |
| `wandCradle`, `seamKey` | `src/wand-holder/engine.ts:128`, `:183` | `(kind: 'shaft' \| 'handle', params?) => Geom3`, `() => Geom3` | One latching cradle; one snap-in seam key. |
| `wandHolderFitTest` | `src/wand-holder/engine.ts:289` | `(params?) => Geom3[]` | Small sample of every joint, for a test print. |
| `wandHolderAssembly` | `src/wand-holder/engine.ts:310` | `(params?) => Record<…, Geom3[]>` | Installed pose, for previews and fit checks. |

---

## Composition examples

Write these in a new `src/models/<name>.ts` (paths are relative to that
folder). Each compiled and ran against the current code.

### A cleat with custom holes and a generator

```ts
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleat, type HoleSpec } from '../cleat/index.js';

const holes: HoleSpec[] = [
  { face: 'front', u: 20, v: 8, units: 'mm', type: 'countersink', screwSpec: '#8' },
  { face: 'front', u: 0.9, v: 0.25, type: 'keyhole', bigD: 9, smallD: 4.5, throat: 8 },
];

export const main = (): Geom3 => frenchCleat({
  length: 200,
  holesPerRail: 0,        // drop the synthesized front row
  holes,
  generators: [{
    name: 'studs', face: 'front', mode: 'fixedSpacing', spacing: 40.64, dir: 'u',
    marginU: 30, seatV: 0.25, hole: { type: 'counterbore', screwSpec: '#10' },
  }],
  features: [{ kind: 'endStop', ends: 'A' }],
});

export default main;
```

### A bespoke block with holes

Block + cutters + `subtract`, the pattern used by the power-supply and rack-ear
models. `cylinder` is centred and runs along Z; rotate it to bore along X or Y.

```ts
import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { SCREW_SPECS } from '../cleat/index.js';

const { cuboid, cylinder } = modeling.primitives;
const { union, subtract } = modeling.booleans;
const { translate, rotateX, rotateY } = modeling.transforms;

const PLATE = { x: 80, y: 40, z: 6 };          // plate occupies z 0..6
const M4 = SCREW_SPECS.M4;                      // { shankD 4.5, headD 7, headDepth 4, … }

export function plateBlock(placement: { offset?: [number, number, number] } = {}): Geom3 {
  const plate = cuboid({ size: [PLATE.x, PLATE.y, PLATE.z], center: [0, 0, PLATE.z / 2] });
  return placement.offset ? translate(placement.offset, plate) : plate;
}

/** Counterbored M4 hole through Z, head recess on the top face (z = PLATE.z). */
function counterboreZ(x: number, y: number): Geom3 {
  const eps = 0.1;
  const shank = cylinder({ radius: M4.shankD / 2, height: PLATE.z + 2 * eps, center: [x, y, PLATE.z / 2] });
  const head = cylinder({ radius: M4.headD / 2, height: M4.headDepth + eps,
    center: [x, y, PLATE.z - M4.headDepth / 2 + eps / 2] });
  return union(shank, head);
}

export function plateCutters(): Geom3[] {
  const throughX = rotateY(Math.PI / 2, cylinder({ radius: 2, height: PLATE.x + 1 }));  // axis Z → X
  const throughY = rotateX(Math.PI / 2, cylinder({ radius: 2, height: PLATE.y + 1 }));  // axis Z → Y
  return [
    counterboreZ(-30, 0), counterboreZ(30, 0),
    translate([0, 10, PLATE.z / 2], throughX),
    translate([0, 0, PLATE.z / 2], throughY),
  ];
}

export const main = (): Geom3 => subtract(plateBlock(), ...plateCutters());

export default main;
```

### A variant with overrides

```ts
import { frenchCleatHeavyShelf, VARIANTS } from '../cleat/index.js';

const longShelf = frenchCleatHeavyShelf({ length: 150 });
const framed = VARIANTS['picture-frame']!({ holesPerRail: 3 });
```

### A bespoke block unioned with a cleat

The cleat's back face is X = 0 and it runs along Z, so place other parts in
that frame (or move the cleat into yours with `translate`/`rotate*`).

```ts
import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { frenchCleatWallStandard } from '../cleat/index.js';

const { cuboid } = modeling.primitives;
const { union } = modeling.booleans;

export const main = (): Geom3 => {
  const cleat = frenchCleatWallStandard();                 // X 0..14, Y 0..30, Z 0..100
  // A 60mm shelf on the cleat's front face, bottom-aligned. cuboid is CENTRED, so
  // centre = min + size/2.
  const shelf = cuboid({ size: [60, 4, 100], center: [14 + 30, 2, 50] });
  return union(cleat, shelf);
};

export default main;
```

### Reusing another model's blocks and cutters

```ts
import modeling from '@jscad/modeling';
import {
  boxFloorBlock, boxSideWallsBlock, cableChannelCutters,
} from './power-supply-under-desk-mount.js';

const { union, subtract } = modeling.booleans;

const tray = subtract(union(boxFloorBlock(), boxSideWallsBlock()), ...cableChannelCutters());
```

### Solving a toe-screw angle

```ts
import { solveToeScrewAngle } from '../cleat/pocket.js';

const s = solveToeScrewAngle({ length: 30, cleatThickness: 18, exitThickness: 9 });
// s.feasible, s.thetaMinDeg..s.thetaMaxDeg, s.thetaOptimalDeg (70.00 here), s.entryU
```

---

## Being redesigned — do not use yet

These modules are being reworked. They compile and some current code uses
them, but do not build new models on them.

- `src/patterns/patterns.ts` — `Pattern`, `pattern`, `Patterns`, `PatternConfig`, `DistributionType`: repeat an `AnchoredModel` along a line/grid.
- `src/geometry/positioning.ts` — `Position`, `At`, `PositionSpec`, `Orientation`, `mergePositionSpecs`: anchor-to-anchor placement specs.
- `src/geometry/features.ts` — `EdgeReference`, `FaceReference`, `FeatureReference`, `createEdgeReference`, `createFaceReference`, `isEdgeReference`, `isFaceReference`, `getFeatureLength`: edge/face references.
- `src/core/anchored.ts:85` — `Placement` (and therefore `AnchoredModel.place()` / `.with()`): positions a child against a parent anchor.
- `src/hardware/screws.ts` — `Screw`, `ScrewHead`, `ScrewShank`, `ScrewThreads`, `ScrewTip`, `ScrewDrive`, `ScrewBuilder`, `Screws`, `countersunkScrewHole`, `m3Countersunk`, `m3Screw`, `mountingHoles`, `holePatterns` (types in `src/hardware/types.ts`): generic screw models and hole patterns. For cleat holes use `HoleSpec` + `SCREW_SPECS` instead.
