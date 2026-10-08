# French cleat picture-frame hanger — design brief

> **Status: implemented (historical).** Shipped as the `counterboreCountersink` hole type, `src/cleat/pocket.ts`, the `FRAME_HANGER_RIGHT` / `FRAME_HANGER_LEFT` presets in `src/cleat/variants.ts`, and `src/models/french-cleat-frame-hanger-{left,right}.ts`. The code is the source of truth: the shipped presets use `tiltV` ±68°, entry `u` 7.72 mm (right) / L−7.72 (left) and `protrusion` 9.525 mm, not the 60° / u 8 / 22 / default-protrusion values worked through in the design; that change was not logged as an erratum. The TS-port errata log is `docs/errata-ts.md`.

## Problem statement
Add a new French cleat model for picture-frame hangers, similar to the existing
`side-mount-1in` variant, with an **angled toe-screw** hole. Need **left and right**
variants (mirror handedness).

## Confirmed requirements (from the user)
1. Screw: **#8, 3/4" (19.05 mm) conical (flat) head wood screw** → countersink seat.
2. Screw tip extends **~1/4" (6.35 mm)** past the cleat material into the picture frame.
   The head recess must be extended deep enough to make up the difference between the
   axial material path and the screw's effective embedded length.
3. Drill access: the counterbore (drill-clearance) portion must be **≥ 10 mm deep**.
4. Hole **enters the `front` face and exits a `side` (`endA`/`endB`) face** — a
   perpendicular pair, so the bore is **angled** (toe/pocket screw). Confirmed with user.
5. **Left and right** variants: left exits one side, right exits the other.
6. Sink depth is **auto-derived from geometry** (user chose this), not a hand number.
7. Recess shape (user chose): a **cylindrical drill-clearance counterbore (≥10 mm deep)
   with a conical countersink at its BOTTOM** for the flat head to seat. NOT a deep cone,
   NOT just a wide bore.

## Key derived constant
Effective embedded length E = screwLen − protrusion = 19.05 − 6.35 = **12.7 mm**.
Counterbore depth D = **max(10, W − 12.7)** where W = axial material path length
(entry→exit along the drill axis). Floor at 10 mm wins when W is short (screw then
protrudes more than 6.35 mm — acceptable, drill access is the hard constraint).

## Why the existing hole engine can't express this (verified)
`src/cleat/holes.ts`: `countersink` anchors its cone at the entry surface (coneDepth
≈ (headR−shankR)/tan(angle/2) ≈ 1.85 mm for #8). `counterbore` gives a flat-bottom
cylinder (`headDepth` deep) that a conical head cannot seat into. Two stacked holes
both anchor their recess at the surface — cannot place a cone at depth D. So a new
composite primitive is required: **counterbore cylinder (depth D) → cone at z=D → shank**.

## Coordinate system facts (from faces.ts, verified)
- X = thickness (0=back, front face at X=`cleatThickness`=t); Y=height (0..H);
  Z=length (0..L; `endA` at Z=0, `endB` at Z=L).
- `front` placement: point=[t, v, u], inward=[-1,0,0], uAxis=[0,0,1] (u→+Z/length),
  vAxis=[0,1,0] (v→+Y/height). So on `front`, u = position along length, v = height.
- Tilt order (frozen): rotateY(tiltV) then rotateX(tiltU) in the local frame; local
  +Z is the drill axis. rotateY(tiltV) tilts the axis toward local ±X = world ±Z (the
  side faces) — **tiltV drives the front→side angle and the left/right handedness**.
- `through` bore length is sized to `faceThroughSpan(front)` = t only — NOT far enough
  to reach a side face. A front→side diagonal must set an explicit numeric `depth`.

## Proposed geometry (VERIFY / challenge this — it is a sketch, not gospel)
Local +Z after rotateY(θ) → world dir [-cosθ, 0, sinθ] (world [X,Y,Z]). Bore goes -X
(into material) and +Z (toward endB) for θ>0; -Z (toward endA) for θ<0.
Entry = [t, v, u]. Exit at endB (Z=L): s=(L−u)/sinθ, X_exit = t − (L−u)/tanθ.
Side-exit-before-back-exit requires **tanθ ≥ (L−u)/t**. W = (L−u)/sinθ.
Left variant: exit endA (Z=0), θ<0, W = u/|sinθ|, condition tan|θ| ≥ u/t.

Open questions for the architect to resolve:
- Choose the tilt angle θ (e.g. 45°?) and entry (u,v) so the exit lands cleanly on the
  side face within the frame's material, and W gives a sensible D. State the numbers.
- Should the two holes of the pair (side-mount has two) both be present? side-mount uses
  two holes at v=10 and v=22. Decide count/positions for the angled version.
- Counterbore diameter: default headD, or a named drill clearance? State choice + cost.

## Deliverable from the design phase
1. Frozen interface for the new hole primitive: exact field names/types added to the
   `HoleSpec` union (params.ts), `ResolvedHole` (params.ts), resolution in config.ts,
   and the local-frame construction contract in holes.ts (tilt-aware, like siblings).
2. The model's exact math: θ, entry (u,v) per hand, W, D formula, `depth` value,
   the validity condition, and where it's asserted (guardrail vs model-time).
3. Guardrail additions (guardrails.ts): e.g. side-exit condition, D floor, W>E sanity.
4. File list: new preset(s) in variants.ts, builder + VARIANTS registry, index.ts
   re-export, and the two `src/models/french-cleat-frame-hanger-{left,right}.ts` wrappers.
5. Costs/edge cases stated: what this does NOT cover, tilt-aware accuracy limits,
   what happens when D floors at 10, empty/degenerate cases.

## Constraints
- Additive change: do NOT alter behavior of existing 8 hole types (regression-free).
  Prefer a NEW discriminated `type` over mutating `countersink`/`counterbore` semantics.
- Match repo idiom: data-driven presets (Partial<FrenchCleatParams>), builder in
  variants.ts, one wrapper file per STL output (build globs src/models/*.ts).
- #8 spec (placeholder, params.ts:194): shankD 4.4, headD 8.3, headDepth 4.0, angle 90.
