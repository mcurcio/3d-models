# Legacy sources

Files kept for reference that are **not** part of the TypeScript build
(`npm run build` only reads `src/models/*.ts`). Nothing here produces an STL in
`stl/`.

| File | What it is | TS equivalent | Status |
|------|------------|---------------|--------|
| `jscad/doorbell-bracket.jscad` | JSCAD **v1** doorbell mounting plate (global `cube`/`cylinder`/`union`, no imports). | `src/models/doorbell-bracket.ts` (same dimensions; z 0..6mm like this file) | Renders with the v1 CLI (below). Reference only. |
| `jscad/skadis-plate.jscad` | Thin ES-module entry that wraps the `SkadisTestPlate` class in a `main()`. | `src/models/skadis-test-plate.ts` (builds `stl/skadis-test-plate.stl`) | **Broken** — it imports `./src/models/skadis-test-plate.js`, which does not exist (the source is `.ts`, and the relative path no longer resolves from `legacy/jscad/`). Kept only as history; use the TS model. |
| `openscad/side_cleat.scad` | OpenSCAD parametric side-mounted French cleat hanger (screws enter laterally into a frame side wall). | None — this file is the only implementation. | Needs OpenSCAD. |
| `openscad/skadis_allit.scad` | OpenSCAD IKEA SKÅDIS tray sized for Allit bins (feet guides + SKÅDIS hooks). | None — this file is the only implementation. | Needs OpenSCAD newer than 2021.01: 2021.01 fails with a parser error at line 252 (a `cond ? intersection() {…} : …` expression choosing between geometry). Not yet checked on a newer release. |

## Rendering

### JSCAD v1 (`doorbell-bracket.jscad`)

The v1 CLI is not a project dependency; run it through `npx`:

```bash
npx @jscad/cli@1 legacy/jscad/doorbell-bracket.jscad -o doorbell-v1.stl -of stlb
```

### OpenSCAD (`*.scad`)

Install [OpenSCAD](https://openscad.org/) (either `openscad` on `PATH` or a
macOS app matching `/Applications/OpenSCAD*.app`, e.g. `OpenSCAD-2021.01.app`).
Then:

```bash
npm run check:scad                                        # compile-check every legacy/openscad/*.scad
npm run check:scad -- legacy/openscad/side_cleat.scad     # one file
openscad -o side_cleat.stl legacy/openscad/side_cleat.scad
```

`check:scad` (`scripts/check-scad.js`) renders each file to a temporary STL and
fails if OpenSCAD exits non-zero; it does not write into `stl/`.
