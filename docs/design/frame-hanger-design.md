# French cleat picture-frame hanger — CODE ARCHITECTURE (frozen)

> **Status: implemented (historical).** Shipped as the `counterboreCountersink` hole type, `src/cleat/pocket.ts`, the `FRAME_HANGER_RIGHT` / `FRAME_HANGER_LEFT` presets in `src/cleat/variants.ts`, and `src/models/french-cleat-frame-hanger-{left,right}.ts`. The code is the source of truth: the shipped presets use `tiltV` ±68°, entry `u` 7.72 mm (right) / L−7.72 (left) and `protrusion` 9.525 mm, not the 60° / u 8 / 22 / default-protrusion values worked through in the design; that change was not logged as an erratum. The TS-port errata log is `docs/errata-ts.md`.

Design authority for the angled toe-screw variant. Interfaces below are **frozen**:
implementers who hit a wall append to `docs/errata-ts.md` and STOP; changes come
back as a design revision, never a local edit.

Scope: a NEW composite hole primitive (`counterboreCountersink`), the pocket-screw
geometry math (isolated in a new `pocket.ts`), guardrail additions, two mirror
presets + builders, and two model wrappers. Existing 8 hole types are untouched
(additive union member + additive switch case only).

---

## 0. Verifications against the brief's sketch (what I checked, not trusted)

**World direction `[-cosθ, 0, sinθ]` — CONFIRMED CORRECT.**
gl-matrix `mat4.fromYRotation(θ)` applied to local drill axis `+Z=[0,0,1]` yields
`[sinθ, 0, cosθ]` (local). `orientTool` (`faces.ts:145`) maps local `[lx,ly,lz]` →
`lx·uAxis + ly·vAxis + lz·inward`. For `front` (`faces.ts:59`)
`uAxis=[0,0,1]`, `vAxis=[0,1,0]`, `inward=[-1,0,0]`, so
`[sinθ,0,cosθ]` → `[-cosθ, 0, sinθ]`. Cross-checked the sign convention against the
shipped `FRONT_ANGLED_4IN` (`variants.ts:138`): `rotateX(41.63°)` → world
`[-cosφ,-sinφ,0]`, exit `X = 18 − 8/tan(41.63°) = 9`, matching that file's comment.

**Handedness — CONFIRMED.** For signed `tiltV`, `worldDir = [-cos(tiltV), 0, sin(tiltV)]`.
`tiltV > 0` → world `+Z` → **endB** (`Z=L`); `tiltV < 0` → **endA** (`Z=0`). No correction.

**Side-exit condition `tanθ ≥ (L−u)/t` — CONFIRMED.** The ray from `[t,v,u]` reaches the
back (`X=0`) at `s_back = t/cosθ` and endB (`Z=L`) at `s_side = (L−u)/sinθ`; side-first
requires `s_side ≤ s_back` ⟺ `tanθ ≥ (L−u)/t`. Left hand: `tan|θ| ≥ u/t`.

**CRITICAL DEFECT in the existing pipeline (new finding).** `faceTiltBounds`
(`guardrails.ts:16-23`) caps front-face `tiltV` at
`atan((length/2)/thickness)`. For this variant that is `atan(15/18) = 39.8°`, but the
geometry needs `60°`. `clampHoleTilts` (`guardrails.ts:26`) runs before `assertHard`
(`engine.ts:19,26`) and would silently reduce `60° → 39.8°`; the side-exit assert then
fails (`tan 39.8° = 0.833 < 22/18 = 1.222`). **The variant is dead-on-arrival unless
this type is exempted from the thin-wall clamp.** See §3.

---

## 1. NEW HOLE PRIMITIVE — frozen interface

### 1.1 Type name and discriminant

`type: 'counterboreCountersink'` — a drill-access counterbore cylinder with a
countersink cone seated at its **bottom** (depth `D`), not at the surface. Named for
the recess shape (composition of the two existing siblings), not the application; the
angle is expressed by `tiltV`, not by the type.

Rejected `countersink`/`counterbore` mutation: both anchor their recess at the entry
surface (`holes.ts:127,145`); neither can place a cone at depth `D`. A new member keeps
the existing 8 regression-free (the `never` exhaustiveness check at `holes.ts:219`
forces the new case to exist — compile-time guarantee).

### 1.2 `params.ts` — `HoleType` (append one member)

```ts
export type HoleType =
  | 'plain' | 'counterbore' | 'countersink' | 'keyhole'
  | 'slot' | 'captiveNut' | 'insert' | 'tapped'
  | 'counterboreCountersink';
```

### 1.3 `params.ts` — `HoleSpec` union (append one member)

```ts
  | (HoleCommon & {
      type: 'counterboreCountersink';
      /** Total screw length (mm). Default 19.05 (#8 × 3/4"). */
      screwLen?: number;
      /** Tip protrusion past the exit face into the frame (mm). Default 6.35 (1/4"). */
      protrusion?: number;
      /** Drill/driver-access floor for the counterbore depth D (mm). Default 10 (req #3). */
      minDrill?: number;
    })
```

All three optional with defaults, so a preset supplies only `tiltV` + `u`/`v` and the
seat depth is auto-derived (req #6). `depth` is inherited from `HoleCommon` but is
**`'through'`-only for this type** — `W` is always derived from geometry (§1.6/§2.5) and a
numeric `depth` is rejected HARD (§3.5), so a too-short blind bore is unrepresentable.
`boreD` deliberately
omitted — the drill-clearance cylinder is sized to `headD` (see §5, cost stated).

### 1.4 `params.ts` — `ResolvedHole` (append three optionals)

```ts
  screwLen?: number;
  protrusion?: number;
  minDrill?: number;
```

### 1.5 `config.ts` / `generators.ts` — NO CHANGE

The explicit-holes path (`generators.ts:218-228`) spreads `...h`, so the three new
fields flow through unchanged; `resolveHoleScrew` is untouched. `makeGenHole`
(`generators.ts:59`) cannot emit this type (the frozen `HoleOverride` collapses to
common fields only — `generators.ts:52-57`), so this primitive is **explicit-`holes[]`
only**, which is exactly right. Confirmed: no config resolution change required.

### 1.6 `holes.ts` — construction contract (local frame, drill axis = local `+Z`)

Add ONE case; change ONE line for `span`; add ONE guard on the mirror block.

**(a) `span` (replace `holes.ts:69`).** This type is `'through'`-only and always
auto-derives the axial path `W` from geometry (numeric `depth` is rejected HARD, §3.5):

```ts
const span = hole.type === 'counterboreCountersink'
  ? pocketAxialPath(geom, hole)                                   // W, always auto from geometry
  : (hole.depth === 'through' ? faceThroughSpan(geom, hole.face) : Number(hole.depth));
```

`throughLen = (span + 2·EPS)·lenScale` (unchanged, `holes.ts:76`). With `span=W` already
the full axial path and `lenScale = 1/(cosU·cosV) = 1/cos60° ≈ 2`, `throughLen ≈ 2·W` —
it **overshoots the exit by `1/cosθ`**, deliberate headroom that pushes the bore end well
past the side face (`z=L`) into air so the exit cut is clean. It does NOT equal the path
to the exit and MUST NOT be "corrected" to `W`: the implementer keeps `lenScale` for this
type exactly as the siblings do (the overshoot past `z>L` is subtracted from empty space
and is safe).

**(b) The case.** Local frame: surface at `z=0`, `+z` into material. Let
`headR = headD/2`, `shankR = (shankD+clear)/2`, `headExtra = headR·tanA`
(reuse the existing `cosA`/`tanA`/`headExtra`, `holes.ts:87-89`),
`coneDepth = (headR − shankR)/tan(csAngle/2)` (same formula as `countersink`,
`holes.ts:134-136`), `D = pocketSeatDepth(geom, hole)` (§2), `W = span`.

Primitive stack and exact local z-positions:

| sub-solid | radius | local z-span | notes |
|---|---|---|---|
| shank bore | `shankR` | `[-EPS, throughLen−EPS]` | reuse existing `bore(shankR)` |
| drill-clearance cylinder | `headR` | `[-(headExtra+EPS), D]` | outer end extended by `headExtra` for the tilted face-breach; **inner end at exactly `z=D`** |
| countersink cone | `headR → shankR` | `[D−EPS, D+coneDepth]` | **wide end welds `EPS` into the cylinder** (radius `headR` at `z=D`), narrow (`shankR`) at `z=D+coneDepth` |

`tool = union(bore(shankR), drillClear, cone)`.

**EPS weld at the seam (MANDATORY — manifold invariant).** The drill cylinder ends
at `z=D` and the cone begins at `z=D−EPS`, so the two solids **overlap by `EPS`** at
the seam rather than meeting on a coincident face. This is the repo's weld-bite
invariant (`csg.ts:17-18`, `EPS=0.1`, "unions bind solidly"); the normal `countersink`
welds clearance→cone the same way (`holes.ts:154-159`). The cone is built with total
height `coneDepth + EPS`: `cylinderElliptic({ height: coneDepth + EPS, startRadius:[headR,headR], endRadius:[shankR,shankR] })` translated so its wide base sits at
`z = D − EPS` (center `z = D − EPS + (coneDepth+EPS)/2`). A coincident face at `z=D`
would leave a non-welded internal wall — do NOT build the table's z-values without the
`EPS` overlap.

**Critical difference from `recessTilt` (`holes.ts:100-105`) — do NOT reuse it.**
`recessTilt` extends *both* ends by `headExtra` (`zIn = depth + headExtra`). At `θ=60°`,
`headExtra = 4.15·tan60° = 7.19 mm`, which would swallow the whole `1.95 mm` cone and
turn the seat into a flat bottom — the exact defect the brief forbids. This case extends
**only the outer end** (`zOut = -(headExtra+EPS)`, `zIn = D`); the cone below `z=D` is
the true seat. The seat is flush-or-below by construction because `D ≈ 12.7 mm` of
`headR`-radius clearance sits above the cone (>> `headExtra`), so no cone shift is needed.

**(c) Mirror block guard (`holes.ts:228`).** `depth` resolves to `'through'` for this
type, so add `&& hole.type !== 'counterboreCountersink'` to the mirror condition — the
seat is always at the entry face by construction; `headFace` is unsupported for this type.

**Tilt handling** is otherwise the frozen sibling pattern: `rotateY(tiltV)` then
`rotateX(tiltU)` (`holes.ts:233-234`), then `orientTool`. `tiltU` MUST be 0 for this type
(asserted HARD, §3) — the side-exit math assumes pure `tiltV`.

---

## 2. MODEL GEOMETRY — derived numbers (chosen, not sketched)

### 2.1 Chosen dimensions and angle

| symbol | value | rationale |
|---|---|---|
| `cleatThickness` t | **18 mm** | realistic cleat depth (matches `side-mount-1in`, `variants.ts:152`) |
| `length` L | **30 mm** | gives `a=L−u=22`, a solid side exit at mid-thickness |
| `plateHeight` | **30 mm** | tall solid band for two stacked #8 seats (mirrors `side-mount-1in`) |
| `bevelAngle` | **45°** | default; `hookRise` auto = `t·tan45° = 18` |
| `θ = |tiltV|` | **60°** | steep toe screw; `cos60°=0.5` → clean `W = 2·(t−X_exit)`; `tan60°=1.732` clears the side-exit condition with margin |
| entry `u` | **8 mm** | length-wise seat, endA-side margin (like `side-mount` `u=9`) |
| entry `v` | **10 mm, 22 mm** | two stacked holes inside the 30 mm plate band (mirrors `side-mount`) |
| screw | **#8** `screwSpec:'#8'` | `shankD 4.4, headD 8.3, headDepth 4.0, csAngle 90` (`params.ts:194`) |

### 2.2 The math (right hand, exits endB `Z=L`; units mm, `clear=0`)

```
a       = L − u                       = 30 − 8            = 22.000
W       = a / sinθ                    = 22 / sin60°       = 25.403   (axial material path)
X_exit  = t − a / tanθ                = 18 − 22/1.73205   =  5.298   (on endB face, mid-thickness)
Z_exit  = L                           = 30                            (endB, by construction)
Y_exit  = v                           = 10 and 22                     (constant — bore stays at height v)
E (embed) = screwLen − protrusion     = 19.05 − 6.35      = 12.700
D       = max(minDrill, W − E)        = max(10, 12.703)   = 12.703   (counterbore/drill-access depth)
coneDepth = (headR−shankR)/tan45°     = (4.15−2.2)/1      =  1.950
seat cone spans local z               = [12.703, 14.653]
protrusion (actual) = screwLen−(W−D)  = 19.05 − 12.700    =  6.350   ✔ exactly nominal (D not floored)
```

`depth` passed to the hole: **`'through'` (default) → engine auto-derives `W = 25.403`**.
Numeric `depth` is rejected HARD for this type (§3.5) — auto-W only, no override.

**Side-exit validity:** `tanθ ≥ a/t` → `1.732 ≥ 22/18 = 1.222` ✔ (margin 0.51).

### 2.3 Left vs right (handedness expression)

Handedness = **sign of `tiltV`** (naming convention, mirror-symmetric pair):

| hand | `tiltV` | exit face | `a` | world dir |
|---|---|---|---|---|
| **right** | **+60°** | endB (`Z=L`) | `L − u = 22` | `[-0.5, 0, +0.866]` |
| **left** | **−60°** | endA (`Z=0`) | `u = 8`  | `[-0.5, 0, −0.866]` |

Left-hand recompute (`a = u = 8`): `W = 8/sin60° = 9.238`, `X_exit = 18 − 8/tan60° = 13.381`,
`D = max(10, 9.238−12.7) = 10.000` (**floors** → protrusion `= 19.05−(9.238−10) = 19.81 mm`).

That is unacceptable — a left/right pair must be geometric mirrors, so **left uses the same
`a` as right** by placing entry `u` at the *far* end: **left entry `u = L − 8 = 22 mm`,
`tiltV = −60°`**, giving `a = u = 22`, identical `W/D/X_exit` to the right hand. This is the
mirror of the part about the mid-length plane `Z = L/2`, which is the correct definition of
the handed pair. Encoded in the shared preset factory (§4) as `u = handSign>0 ? 8 : L−8`.

Direction is derived in `pocket.ts` from `resolveFacePlacement(front)` axes + the same
`rotateY(tiltV)`, NOT hardcoded, so it cannot drift from `holes.ts` if the axis
convention ever changes (single source of truth).

### 2.4 Holes per piece

**Two** per piece: same `u` (8 right / 22 left), `v ∈ {10, 22}` mm, `tiltV = ±60°`.
Two stacked toe-screws into one frame member. Centers 12 mm apart (> `shankD 4.4`) — no
`warnSoft` collision (`guardrails.ts:126`).

### 2.5 `pocket.ts` — NEW FILE, frozen signatures (the shared geometry primitive)

Pure param/vector math, zero CSG. Consumers: `holes.ts` (build) **and** `guardrails.ts`
(validate) — a genuine shared primitive with two named consumers.

```ts
/** Pocket-screw axial geometry. Depends on params + faces only (no CSG). */
import type { ResolvedConfig, ResolvedHole, Vec3 } from './params.js';

export const POCKET_DEFAULTS: { screwLen: number; protrusion: number; minDrill: number };
//   = { screwLen: 19.05, protrusion: 6.35, minDrill: 10 }

/** Entry point in mm-world for the hole (front-face placement in real mm). */
export function pocketEntryPoint(geom: ResolvedConfig, hole: ResolvedHole): Vec3;

/** World unit drill direction = rotateY(tiltV)·[0,0,1] mapped through the
 *  resolveFacePlacement(face) axes. Derived, never hardcoded. */
export function pocketDrillDir(geom: ResolvedConfig, hole: ResolvedHole): Vec3;

/** Axial material path W = a/sin|tiltV|, a = (tiltV>0 ? L−u_mm : u_mm). Always
 *  geometry-derived; a numeric `hole.depth` is rejected upstream (§3.5), never read here. */
export function pocketAxialPath(geom: ResolvedConfig, hole: ResolvedHole): number;

/** World exit point = entry + W·dir. Lands on endB (tiltV>0) or endA (tiltV<0). */
export function pocketExitPoint(geom: ResolvedConfig, hole: ResolvedHole): Vec3;

/** Drill-access counterbore depth D = max(minDrill, W − (screwLen − protrusion)). */
export function pocketSeatDepth(geom: ResolvedConfig, hole: ResolvedHole): number;

/** True iff the ray reaches the intended side face before the back:
 *  tan|tiltV| ≥ a/t  (equivalently exitPoint.X ≥ −tol). */
export function pocketSideExitReachable(geom: ResolvedConfig, hole: ResolvedHole): boolean;

/** Exit thickness X (t/2 = dead center of the thickness). */
export function pocketExitThickness(geom: ResolvedConfig, hole: ResolvedHole): number;

/** Backward solve: target exit + protrusion → feasible tiltV window + leverage-optimal
 *  angle/entry (design §2.6). Pure scalars in, no ResolvedHole. */
export function solveToeScrewAngle(target: ToeScrewTarget): ToeScrewSolution;
```

### 2.6 Backward solve — angle + entry from a target exit and protrusion

§2.2 runs forward (angle → exit). `solveToeScrewAngle` (pocket.ts) runs backward: *"I want the
tip to exit the end face at thickness `X_exit` (t/2 = dead center) and protrude `protrusion` mm
with a `screwLen` screw — what tiltV, and where's the entry?"* With `ΔX = t − X_exit` (the
thickness the bore crosses from the front entry):

```
W = ΔX / cosθ                     axial path            (thickness component W·cosθ = ΔX)
a = W·sinθ = ΔX·tanθ              length component      → entry u = L − a   (endB hand)
D = W − (screwLen − protrusion)   counterbore seat depth for the wanted protrusion
```

**The angle is not uniquely fixed by "centered + protrusion"** — `D` slides to hold the
protrusion, so a whole family of θ works. Two depth limits close it into a window
(θ(W) = acos(ΔX/W), increasing in W ⇒ wLo→θmin, wHi→θmax; `E = screwLen − protrusion`):

```
drill access   D ≥ minDrill                          ⇒ W ≥ minDrill + E
recess fits    D + coneDepth + recessClearance ≤ t   ⇒ W ≤ t − coneDepth − recessClearance + E
```

plus two steep-side caps: θ ≤ `skimLimit` (70°, front-skim thin wall) and entry `u ≥ 0`
(θ ≤ atan(L/ΔX)).

**Leverage.** The toe screw clamps the plastic↔frame joint whose plane is the end face
(normal ≈ the length axis); the clamping fraction of the axial screw force is **sinθ**,
monotonic in θ. So the leverage-optimal angle is the **steepest feasible = θmax**. Any θ in
[θmin, θmax] is geometrically valid — choose another point if a specific load favours a
different criterion.

**Worked example — the shipped frame hanger** (t=18, L=30, X_exit=9 center, screwLen 19.05,
protrusion 9.525 = 3/8", coneDepth 1.95, minDrill 10; E = 9.525):

```
θmin:  W = 10 + 9.525          = 19.525  → acos(9/19.525) = 62.6°
θmax:  W = 18 − 1.95 + 9.525   = 25.575  → acos(9/25.575) = 69.4°   (recess bottoms on the front face, 0 margin)
```

Feasible window **62.6°–69.4°**. The steep edge zeroes the recess margin, so the shipped preset
backs off with `recessClearance = 1.5` → **θ ≈ 68°, entry u ≈ 7.72, D ≈ 14.5** (1.5 mm of stock
left above the recess). Equivalently:

    solveToeScrewAngle({ length: 30, cleatThickness: 18, exitThickness: 9,
                         protrusion: 9.525, coneDepth: 1.95, recessClearance: 1.5 })
    // → thetaOptimalDeg ≈ 68.0, entryU ≈ 7.72, seatDepth ≈ 14.5, axialPath ≈ 24.0

---

## 3. GUARDRAILS (`guardrails.ts`)

Guarantee order preference (per house rules): construction-time > boot/assert > warn.

**(HARD — `assertHard`, throw), scoped to `type === 'counterboreCountersink'`:**

1. **`tiltU` must be 0.** Compound tilt is unsupported (side-exit math assumes pure
   `tiltV`). *Rationale: make the unsupported case a boot error, not a silent wrong bore.*
2. **`tiltV` finite and non-zero.** `θ=0` → no side deflection (bore exits the back).
3. **`pocketSideExitReachable` true** (`tanθ ≥ a/t`, i.e. `X_exit ≥ 0`). If false the bore
   blows out the back before the side and `W` is invalid. *Boot-time impossibility of the
   wrong-exit class — the strongest guarantee available without an in-engine ray solver
   (see §5 deferred).*
4. **Exit lands ON a side face AND on stock.** Assert BOTH: (a) `pocketExitPoint.Z ≈ 0`
   (endA) or `≈ L` (endB) within `tol` — the bore actually breaches a side face, not a
   blind interior point; and (b) `pointOnStock(pocketExitPoint)` true — it is not above the
   bevel line on the trapezoidal end. Existing `assertHard` checks only the entry center
   (`guardrails.ts:99`); this closes both the blind-bore and the bevel-overshoot gaps.
   (With auto-W only — check 4a is redundant-by-construction today, but it pins the
   side-face invariant so a future numeric-`depth` reintroduction cannot silently create a
   blind bore.)

5. **`depth` must be `'through'` (auto-W).** A numeric `depth` is REJECTED for this type.
   The axial path `W` is derived solely from geometry (§2.5), so a user-supplied depth
   shorter than `W_auto` — which would make the "exit" a blind interior point that passes
   every other check — is **unrepresentable**, not merely guarded. This is the chosen
   guarantee (top of the ladder over check 4a).

**(SOFT — `warnSoft`, console.warn):**

6. **Seat flooring.** If `W − E < minDrill` (`pocketSeatDepth` floored), warn that the tip
   protrudes more than `protrusion` mm (`= screwLen − (W − minDrill)`). Drill access wins
   (brief §Key constant) — warn, don't block.
7. **Recess-deeper-than-stock.** Extend the existing switch (`guardrails.ts:147-153`):
   add `else if (h.type === 'counterboreCountersink') recessDepth = pocketSeatDepth(...) + coneDepth`.
8. **Front-skim.** If `θ > 70°` warn (bore runs just under the front face; thin residual
   wall — see §5). Mitigates the clamp bypass below.

**(CONSTRUCTION-TIME, no guardrail needed):**

- `D` floor is enforced by `max(minDrill, …)` inside `pocketSeatDepth` — under-run is
  unrepresentable.
- `W − E` "sanity": no separate check; flooring is the defined behavior (item 5 warns).

**`clampHoleTilts` change (MANDATORY — see §0 defect):**
Skip the `tiltU`/`tiltV` thin-wall clamp for `type === 'counterboreCountersink'`. The
generic `faceTiltBounds` heuristic (protect against side-exit) is *antithetical* to this
type, whose side-exit is intentional and is instead validated exactly by HARD checks 3–4.
Without this bypass the `60°` tilt is clamped to `39.8°` and check 3 throws — the variant
cannot build. This is the type-aware guarantee *replacing* the broad heuristic.

---

## 4. FILE LIST + DEPENDENCY DAG (build order)

```
params.ts            (root; unchanged deps)
  └─ faces.ts        (unchanged; authority reused by pocket)
       └─ pocket.ts        [NEW]   depends: params, faces
            ├─ holes.ts    [EDIT]  depends: params, faces, pocket, csg
            └─ guardrails.ts [EDIT] depends: params, faces, pocket
  engine.ts          (unchanged; order already correct)
  variants.ts        [EDIT]  depends: params, engine
  index.ts           [EDIT]  barrel
  src/models/*.ts    [NEW×2] depends: cleat/index
```

Ordered work units (serialized; each a fresh-context bead):

1. **`src/cleat/params.ts`** [EDIT] — `HoleType` member, `HoleSpec` union member,
   `ResolvedHole` fields (§1.2–1.4). No behavior; pure type surface.
2. **`src/cleat/pocket.ts`** [NEW] — the six pure functions + `POCKET_DEFAULTS` (§2.5).
   Root of the new geometry; unit-testable in isolation.
3. **`src/cleat/holes.ts`** [EDIT] — `span` line, the `counterboreCountersink` case,
   mirror-block guard (§1.6). Imports `pocket`.
4. **`src/cleat/guardrails.ts`** [EDIT] — clamp bypass, HARD checks 1–4, SOFT checks 5–7
   (§3). Imports `pocket`.
5. **`src/cleat/variants.ts`** [EDIT] — shared preset factory + two presets + two
   builders + two `VARIANTS` entries (below).
6. **`src/cleat/index.ts`** [EDIT] — re-export the two presets, two builders; optionally
   the `pocket` helpers.
7. **`src/models/french-cleat-frame-hanger-right.ts`** [NEW] — `export const main = () => frenchCleatFrameHangerRight();`
8. **`src/models/french-cleat-frame-hanger-left.ts`**  [NEW] — mirror.

`config.ts` and `generators.ts`: **no change** (§1.5).

### 4.1 `variants.ts` — shared preset factory (handedness as a parameter)

```ts
/** Two stacked toe-screw holes; handedness is the SIGN of tiltV, entry u mirrored
 *  about L/2 so left/right are exact geometric mirrors (identical W/D/X_exit).
 *  Each emitted HoleSpec MUST set units:'mm' (like SIDE_MOUNT_1IN) — the default 'frac'
 *  with u=8 would be read as fraction and throw off-face at assertHard check (3). */
function frameHangerHoles(handSign: 1 | -1): HoleSpec[];
//   returns two specs, each: { face:'front', type:'counterboreCountersink', units:'mm',
//                              u: handSign>0 ? 8 : L-8, v: (10 | 22), tiltV: handSign*60 }

export const FRAME_HANGER_RIGHT: Partial<FrenchCleatParams>;  // base + frameHangerHoles(1)
export const FRAME_HANGER_LEFT:  Partial<FrenchCleatParams>;  // base + frameHangerHoles(-1)
// base = { length:30, cleatThickness:18, bevelAngle:45, plateHeight:30, holesPerRail:0, screwSpec:'#8' }

export function frenchCleatFrameHangerRight(overrides?: Partial<FrenchCleatParams>): Geom3;
export function frenchCleatFrameHangerLeft(overrides?: Partial<FrenchCleatParams>): Geom3;
// VARIANTS += { 'frame-hanger-right': …, 'frame-hanger-left': … }
```

The factory is the shared primitive (named consumers: `FRAME_HANGER_RIGHT`,
`FRAME_HANGER_LEFT`); the mirror difference arrives as `handSign`, never as a
consumer-conditional. `L = 30` is referenced once so the `L−8` mirror can't drift.

---

## 5. COSTS & EDGE CASES (stated)

**Does NOT cover:**
- Compound tilt (`tiltU ≠ 0`) — rejected HARD (§3.1). One-plane toe screw only.
- Stepped plate (`plateThickness ≠ cleatThickness`) — existing `assertHard`
  (`guardrails.ts:76-86`) already rejects front-band holes there; this variant keeps the
  default (`plateThickness=0`→auto=cleat). A constraint, not new code.
- Generator-produced pocket screws — explicit `holes[]` only (§1.5). Intentional.
- No separate driver-clearance diameter: the drill-clearance cylinder is sized to `headD`
  (8.3 mm). If a driver bit is wider than the head, widen via a per-hole `headD` override.
  Cost: no dedicated knob; add `boreD?` later if a real bit needs it (additive, no break).

**Tilt-aware accuracy limits at large θ:** the `headExtra = headR·tanθ` outer extension of
the drill-clearance cylinder grows without bound as `θ→90°` (`7.19 mm` at 60°, `23.5 mm`
at 80°). The front-face opening becomes an elongated teardrop (cosmetic over-cut), same
tradeoff as the existing tilted `counterbore`/`countersink`, just more pronounced.
**Recommended `θ ∈ [30°, 70°]`**; `>70°` warns (§3.7).

**When `D` floors at 10 (short `W < 22.7`):** the seat cannot deepen, so the tip protrudes
`> 6.35 mm` (`= 19.05 − (W − 10)`). Accepted by the brief (drill access is the hard
constraint); `warnSoft` reports it (§3.5). The chosen dims give `W = 25.4 > 22.7`, so the
shipped part does **not** floor — protrusion is exactly `6.35 mm`.

**Degenerate θ:**
- `θ → 0`: `sinθ → 0`, `W → ∞`, `X_exit < 0` → HARD check 3 throws (no side exit). Handled.
- `θ → 90°`: `cosθ → 0`, `X_exit → t` (bore skims just under the front face), `headExtra → ∞`.
  Check 3 always passes but the residual wall between bore and front face → 0 — **the clamp
  bypass removes thin-wall protection here.** This is the primary residual risk; §3.7 warns
  at 70°. A future hard wall-thickness check is the real fix (deferred).

**Bevel / `pointOnStock` interaction:** the bore travels at constant `Y=v`; the highest
hole (`v=22`) sits below `bevelYAt(X)` for all `X ∈ [5.3, 18]`
(`bevelYAt(5.3) = 30+5.3 = 35.3 > 22`), so no bevel intersection. The general risk (high
`v` exit landing above the bevel on the trapezoidal end) is closed by HARD check 4
(`pointOnStock(exit)`), which the existing entry-only check missed.

**Deferred (stated cost, not built):** an in-engine ray-vs-face solver that computes the
exit face *and* `W` for any tilt would move the "wrong exit" class from boot-time (check 3)
to construction-time impossibility — the top of the guarantee ladder. Not built: it is a
new failure surface and out of scope; the boot-time assert is the chosen guarantee.

---

## 6. TEST ARCHITECTURE

- **`pocket.ts` (highest value, pure):** unit-test all six functions in isolation against
  the closed-form numbers in §2.2 for both hands, the floor case (left-at-near-end),
  and `θ→0` (unreachable) — no CSG, no harness.
- **`holes.ts` case (measurement):** build the tool for the right hand; assert it is a
  valid `Geom3` and its bounding box reaches `Z ≈ L` and `X ≈ X_exit` on endB (the exit
  actually lands where the math says). Mutation-probe: perturb `D` and confirm the seat
  z-position test fails.
- **`guardrails.ts` (behavioral):** assert throw on `tanθ < a/t`, throw on off-stock exit,
  throw on `tiltU ≠ 0`, and warn on the floored (left-near-end) case. Confirm the clamp
  bypass leaves `tiltV=60°` intact.
- **Conformance boundaries:** (a) the `HoleSpec` union ↔ `buildHoleTool` `never` switch —
  adding a type without a case is a compile error; (b) `pocket.ts` closed-form math is the
  geometry conformance suite reused by both consumers.
- **Regression:** existing 8 types are code-path-untouched; a bbox/volume snapshot of
  `side-mount-1in` and `front-angled-4in` must be unchanged. `scripts/build.ts` globs
  `src/models/*.ts`, so the two new wrappers are smoke-built to STL automatically.

## 7. MAINTENANCE RISKS

1. **Clamp bypass = unguarded tilt** for this type. Only exit-reachability and
   exit-on-stock are checked, not the residual wall between bore and front face at high θ.
   Mitigation: §3.7 warn; real fix (wall-thickness check) deferred.
2. **Implicit `sign(tiltV) → exit side` contract.** Mitigated by deriving `pocketDrillDir`
   from `resolveFacePlacement` axes (single source), so a future axis-convention change
   self-corrects rather than silently inverting handedness. A conformance test pins it.
3. **`recessTilt` look-alike temptation.** An implementer may "simplify" the drill-clearance
   cylinder to `recessTilt(headR, D)` and silently destroy the cone seat (§1.6). Guard with
   the seat-z measurement test and a loud comment at the call site.
