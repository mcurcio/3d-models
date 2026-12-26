# French cleat (TS port) — errata

Append-only. Findings where the frozen TS architecture disagreed with reality.

## TS-1 — front-row mid-plate `v`-seat has no channel in the frozen types — RESOLVED

**Resolution (generator/feature bead).** Added `seatV?: number` to `GeneratorCommon`
in `params.ts` (the option the original erratum named). It is the cross-axis
(v-fraction) seat for the generated holes; `expandGenerator` threads it in for a row
varying along `u` and for the `midpointsOf` holes (a row along `v` seats at `u = 0.5`;
a `grid` ignores it, filling `v` via `countV`). `buildSchedule` now passes
`seatV = rowVFrac = plateHeight·0.5 / height` on the synthesized front/back rows, so
the v1 mid-plate seat is reproduced (verified: default front row lands at Y = 8 mm =
plateHeight/2, on the flat plate band / on stock). This is the authorized
frozen-interface revision; the discriminated unions stay coherent and typecheck-clean.
Because `Omit<HoleSpec, …>` collapses over the union to the common fields only, a
generator `hole` override still cannot carry type-specific geometry (bigD/slotLength/
…), so generator-produced holes remain plain/counterbore/countersink — rich hole types
come through the explicit `holes[]` list (matches v1's all-counterbore panel generators).

### Original finding


`docs/french-cleat-ts-architecture.md` §2.3 freezes
`HoleOverride = Partial<Omit<HoleSpec, 'u' | 'v' | 'face'>>` and the `row`
generator arm as `{ mode?: 'row'; count?; dir? }` — neither carries a cross-axis
seat. But the v1 `buildSchedule` seats the front/back row **mid-plate**
(`rowVFrac = plateHeight * 0.5 / height`) by putting `v: rowVFrac` in the
generator's `hole` override (v1 `french-cleat.jscad` line ~845). That `v` is
exactly what `Omit<…, 'v'>` removes, so the mid-plate seat is unrepresentable in
the frozen `GeneratorSpec`/`HoleOverride`.

**Tracer disposition (convention-consistent, not a silent divergence):** the
front-row seats at its cross-axis **face center (0.5)** — the only seat the frozen
types allow. With the defaults this lands the front counterbore at Y≈15mm (still
on the flat plate-band front, on stock), so the tracer gate (one on-stock
counterbore) is met. The v1 mid-plate look is **not** reproduced.

**Fix owed (later bead / design revision):** add an explicit cross-axis seat to
the `row`/`grid` generator arms (e.g. `seatV?: number` on `GeneratorCommon`, or
re-admit `v` on the row arm) so the back-row / vertical-row synthesis can place a
row where its head recess sits inside the plate band. This is a frozen-interface
change and must go through a design revision, not a local edit.

## TS-2 — E6 reconsidered in v2: `plateFillet` + `hookTip='radius'` stay DEFERRED

The architecture (§5, E6) flagged true rounds as "now cheap in v2" via
`expansions.offset` / `roundedRectangle`, and the hole/body extension task asked
to ATTEMPT both in v2. Outcome after attempting: **both remain deferred (warn-not-
built)** — implemented as `console.warn` in `buildCleatBody`, geometry unchanged
(verified: `plateFillet:3` and `hookTip:'radius'` both produce a body byte-identical
in bbox/volume to the default, so nothing is silently faked).

Why the "cheap in v2" note does not hold here:

1. **`offset({corners:'round'})` is not selective.** It is a morphological
   open/close over the WHOLE cross-section polygon — it rounds every convex corner
   of the same sign to the same radius and shifts every edge by the offset amount.
   Both features need a *single named corner* rounded (the front-top apex for
   `hookTip='radius'`; the plate↔hook junction for `plateFillet`) while the bottom
   corners and the bevel stay sharp. `roundedRectangle` has the same all-corners
   limitation. Neither expresses a one-corner fillet. The correct construction is a
   per-corner cutter (`subtract(cornerTriangle, disk)` for a convex round; a
   tangent-disk union for a concave fillet) — buildable, but not the cheap
   primitive the note assumed.

2. **The single-silhouette-authority contract (E6) doubles the work and the risk.**
   `bevelYAt` in `faces.ts` is the one authority the off-stock guardrail
   (`pointOnStock`/`assertHard`) tests against, so any rounded top must ALSO be
   encoded as an ARC in `bevelYAt` (tangency math against an *arbitrary* `bevelAngle`,
   not just 45°), and body + `bevelYAt` must agree. `hookTip='chamfer'` was tractable
   because its silhouette is a straight line (`min(y, C-x)`); an arc is materially
   harder and must stay in sync across the `returnLip` / `chamfer` / stepped-plate
   combinations that already mutate the top profile.

3. **`plateFillet` is additionally ambiguous in the default profile.** The base
   cross-section (right trapezoid) is convex everywhere — there is no concave
   plate↔hook corner to fill; a concave junction only appears under
   `plateThickness > cleatThickness` (stepped back) or with `returnLip`. Choosing
   where the fillet lands is a design decision, not just a geometry port.

Disposition: keep both deferred behind a warn (v1 parity), no fake geometry. A
future bead can ship `hookTip='radius'` first (single convex apex corner, the
tractable case) via a per-corner cutter plus a `bevelYAt` arc branch; `plateFillet`
needs a design note pinning the junction before implementation. `hookTip='chamfer'`,
`returnLip`, `plateOverhang` and `mateClearance` all ship real in this pass.

## TS-3 — variant builder naming diverges from architecture §2.8/§3.9 (authorized by the variants bead)

The frozen architecture §2.8/§3.9 named the variant builders `wallStandard`,
`objectStandard`, `heavyShelf`, `pictureFrame`, `wallStandardPrinted`, re-exported
verbatim, and typed `VARIANTS` as a name → `Partial<FrenchCleatParams>` preset map.
The variants-implementation bead instead specified `frenchCleat`-prefixed names
(`frenchCleatWallStandard`, …, `frenchCleatWallStandardPrinted`) and a `VARIANTS`
registry as name → builder **fn**. Shipped per the bead instruction (the direct,
later spec) — the `frenchCleat*` prefix is unambiguous against the bare-noun
framework helpers, and name→fn is the enumerable form the per-asset model wrappers
consume. The sparse presets are still exported as `const`s (`WALL_STANDARD`,
`OBJECT_STANDARD`, `HEAVY_SHELF`, `PICTURE_FRAME`, `WALL_STANDARD_PRINTED`) so the
name→params data is not lost. Ported profile values (full v1 sets, not the §2.8
one-key sketch): wall-standard = {length 100, cleatThickness 14, bevelAngle 45,
plateHeight 16, screwSpec M4, holesPerRail 3, edgeMargin 10}; object-standard +=
{verticalHoles true, verticalCount 0}; heavy-shelf += {cleatThickness 18,
plateHeight 20, screwSpec M6, holesPerRail 5}; picture-frame += {length 60,
cleatThickness 8, plateHeight 12, screwSpec M3, holesPerRail 2, edgeMargin 8};
wall-standard-printed += {mateClearance 0.2, holeClearance 0.2}. The tracer-era
`DEFAULT_VARIANT`/`defaultVariant` exports were removed (superseded); the base
`src/models/french-cleat.ts` `main` now renders pure engine `DEFAULTS`.

## TS-4 — un-homed duplication extracted to two low-layer util modules (frozen-DAG revision)

Coherence found three byte-identical copies with no single home: `autoFracs`
(generators.ts + features.ts), `extrudeSection` (body.ts + features.ts), and the
`EPS = 0.1` epsilon (holes.ts + body.ts + features.ts). The prior local copies were
a deliberate "keep off the sibling to respect the frozen DAG" hack (see the removed
features.ts comment) — but the correct fix is a shared module BELOW the siblings, not
a copy per sibling.

**DAG revision (authorized here):** two new roots inserted at Layer 0.5 (below the
Layer-1 `faces.ts` / Layer-2 builders), imported strictly DOWNWARD — no sibling cycle:

  - `src/cleat/csg.ts` — `EPS` + `extrudeSection` (+ the `Pt2 = [number, number]`
    alias). Depends only on `@jscad/modeling`. Consumers: body.ts, holes.ts (EPS only),
    features.ts.
  - `src/cleat/spacing.ts` — `autoFracs`. Zero imports (pure numeric). Consumers:
    generators.ts, features.ts.

All copies migrated to import from these in the same change; the duplicate definitions
were deleted. `jscpd src/cleat` now reports 0 clones; `grep` shows one home for each
symbol. Behavior-preserving: all 5 cleat STLs byte-identical (md5 unchanged),
0 non-manifold / 0 degenerate. Not re-exported from `index.ts` — they are engine-internal
low-layer primitives, not public surface.

## TS-5 — `makeGenHole` silently dropped generator override fields (v1 F1 pattern) — FIXED

`generators.ts` `makeGenHole` hand-enumerated the fields it copied from a generator's
`hole` override, so any `HoleCommon`/`ScrewOverride` field not in the list was dropped.
Live bug: a generator `hole: { units: 'mm' }` type-checked but was ignored — `units`
was hardcoded to the caller's `'frac'`.

**Fix:** rebuilt the merge as a SPREAD over the common-field surface (`...ov`), mirroring
the explicit-hole path in `buildSchedule`, then wrote the required frozen fields
(face/u/v/units/depth/type/tiltU/tiltV/screw) explicitly on top. No field can now be
missed — a newly-added `HoleCommon` field flows through automatically. `ov.units` is
honored (`units: ov.units ?? units`). Proven: a `row` generator with `hole:{units:'mm'}`
resolves `units:'mm'` and its world placement moves (front face `[14, 15, 8]` frac →
`[14, 0.5, 0.08]` mm) while the default schedule stays all-`frac` (behavior-preserving;
no shipped variant sets generator-hole `units`, so STLs are byte-identical). The frozen
`HoleOverride` still collapses to common fields only, so generator holes remain
plain/counterbore/countersink — type-specific geometry still comes via `holes[]` (TS-1).

## TS-6 — cheap validations: bevelAngle guard + panel-name binding

- **bevelAngle guard (config.ts).** The panel caption advertised "1..89" but nothing
  enforced it; `bevelAngle:90` made `tan(bevel)` explode (hookRise → ∞). `resolveConfig`
  now THROWS an actionable error unless `bevelAngle` is within the open interval (0, 90).
  Proven: 90 / 0 / -5 throw; 45 passes. All shipped variants use 45 → unchanged.
- **Panel-name binding (models/french-cleat.ts).** `ParameterDefinition` was split into
  `GroupDefinition` (`type:'group'`, label name) and `ControlDefinition`
  (`type:'number'`, `name: keyof FrenchCleatParams`). A param rename/typo is now a
  COMPILE error instead of silent panel drift. `endStopHeight` (a numeric scalar) stays
  omitted and is documented: it is inert unless the code-driven boolean `endStop` is
  true (which the panel cannot toggle), so a lone control would do nothing in the build.

## TS-7 — doc honesty: scope the "drift-impossible" claim; previewPair panel-on nicety dropped

- **Discriminated-union claim scoped to the PARAMS-INPUT boundary.** `params.ts` says the
  discriminated unions "move the whole shape/vocabulary validation surface up to compile
  time." True only at the INPUT boundary (`FrenchCleatParams` / `HoleSpec` / `GeneratorSpec`
  / `FeatureSpec`). It does NOT make schema/engine drift impossible downstream: the internal
  `ResolvedHole` is FLAT with optional type-specific fields, re-validated at RUNTIME via
  `holes.ts` `req()` (a `keyof` narrowing that throws) — not compile-time; and generator
  `hole` overrides collapse to the COMMON fields only (`Omit` over the union, TS-1/TS-5),
  so type-specific geometry cannot ride the generator path at all. Runtime guardrails still
  own values (negative dims, off-stock, tilt bounds, bevelAngle range TS-6).
- **v1 `previewPair` panel-on nicety not reproduced.** v1 defaulted the interactive panel to
  the mated-pair preview; the TS build default is `previewPair:false` → a single printable
  part. The build-default-off behavior is intentional and correct (one asset = one STL);
  only the interactive "greet with the pair" panel default is dropped. Pass
  `{ previewPair: true }` for the mated view.
