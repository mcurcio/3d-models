---
name: jscad-modeling-traps
description: Known @jscad/modeling v2 failure modes in this repo and their fixes — 2D booleans that break extrusion, vectorText sizing and self-crossing glyphs, faces dropped by unions, hairline cracks that make slicers reject STLs (and the watertight export that closes them), and leak-testing a mold. Use when a model build throws "geometry is not closed" or "mesh not closed", text comes out wrong, a preview or slicer shows holes or mesh errors, inspect:stl reports boundary/non-manifold edges, or a mold must be proven liquid-tight.
---

# JSCAD v2 traps

- **2D booleans on shared/collinear edges break `extrudeLinear`** with
  `geometry is not closed at vertex …` (and `slice.repair` warnings). Typical cause:
  `intersect`/`subtract` against a rectangle whose edge lies on another shape's edge,
  or `offset` closings. Fix: build the outline as one exact `polygon({ points })`
  from computed arcs and lines (see `src/mold/engine.ts` `shellProfile`, including a
  tangent fillet), and keep booleans in 3D.
- **`vectorText({ height })` is not glyph height.** In the built-in font digits stand
  1.5x `height`, and a comma descends below the baseline. Pass `height / 1.5` and
  centre on the digit box, not the bbox.
- **Never thicken vectorText strokes with `expand()`.** A stroke is one polyline and
  some cross themselves (the "8"), so `expand` yields self-crossing outlines: the glyph
  solid has open/non-manifold edges, and unioning it onto a face makes JSCAD drop
  triangles from that face (a real hole in the STL — ~25 mm² of flange top went
  missing). Build one rounded bar per straight pen move,
  `hull(circle(a), circle(b))`, union them in 2D, then extrude (`label()` in
  `src/mold/engine.ts`). Bisect such defects by switching features off one at a time
  and comparing upward-face area against the analytic area.
- **Raw JSCAD STLs are not closed; slicers flag them.** Unions leave hairline cracks
  (≤ 0.7 µm) where a vertex sits *near*, not exactly on, a neighbouring edge.
  `@jscad/stl-serializer` already runs `generalize({ snap, triangulate })`, whose
  T-junction pass only catches exact hits, so thousands of open edges survive (2,082 on
  one mold half). `scripts/build.ts` therefore exports through `scripts/watertight.ts`:
  weld vertices within 2 µm, split triangles whose open edge has a vertex on it, write
  the STL itself — and fails the build if any open edge remains. Ad-hoc export scripts
  should use `watertightMesh` + `toBinaryStl` too, not the serializer. Over-shared
  (non-manifold) edges are real model geometry, not cracks: the build warns on them
  (skadis-test-plate and the UniFi mount have some). To tell a crack from a real hole,
  use `scripts/flange_check.py`-style ray parity: zero surface crossings is a hole.
- **Leak-testing a mold:** `scripts/leak_test.py <dir> <params.json> <part.stl>…`
  voxelises parts in assembled positions, caps the pour opening, plugs declared
  cable gaps, and flood-fills from the cavity. Always run the must-fail probes too
  (`--no-plug`, a 1 mm hole drilled through the wall, one through the base, no base)
  so SEALED means something. A hole through the flange *outside* the wall is not a
  leak path — the wall and base floor are the liquid boundary. Run with plain
  `python3` (numpy is in the user site; `-I` hides it), scripts kept outside data dirs.
- Run tools under Node 24 (`.nvmrc`); the shell default may be Node 16:
  `export PATH=$HOME/.nvm/versions/node/v24.14.1/bin:$PATH`.
