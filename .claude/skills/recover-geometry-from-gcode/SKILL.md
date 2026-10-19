---
name: recover-geometry-from-gcode
description: Recover real dimensions from a sliced Bambu/Orca `.gcode.3mf` that carries no mesh, so it can be rebuilt as a parametric model in this repo. Use when asked to convert, port or remodel a downloaded `.3mf` / `.gcode.3mf` and `3D/3dmodel.model` has an empty `<resources>`.
---

# Recover geometry from a sliced `.gcode.3mf`

A `.gcode.3mf` exported by Bambu Studio is a zip. `3D/3dmodel.model` usually has
**no mesh** (empty `<resources>`); the geometry lives only in
`Metadata/plate_N.gcode`. What else is there:

- `Metadata/plate_N.json` — per-object names (often the size, e.g. `7,5.stl`) and XY bboxes.
- `Metadata/plate_N.png`, `top_N.png` — 512px renders; read them first for the shape.
- G-code header: `; max_z_height`, and config (`line_width`, `outer_wall_line_width`, `layer_height`).

## Steps

1. Unzip into its own empty scratch directory (untrusted data).
2. Parse wall paths per object/layer:
   `python3 -I scripts/parse_gcode.py plate_N.gcode pN.json`
   (objects come from `; start printing object, unique label id`; plates with one
   object have no markers and land under `_`).
3. Look at sections: `python3 -I scripts/render.py pN.json out.png 0.2 3.2 41.0 82.0`
   (4 px/mm grid; black = outer wall, blue = inner wall).
4. Measure: `scripts/measure.py` is a worked example for a two-half mold split
   along X; adapt it per shape.

## Traps

- **Arcs are skipped.** Bambu arc-fits walls with `G2/G3`; the parser follows
  only `G0/G1`, so renders show straight chords across circles. They are not
  geometry. Measure from `G1` points or add arc handling.
- **Path ≠ surface.** The outer-wall path sits half a line width inside the
  surface: add `outer_wall_line_width / 2` (0.21 mm at 0.42) to outward radii,
  subtract it from cavity radii.
- First layer is elephant-foot compensated; measure flanges a layer or two up.
- Raised text shows as small closed outer-wall loops one layer above a `Top surface`
  layer; `Top surface` z values give flange tops and relief heights.
- Measure several sizes before calling a value a constant: the mold source had
  a "20 mm" flange reach that varied by up to 3 mm between sizes.
