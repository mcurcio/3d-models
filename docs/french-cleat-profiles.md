# French Cleat — Additional Mounting Profiles

Ready-to-build profiles that exercise the engine's hole placement beyond
the default horizontal front row (three straight/tilted-bore profiles plus the
frame-hanger toe-screw pair at the end). Each ships as its own model file
(`src/models/french-cleat-<name>.ts`, one STL each), a preset + builder in
`src/cleat/variants.ts`, and a `VARIANTS` registry entry. They do NOT derive
from `WALL_STANDARD` — the hole strategy is different, so there is nothing to
inherit.

Coordinate frame (v1 spec): X = stock thickness (0 = back/mount face, + toward
front), Y = height (0 = bottom, + up), Z = length (0..length). `length` is the
width along the wall; `cleatThickness` is the depth off the wall.

| Profile | Width | Depth | Hole face | Hole layout | Screw |
|---------|-------|-------|-----------|-------------|-------|
| back-vertical-8in | 8" (203.2mm) | 18mm | front→back | #8 truss vertical pairs (12mm×6mm counterbore) every 3/4in along the length, bored straight through | #8 |
| front-angled-4in | 4" (101.6mm) | 18mm | front | 2× counterbore coaxial with a 41.63° tilt, exiting bottom center | #10 |
| side-mount-1in | 1" (25.4mm) | 18mm | endA | 2× counterbore stacked vertically through one side | #8 |

All three set `holesPerRail: 0` to suppress the synthesized front row (see the
engine note at the end) so their own holes are the only ones present.

## back-vertical-8in

An 8"-wide cleat mounted with #8 truss screws in vertical **pairs**, the pair
repeated every 3/4in (19.05mm) along the length, bored straight
**front-to-back**: heads recessed on the front (tall) face, exiting the flat
back face. Each hole is an explicit counterbore on the `front` face carrying
`headD: 12`, `headDepth: 6` (and no per-hole `screwSpec`), so `resolveHoleScrew`
resolves a `custom` screw with the shank inherited from the `#8` global (4.4mm) —
a #8 shank under a 12mm-dia × 6mm-deep recess for the wide truss head. The pairs
are centered along the length with a 12mm end margin (head radius 6mm + clearance
so heads don't overhang the ends): for the 203.2mm length that is 10 pairs
(20 holes), `u` from 15.875mm to 187.325mm, each pair at `v: 8` / `v: 22` (up the
height, along Y). Vertical pairs resist rotation better than a single row, and
the dense repeat lets you pick studs anywhere along a long cleat.

Two constraints shape this profile:

- `plateHeight` is raised to 30mm (from the usual 16mm). The back face — where the
  bores exit — is only as tall as the plate band; above it the body steps forward
  into the hook. The band must be tall enough that both exits (`v: 8` / `v: 22`)
  land on the flat back rather than breaking out through the sloped bevel.
- Explicit mm placement is used rather than a `dir: 'v'` generator. A `dir: 'v'`
  row spaces along `vLen`, which is the full body height (48mm), so its top hole
  would land above the 30mm-tall back band and trip the off-stock guardrail.
  Explicit `v: 8` / `v: 22` keeps both bores inside the band.

Because the default horizontal front row would otherwise still be synthesized,
`holesPerRail: 0` removes it, leaving exactly the two explicit holes.

## front-angled-4in

The classic angled wall mount: two screws entering the front (tall) face and
driven downward so they bite into a wall stud at a downward angle and pull the
cleat tight against the wall as it settles. The screws enter at v=8mm on the
front face and exit the center of the bottom.

Each screw is a single **counterbore projected coaxially along the tilt axis** —
`{ face: 'front', type: 'counterbore', tiltU: 41.63 }`. The head recess is
perpendicular to the screw (so a head seats square to it) and leans into the
material along the bore.

The engine makes this **tilt-aware** (see `holes.ts`): a naive coaxial recess on
a tilted hole only opens on its down-slope half at the face, leaving an opening
narrower than the head and an overhanging lip — you can't insert the screw. The
recess is therefore enlarged along the drill axis by `headR·tanα` (where
`cosα = cos(tiltU)·cos(tiltV)`) both **outward** (so the full head opening
breaches the face — insertable) and **deeper** (so the seated head sits flush or
below the face). At zero tilt both terms vanish and the recess is unchanged. You
only declare the screw and `counterbore`/`countersink`; the renderer removes
enough material for a clean insert and flush seat.

The exit geometry places both shanks at the bottom center: with entry v=8mm and
`cleatThickness = 18`, the exit x is `18 - 8/tan(41.63°) = 9 = cleatThickness/2`.
The chosen 41.63° stays under the front face's ~43.4° thin-wall tilt clamp, so it
is not clamped; the through-bore auto-extends past the bottom so it fully breaches
it, and the recess (semi-axis `headR/cos41.63° ≈ 6.5mm`) stays clear of the top
and bottom edges of the front face. The two screws sit at `u: 25.4` and `u: 76.2`
mm (1" and 3" across the 101.6mm width).

Why not the built-in `screwTilt` scalar? `screwTilt` maps to `tiltV` (rotateY),
which tilts the bore sideways along the width — useful for toe-screwing into a
neighbor, not for angling down into a stud. Reaching the bottom face requires
`tiltU`, which only an explicit-hole `hole.tiltU` (or generator override) can
supply. Hence explicit holes instead of the panel scalar.

## side-mount-1in

A 1"-wide cleat screwed through one end face into an adjacent surface (e.g. the
side of a cabinet), with two screws stacked vertically for rotation resistance.
The holes are placed on the `endA` face and bore along the length.

Two things make this profile use explicit mm-placed `holes[]` rather than a
`dir: 'v'` generator:

- The end face is a bevel-cut trapezoid, not a full rectangle — its upper region
  is the sloped hook, which is not solid stock across the whole face. A `dir: 'v'`
  generator auto-spaces up the full face height and would run holes up into the
  trapezoid, tripping the off-stock guardrail. Explicit mm placement keeps both
  holes in the solid rectangular plate band (`v: 10` and `v: 22`, `u: 9`).
- `plateHeight` is raised to 30mm (from the usual 16mm) specifically to grow that
  solid band tall enough that two #8 counterbore heads fit one above the other
  without either drifting into the bevel.

## frame-hanger-right / frame-hanger-left

A mirrored pair of picture-frame toe-screw hangers (`FRAME_HANGER_RIGHT` /
`FRAME_HANGER_LEFT`, builders `frenchCleatFrameHangerRight` /
`frenchCleatFrameHangerLeft`, models `src/models/french-cleat-frame-hanger-right.ts`
and `-left.ts`). 30mm long, 18mm deep, `plateHeight: 30`, `holesPerRail: 0`,
`screwSpec: '#8'`. Each has two `counterboreCountersink` holes on the `front`
face at `v: 10` and `v: 22` mm, angled sideways with `tiltV` so the screw exits
the centre of an end face into the frame side:

| Variant | `tiltV` | entry `u` (mm) | exits |
|---------|---------|----------------|-------|
| frame-hanger-right | +68° | 7.72 | `endB` (Z = length) |
| frame-hanger-left | −68° | 22.28 (length − 7.72) | `endA` (Z = 0) |

Each hole sets `protrusion: 9.525` (tip 3/8" past the exit face; default is
6.35). `units: 'mm'` is required on these holes — the default `'frac'` would
read `u` as a fraction. The axial math lives in `src/cleat/pocket.ts`
(`solveToeScrewAngle` solves for a feasible `tiltV` from a desired exit); the
original design is `docs/design/frame-hanger-design.md` (historical).

## Engine change: `holesPerRail: 0` suppresses the synthesized front/back row

Previously `buildSchedule` always synthesized a horizontal front row (and, with
`backRow`, a back row), clamping `holesPerRail` to a minimum of 1. It now permits
`0`: `holesPerRail: 0` synthesizes neither the front nor the back row, so a
profile can define its own `holes[]`/`generators[]` exclusively. A non-finite
value (NaN) still falls back to the default of 3.

All the profiles above need this — each replaces the default horizontal row
with a different hole strategy, and without suppression the synthesized front row
would appear alongside their own holes.

Caveat: `verticalHoles` with `verticalCount: 0` places its holes at the midpoints
of the `front-row` generator. If `holesPerRail: 0` suppresses the front row while
`verticalHoles` + `verticalCount: 0` are set, the midpoints reference resolves to
an unknown generator and throws a clear error. Either keep a front row, or set an
explicit `verticalCount >= 1`.
