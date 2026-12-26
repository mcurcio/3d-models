# 3D Models

Parametric 3D-printable models written in TypeScript with
[`@jscad/modeling`](https://openjscad.xyz/docs/) v2. Every file in
`src/models/` is built to one binary STL in `stl/`.

## Quick start

Requires Node 18 or newer (`.nvmrc` pins 24).

```bash
npm install
npm run build                 # every model → stl/<name>.stl
npm run typecheck             # src/ and scripts/
```

## Commands

| Command | What it does |
|---------|--------------|
| `npm run build` | Build every `src/models/*.ts` to `stl/<name>.stl`. Also fails if a cleat variant has no model file (see below). |
| `npm run build -- src/models/<name>.ts` | Build one model. `--model=src/models/<name>.ts` also works. Unknown options are an error. |
| `npm run watch` (or `npm run dev`) | Run the full build under `tsx watch`, re-running it when an imported source file changes. |
| `npm run typecheck` | `tsc --noEmit` for `src/` and for `scripts/` (`scripts/tsconfig.json`). |
| `npm run inspect:stl -- stl/<name>.stl` | Print triangle count, bounds, boundary/non-manifold edges and degenerate triangles. |
| `npm run render:stl-preview -- stl/<name>.stl [out-dir]` | Write `iso`, `front`, `right`, `top` PNG previews (default `previews/`). |
| `npm run check:scad` | Compile-check the legacy OpenSCAD files (needs OpenSCAD installed). |
| `npm run clean` | Delete `stl/*.stl`. |

`stl/` and `previews/` are build outputs and are not committed.

## Layout

```
src/
  models/      one file = one STL (auto-discovered by scripts/build.ts)
  cleat/       French cleat engine: params, holes, generators, features, variants
  core/        Model3d / Composite / AnchoredModel base classes
  geometry/    anchors (plus positioning/features, being redesigned)
  units/       mm / inches / pct helpers and Bounds
  hardware/    SKÅDIS hooks (plus generic screws, being redesigned)
  text/        filled lettering from font files
  ornament/    gothic arches, stars, scrollwork outlines
  wand-holder/ gothic wall-mounted wand holder
  patterns/    repeat patterns (being redesigned)
  index.ts     barrel re-export; not built
scripts/       build.ts, inspect-stl.mjs, render-stl-preview.mjs, check-scad.js
docs/          CATALOG.md (building-block index), cleat docs, design history
legacy/        old .jscad / OpenSCAD sources, not built (see legacy/README.md)
assets/        reference meshes (Rack_Ear.stl)
```

## Adding a model

1. Create `src/models/<name>.ts`. Export `main` (or a default export) that
   returns a `Geom3` (or `Geom3[]`):

   ```ts
   import modeling from '@jscad/modeling';
   import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';

   const { cuboid } = modeling.primitives;

   export const main = (): Geom3 =>
     cuboid({ size: [40, 20, 4], center: [0, 0, 2] }); // v2 cuboid is centred: z 0..4

   export default main;
   ```

2. `npm run build -- src/models/<name>.ts` → `stl/<name>.stl`.

Before writing new geometry, check [`docs/CATALOG.md`](docs/CATALOG.md) for an
existing block — in particular the French cleat engine (`frenchCleat` and its
named variants), which handles screw holes, tilted holes, generators and
anti-slide features.

### Adding a French cleat variant

1. Add a preset and builder in `src/cleat/variants.ts` and a key in `VARIANTS`.
2. Export the builder from `src/cleat/index.ts` and `src/models/french-cleat.ts`.
3. Add `src/models/french-cleat-<key>.ts` (copy `french-cleat-wall-standard.ts`).
   `npm run build` fails until this file exists.

## Verify loop

```bash
npm run typecheck
npm run build -- src/models/<name>.ts
npm run inspect:stl -- stl/<name>.stl          # check nonManifoldEdges=0 (see below)
npm run render:stl-preview -- stl/<name>.stl   # look at previews/<name>-*.png
```

`nonManifoldEdges` is the meaningful check: it should be 0. `boundaryEdges` is
not a manifold test here — JSCAD booleans leave T-junctions, so every cleat STL
and `unifi-pro-max-16-under-desk-mount` report 100+ boundary edges while
being fine. Known non-zero `nonManifoldEdges` (pre-existing, not regressions):
`skadis-test-plate` 8, `unifi-pro-max-16-under-desk-mount` 2.

## Legacy

Older JSCAD v1 and OpenSCAD sources live in [`legacy/`](legacy/README.md). Two
OpenSCAD designs there (side cleat hanger, Allit SKÅDIS tray) have no TS
version yet.
