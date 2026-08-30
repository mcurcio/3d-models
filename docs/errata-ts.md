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
