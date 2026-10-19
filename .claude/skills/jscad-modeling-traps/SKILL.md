---
name: jscad-modeling-traps
description: Known @jscad/modeling v2 failure modes in this repo and their fixes — 2D booleans that break extrusion, vectorText sizing and self-crossing glyphs, faces dropped by unions, how to tell real mesh holes from hairline seams, and leak-testing a mold. Use when a model build throws "geometry is not closed", text comes out wrong, a preview shows holes, inspect:stl reports boundary/non-manifold edges, or a mold must be proven liquid-tight.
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
- **The STL serializer already runs `generalize({ snap, triangulate })`**
  (`@jscad/stl-serializer/index.js`), which inserts T-junction vertices. Adding it to
  the build changes nothing. What remains in `inspect:stl` `boundaryEdges` after a
  union is hairline seams (measured ≤ 0.7 µm) — not printable, slicers stitch them.
  To tell them from real holes, measure crack width (distance from each open edge to
  the nearest other open edge), or use `scripts/flange_check.py`-style ray parity:
  a column with zero surface crossings is a real hole; an odd count is a mesh defect.
- **Leak-testing a mold:** `scripts/leak_test.py <dir> <params.json> <part.stl>…`
  voxelises parts in assembled positions, caps the pour opening, plugs declared
  cable gaps, and flood-fills from the cavity. Always run the must-fail probes too
  (`--no-plug`, a 1 mm hole drilled through the wall, one through the base, no base)
  so SEALED means something. A hole through the flange *outside* the wall is not a
  leak path — the wall and base floor are the liquid boundary. Run with plain
  `python3` (numpy is in the user site; `-I` hides it), scripts kept outside data dirs.
- Run tools under Node 24 (`.nvmrc`); the shell default may be Node 16:
  `export PATH=$HOME/.nvm/versions/node/v24.14.1/bin:$PATH`.
