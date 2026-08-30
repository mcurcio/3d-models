# French cleat (TS port) — errata

Append-only. Findings where the frozen TS architecture disagreed with reality.

## TS-1 — front-row mid-plate `v`-seat has no channel in the frozen types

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
