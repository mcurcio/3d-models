# CLAUDE.md

TypeScript + `@jscad/modeling` v2 models for 3D printing. Units: mm. Read
`docs/CATALOG.md` before writing geometry — it indexes every reusable block with
`file:line`.

## Model contract

- One file in `src/models/<name>.ts` = one STL `stl/<name>.stl`. `scripts/build.ts`
  auto-discovers the folder; there is no registry to edit.
- Export `main` (or a default export) returning `Geom3` (or `Geom3[]`). The build
  calls it as `main({})`, so params must have defaults.
- Optional `getParameterDefinitions()` is for interactive viewers; the build ignores it.
- A model may import another model's exported blocks (`*Block`, `*Cutters`).
- `src/index.ts` is a barrel, not a model; it is not built.

## Naming

- Model files and STLs: kebab-case (`rack-ear-under-desk.ts`).
- Reusable part functions: `<part>Block(placement?: { offset?: [x, y, z] }): Geom3`;
  subtractive parts: `<part>Cutters(): Geom3[]` (spread into `subtract`).
- Cleat variants: preset `UPPER_SNAKE` (`HEAVY_SHELF`), builder
  `frenchCleat<PascalCase>` (`frenchCleatHeavyShelf`), `VARIANTS` key kebab-case
  (`'heavy-shelf'`), model file `src/models/french-cleat-<key>.ts`.

## JSCAD v2 gotcha: primitives are centred

`cuboid`, `cylinder`, `cylinderElliptic` are centred on the origin (or on
`center`). JSCAD v1 `cube({center:[true,true,false]})` and `cylinder({h})` started
at z = 0. When porting v1 or placing by min/max, use `center = min + size / 2`.
`rotate*` takes radians; the cleat API takes degrees. `polygon` points must be
counter-clockwise or the extrusion inverts.

## Coordinate conventions

| Family | Frame |
|--------|-------|
| French cleat (`src/cleat/`, `french-cleat*.ts`) | X = thickness (0 = back/wall face), Y = height (0 = bottom, up), Z = length 0..L. Positive octant, not centred. Hole `(u, v)` per face: see CATALOG. |
| `power-supply-under-desk-mount` | X/Y centred, Z up, desk underside at Z = 0, part hangs below (z −48.45..0). |
| `rack-ear-under-desk` | Coordinates measured from `assets/Rack_Ear.stl`, all positive; desk flange on top (z 42.8..46.8). |
| `unifi-pro-max-16-under-desk-mount` | `main` lays both brackets flat from the origin for printing; `…Assembly` is the installed pose. |
| `doorbell-bracket` | X/Y centred, z 0..6. |
| `wand-holder-gothic-*` (`src/wand-holder/`) | X centred, Y up from the panel bottom, Z out from the wall (0 = back). Gold relief is everything above z 6. |
| `AnchoredModel` / SKÅDIS (`src/core`, `src/geometry/anchors.ts`, `src/hardware/skadis.ts`) | Centred on origin; X left/right, Y bottom/top, Z back/front. |

## Adding a French cleat variant

1. `src/cleat/variants.ts`: add the preset (`Partial<FrenchCleatParams>`, usually
   `{ ...WALL_STANDARD, … }`), a `frenchCleat<Name>(overrides?)` builder, and a
   `VARIANTS` entry.
2. Re-export the builder from `src/cleat/index.ts` and `src/models/french-cleat.ts`.
3. Add `src/models/french-cleat-<key>.ts` (copy `french-cleat-wall-standard.ts`).
   `npm run build` fails if any `VARIANTS` key has no such file.
4. If it is a new profile, document it in `docs/french-cleat-profiles.md`.

Holes on explicit `holes[]` default to `units: 'frac'`; pass `units: 'mm'` for
millimetre placement. `holesPerRail: 0` removes the synthesized front row.

## Verify loop

```bash
npm run typecheck                              # src/ and scripts/
npm run build -- src/models/<name>.ts          # or: npm run build (all)
npm run inspect:stl -- stl/<name>.stl          # check nonManifoldEdges=0 (see below)
npm run render:stl-preview -- stl/<name>.stl   # previews/<name>-{iso,front,right,top}.png
```

`nonManifoldEdges` is the meaningful check: it should be 0. `boundaryEdges` is
not a manifold test here — JSCAD booleans leave T-junctions, so every cleat STL
and `unifi-pro-max-16-under-desk-mount` report 100+ boundary edges while
being fine. Known non-zero `nonManifoldEdges` (pre-existing, not regressions):
`skadis-test-plate` 8, `unifi-pro-max-16-under-desk-mount` 2.

There are no unit tests or linter. To prove a refactor changed no geometry,
compare STL md5s before/after. Use Node 24 per `.nvmrc` (e.g.
`~/.nvm/versions/node/v24.14.1/bin`). Output is byte-stable across Node 18–24;
only Node 16 differs (the frame-hanger STLs), so never compare a Node 16 build
against a newer one.

## Rules

- Do not commit `stl/` or `previews/` (both gitignored; build outputs).
- Do not build new code on `src/patterns/`, `src/geometry/positioning.ts`,
  `src/geometry/features.ts`, `Placement` in `src/core/anchored.ts`, or
  `src/hardware/screws.ts` — they are being redesigned (see CATALOG).
- `legacy/` is reference only and is not built (`legacy/README.md`).
- Cleat port errata: `docs/errata-ts.md`.
