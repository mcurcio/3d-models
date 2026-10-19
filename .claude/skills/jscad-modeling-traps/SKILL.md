---
name: jscad-modeling-traps
description: Known @jscad/modeling v2 failure modes in this repo and their fixes — 2D booleans that break extrusion, vectorText sizing, mesh-health baselines. Use when a model build throws "geometry is not closed", text comes out the wrong size, or inspect:stl reports boundary/non-manifold edges.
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
  centre on the digit box, not the bbox. Strokes are paths: `expand` each with
  `path2.fromPoints` before `extrudeLinear`.
- **Mesh-health baseline.** `npm run inspect:stl` reports nonzero `boundaryEdges`
  for any model with 3D unions (T-junctions; the cleat has them too). Slicers repair
  these. Treat a jump in `nonManifoldEdges` as the signal worth chasing.
- Run tools under Node 24 (`.nvmrc`); the shell default may be Node 16:
  `export PATH=$HOME/.nvm/versions/node/v24.14.1/bin:$PATH`.
