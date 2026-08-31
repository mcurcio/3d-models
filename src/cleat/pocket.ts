/**
 * Pocket-screw axial geometry for the angled toe-screw hole (`counterboreCountersink`).
 *
 * Pure param/vector math, ZERO CSG. Depends on params + faces only. Consumers:
 * `holes.ts` (build the tool) AND `guardrails.ts` (validate) — a genuine shared
 * primitive with two named consumers, so the "exit face / axial path" contract has
 * a single source of truth that cannot drift between build and check.
 *
 * Frame: world X = thickness (0 = back, + toward front), Y = height, Z = length.
 * The drill axis is derived from `resolveFacePlacement(face)` axes + the same
 * `rotateY(tiltV)` that `holes.ts` applies, NOT hardcoded (design §2.3 / §7.2), so
 * a future axis-convention change self-corrects rather than silently inverting the
 * handedness.
 */

import type { ResolvedConfig, ResolvedHole, Vec3 } from './params.js';
import { faceExtent, resolveFacePlacement } from './faces.js';

const DEG = Math.PI / 180;

/** Pocket-screw defaults (#8 × 3/4" toe screw); see §1.3. */
export const POCKET_DEFAULTS: { screwLen: number; protrusion: number; minDrill: number } = {
  screwLen: 19.05,   // #8 × 3/4"
  protrusion: 6.35,  // 1/4" tip past the exit face
  minDrill: 10,      // drill/driver-access floor for D (req #3)
};

/** Entry `u` in mm for the hole's placement face. */
function entryUmm(geom: ResolvedConfig, hole: ResolvedHole): number {
  const ext = faceExtent(geom, hole.face);
  return hole.units === 'frac' ? hole.u * ext.uLen : hole.u;
}

/** Entry point in mm-world for the hole (front-face placement in real mm). */
export function pocketEntryPoint(geom: ResolvedConfig, hole: ResolvedHole): Vec3 {
  return resolveFacePlacement(geom, hole.face, hole.u, hole.v, hole.units).point;
}

/**
 * World unit drill direction. Local drill axis +Z=[0,0,1] under `rotateY(tiltV)`
 * becomes local `[sin tiltV, 0, cos tiltV]`, mapped through the face's
 * {uAxis, vAxis, inward} basis exactly as `orientTool` maps the built tool. Derived,
 * never hardcoded (single source of truth with holes.ts).
 */
export function pocketDrillDir(geom: ResolvedConfig, hole: ResolvedHole): Vec3 {
  const place = resolveFacePlacement(geom, hole.face, hole.u, hole.v, hole.units);
  const t = (hole.tiltV || 0) * DEG;
  const lx = Math.sin(t);   // local +X component after rotateY(tiltV)
  const lz = Math.cos(t);   // local +Z (drill-into-material) component
  // orientTool maps local [lx, ly, lz] -> lx·uAxis + ly·vAxis + lz·inward (ly = 0).
  return [
    lx * place.uAxis[0] + lz * place.inward[0],
    lx * place.uAxis[1] + lz * place.inward[1],
    lx * place.uAxis[2] + lz * place.inward[2],
  ] as const;
}

/**
 * Axial material path W = a / sin|tiltV|, a = (tiltV > 0 ? L − u_mm : u_mm). Always
 * geometry-derived; a numeric `hole.depth` is rejected upstream (§3.5), never read here.
 */
export function pocketAxialPath(geom: ResolvedConfig, hole: ResolvedHole): number {
  const uMm = entryUmm(geom, hole);
  const tiltV = hole.tiltV || 0;
  const a = tiltV > 0 ? geom.length - uMm : uMm;
  const s = Math.abs(Math.sin(tiltV * DEG));
  return s > 1e-9 ? a / s : Infinity;
}

/** World exit point = entry + W·dir. Lands on endB (tiltV > 0) or endA (tiltV < 0). */
export function pocketExitPoint(geom: ResolvedConfig, hole: ResolvedHole): Vec3 {
  const e = pocketEntryPoint(geom, hole);
  const d = pocketDrillDir(geom, hole);
  const W = pocketAxialPath(geom, hole);
  return [e[0] + W * d[0], e[1] + W * d[1], e[2] + W * d[2]] as const;
}

/** Exit thickness X (how centered the bore lands on the end face; t/2 = dead center). */
export function pocketExitThickness(geom: ResolvedConfig, hole: ResolvedHole): number {
  return pocketExitPoint(geom, hole)[0];
}

/** Drill-access counterbore depth D = max(minDrill, W − (screwLen − protrusion)). */
export function pocketSeatDepth(geom: ResolvedConfig, hole: ResolvedHole): number {
  const screwLen = hole.screwLen ?? POCKET_DEFAULTS.screwLen;
  const protrusion = hole.protrusion ?? POCKET_DEFAULTS.protrusion;
  const minDrill = hole.minDrill ?? POCKET_DEFAULTS.minDrill;
  const W = pocketAxialPath(geom, hole);
  const embed = screwLen - protrusion;
  return Math.max(minDrill, W - embed);
}

/**
 * True iff the ray reaches the intended side face before the back:
 * tan|tiltV| ≥ a/t, equivalently the exit point's X ≥ −tol (it does not blow out
 * the back X=0 first). Single source: computed from the derived exit point.
 */
export function pocketSideExitReachable(geom: ResolvedConfig, hole: ResolvedHole): boolean {
  const exit = pocketExitPoint(geom, hole);
  return exit[0] >= -1e-6;
}

/**
 * A target for the backward toe-screw solver (`solveToeScrewAngle`): pick a preset's
 * tiltV + entry from a desired exit position and tip protrusion, instead of guessing.
 * Front entry is at X = cleatThickness; the back/wall face is X = 0. All lengths mm.
 */
export interface ToeScrewTarget {
  length: number;            // L — part length along the bore's exit axis
  cleatThickness: number;    // t — thickness; front entry at X=t, exit end face crosses to X_exit
  exitThickness: number;     // desired exit X on the end face (t/2 = dead center of the thickness)
  screwLen?: number;         // default POCKET_DEFAULTS.screwLen (19.05 = #8 × 3/4")
  protrusion?: number;       // desired tip protrusion past the exit face; default POCKET_DEFAULTS.protrusion
  minDrill?: number;         // drill/driver-access floor for the seat depth D; default POCKET_DEFAULTS.minDrill
  coneDepth?: number;        // countersink cone depth below the seat (recess = D + coneDepth); default 0
  recessClearance?: number;  // stock to keep between the recess bottom and the far (front) face; default 0
  skimLimit?: number;        // max |tiltV| before the front-skim thin-wall warning; default 70
}

/** Result of the backward solve. Angles in degrees; W/D/u in mm. See design §2.6. */
export interface ToeScrewSolution {
  feasible: boolean;          // false when the window is empty (no angle meets every constraint)
  thetaMinDeg: number;        // shallow bound: seat depth D floored at minDrill (drill access)
  thetaMaxDeg: number;        // steep bound: recess+clearance reaches the far face, capped by skimLimit / entry-u≥0
  thetaOptimalDeg: number;    // leverage-optimal = steepest feasible (joint clamp ∝ sinθ, monotonic) = thetaMaxDeg
  axialPath: number;          // W at thetaOptimal
  seatDepth: number;          // D at thetaOptimal
  entryU: number;             // entry u for the +tiltV (endB) hand at thetaOptimal; the −tiltV (endA) mirror uses L − entryU
}

/**
 * Backward toe-screw solve — the inverse of `pocketAxialPath`/`pocketSeatDepth` (design §2.6).
 *
 * Forward math goes angle → exit. This goes the other way: "I want the tip to exit the end
 * face at thickness `exitThickness` (t/2 = center) and protrude `protrusion` mm using a
 * `screwLen` screw — what tiltV?" With ΔX = t − exitThickness (the thickness the bore crosses):
 *
 *   W = ΔX / cosθ                      (axial path; thickness component W·cosθ = ΔX)
 *   a = W·sinθ = ΔX·tanθ               (length component → entry u = L − a for the endB hand)
 *   D = W − (screwLen − protrusion)    (counterbore seat depth that yields the wanted protrusion)
 *
 * The angle is NOT uniquely pinned by "centered + protrusion": D slides to hold the protrusion,
 * so a whole family of θ works. Two depth limits close it into a window (θ(W) = acos(ΔX/W),
 * increasing in W, so wLo → θmin and wHi → θmax):
 *
 *   drill access   D ≥ minDrill                        ⇒ W ≥ minDrill + E
 *   recess fits    D + coneDepth + recessClearance ≤ t ⇒ W ≤ t − coneDepth − recessClearance + E
 *        with E = screwLen − protrusion
 *
 * plus two steep-side caps: θ ≤ skimLimit (front-skim thin-wall) and entry u ≥ 0
 * (θ ≤ atan(L/ΔX)). Leverage: the toe screw clamps the plastic↔frame joint whose plane is the
 * end face; the clamping fraction of the axial screw force is sinθ, monotonic in θ, so the
 * leverage-optimal angle is the steepest feasible = θmax. (Any θ in [θmin, θmax] is
 * geometrically valid — pick another point if a load favours a different criterion.)
 */
export function solveToeScrewAngle(target: ToeScrewTarget): ToeScrewSolution {
  const screwLen = target.screwLen ?? POCKET_DEFAULTS.screwLen;
  const protrusion = target.protrusion ?? POCKET_DEFAULTS.protrusion;
  const minDrill = target.minDrill ?? POCKET_DEFAULTS.minDrill;
  const coneDepth = target.coneDepth ?? 0;
  const recessClearance = target.recessClearance ?? 0;
  const skimLimit = target.skimLimit ?? 70;

  const dX = target.cleatThickness - target.exitThickness;   // thickness crossed, front → exit
  const embed = screwLen - protrusion;                       // screw length between seat and exit face
  const empty: ToeScrewSolution = {
    feasible: false, thetaMinDeg: NaN, thetaMaxDeg: NaN, thetaOptimalDeg: NaN,
    axialPath: NaN, seatDepth: NaN, entryU: NaN,
  };
  // Degenerate: exit at/behind the entry face (no forward thickness travel) → no front toe screw.
  if (dX <= 1e-9) return empty;

  // Angles here are in DEGREES; convert with the module `DEG` (radians per degree):
  // radians = deg·DEG, degrees = rad/DEG. (Deliberately reuse the one module constant
  // rather than a local inverse — two same-named `DEG`s with opposite meaning is a trap.)
  const thetaFromW = (W: number): number =>
    Math.acos(Math.min(1, Math.max(-1, dX / W))) / DEG;   // θ = acos(ΔX / W), increasing in W

  const wLo = minDrill + embed;                                            // D = minDrill
  const wHi = (target.cleatThickness - coneDepth - recessClearance) + embed;  // recess bottoms at far face
  const thetaMin = thetaFromW(wLo);
  const thetaMax = Math.min(
    thetaFromW(wHi),
    skimLimit,
    Math.atan(target.length / dX) / DEG,   // entry u ≥ 0
  );

  const feasible = thetaMax >= thetaMin - 1e-9;
  if (!feasible) {
    return { ...empty, thetaMinDeg: thetaMin, thetaMaxDeg: thetaMax };
  }
  const thetaOpt = thetaMax;
  const W = dX / Math.cos(thetaOpt * DEG);
  return {
    feasible: true,
    thetaMinDeg: thetaMin,
    thetaMaxDeg: thetaMax,
    thetaOptimalDeg: thetaOpt,
    axialPath: W,
    seatDepth: W - embed,
    entryU: target.length - dX * Math.tan(thetaOpt * DEG),
  };
}
