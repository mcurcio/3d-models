/**
 * Value guardrails a type cannot express. Tracer scope: the assertHard checks the
 * frozen order names (finite u/v FIRST, off-face, off-stock) and the per-face
 * thin-wall tilt clamp. The near-collision / over-deep-recess soft warnings are a
 * later bead; warnSoft here reports only fired clamps.
 */

import type { Face, FeatureSpec, ResolvedConfig, ResolvedHole } from './params.js';
import { faceExtent, faceThroughSpan, pointOnStock, resolveFacePlacement } from './faces.js';
import {
  POCKET_DEFAULTS, pocketAxialPath, pocketExitPoint, pocketSeatDepth, pocketSideExitReachable,
} from './pocket.js';

const OPPOSITE_FACE: Partial<Record<Face, Face>> = {
  front: 'back', back: 'front', top: 'bottom', bottom: 'top', endA: 'endB', endB: 'endA',
};

/** Per-face broad thin-wall tilt bounds (a bound, not a safety guarantee). */
export function faceTiltBounds(geom: ResolvedConfig, face: Face): { maxU: number; maxV: number } {
  const ext = faceExtent(geom, face);
  const span = faceThroughSpan(geom, face);
  return {
    maxU: Math.min(80, Math.atan((ext.vLen / 2) / span) * 180 / Math.PI),
    maxV: Math.min(80, Math.atan((ext.uLen / 2) / span) * 180 / Math.PI),
  };
}

/** Clamp tiltU/tiltV per-face; record _clampedU/_clampedV for warnSoft. */
export function clampHoleTilts(geom: ResolvedConfig, holes: ResolvedHole[]): ResolvedHole[] {
  return holes.map((h) => {
    // Clamp bypass (design §0/§3): the generic thin-wall faceTiltBounds heuristic caps
    // front-face tiltV at atan((L/2)/t) = 39.8° here, but this type's side-exit is
    // INTENTIONAL and validated instead by the HARD checks (3)-(4) in assertHard. Without
    // this bypass the 60° tilt would be silently clamped to 39.8° and the variant could
    // not build. The type-aware guarantee replaces the broad heuristic for this type only.
    if (h.type === 'counterboreCountersink') return { ...h };
    const b = faceTiltBounds(geom, h.face);
    const out: ResolvedHole = { ...h };
    const tu = h.tiltU || 0;
    const tv = h.tiltV || 0;
    if (Math.abs(tu) > b.maxU) {
      const cu = (tu < 0 ? -1 : 1) * b.maxU;
      out.tiltU = cu;
      out._clampedU = { from: tu, to: cu };
    }
    if (Math.abs(tv) > b.maxV) {
      const cv = (tv < 0 ? -1 : 1) * b.maxV;
      out.tiltV = cv;
      out._clampedV = { from: tv, to: cv };
    }
    return out;
  });
}

/**
 * HARD checks (throw): (0) non-finite u/v FIRST (E5); (1) bad headFace; (2) stepped
 * front plate-band hole (E7); (3) off-face frac/mm; (4) off-stock (pointOnStock, E2/E3).
 */
export function assertHard(
  geom: ResolvedConfig, holes: ResolvedHole[], _features: FeatureSpec[],
): void {
  holes.forEach((h, i) => {
    // (0) Non-finite u/v FIRST: a NaN silently passes every comparison below and
    // then hangs the boolean engine (E5).
    if (typeof h.u !== 'number' || !isFinite(h.u) || typeof h.v !== 'number' || !isFinite(h.v)) {
      throw new Error(
        `holes[${i}] on '${h.face}' has a missing or non-numeric u/v (got u=${h.u}, v=${h.v})`,
      );
    }

    // (1) headFace on a through hole must be the placement face or its opposite.
    const opp = OPPOSITE_FACE[h.face];
    if (h.headFace && h.depth === 'through' && h.headFace !== h.face && h.headFace !== opp) {
      throw new Error(
        `holes[${i}] headFace '${h.headFace}' is neither '${h.face}' (head at entry) nor its ` +
        `opposite '${opp ?? 'n/a'}' (head at exit)`,
      );
    }

    // (2) Stepped-plate desync guard (errata E7). When plateThickness != cleatThickness
    // the FRONT surface is stepped at Y = plateHeight: the plate-band front sits at
    // X = plateThickness while resolveFacePlacement / pointOnStock / the through span
    // all model 'front' as the single plane X = cleatThickness. A front hole in the
    // plate band would be mis-placed / mis-measured — reject it with an actionable message.
    if (h.face === 'front' && geom.plateThickness !== geom.cleatThickness) {
      const cy = resolveFacePlacement(geom, h.face, h.u, h.v, h.units).point[1];
      if (cy <= geom.plateHeight + 1e-9) {
        throw new Error(
          `holes[${i}] on 'front' at Y=${cy.toFixed(2)}mm lies in the plate band, where ` +
          `plateThickness (${geom.plateThickness}) != cleatThickness (${geom.cleatThickness}) ` +
          `makes the front face stepped — front-band holes on a stepped plate are unsupported; ` +
          `drill 'back'/'bottom', raise v above the plate, or set plateThickness = cleatThickness`,
        );
      }
    }

    // (3) off-face frac/mm.
    if (h.units === 'frac') {
      if (h.u < 0 || h.u > 1) throw new Error(`holes[${i}] u=${h.u} off '${h.face}', must be 0..1`);
      if (h.v < 0 || h.v > 1) throw new Error(`holes[${i}] v=${h.v} off '${h.face}', must be 0..1`);
    } else {
      const ext = faceExtent(geom, h.face);
      if (h.u < 0 || h.u > ext.uLen) throw new Error(`holes[${i}] u=${h.u}mm off '${h.face}', must be 0..${ext.uLen}`);
      if (h.v < 0 || h.v > ext.vLen) throw new Error(`holes[${i}] v=${h.v}mm off '${h.face}', must be 0..${ext.vLen}`);
    }

    // (3) off real bevel-bounded stock.
    const center = resolveFacePlacement(geom, h.face, h.u, h.v, h.units).point;
    if (!pointOnStock(geom, center)) {
      const hint = h.face === 'top'
        ? "'top' is the bevel apex on a bevel-topped cleat; use 'bottom', 'front', 'back', or 'bevel'"
        : `its center is above the bevel line ('${h.face}' is bevel-bounded here) — lower v, or use 'front'/'bevel'`;
      throw new Error(`holes[${i}] on '${h.face}' does not land on stock — ${hint}`);
    }

    // Angled toe-screw HARD checks (design §3), scoped to this type only. These replace
    // the thin-wall clamp bypassed above with construction/boot-time impossibility of the
    // wrong-exit and blind-bore classes.
    if (h.type === 'counterboreCountersink') {
      const tol = 1e-6;
      // (5) depth must be 'through' (auto-W). A numeric depth shorter than W_auto would
      // make the "exit" a blind interior point that passes every other check — reject it
      // so a too-short blind bore is UNREPRESENTABLE (top of the guarantee ladder).
      if (h.depth !== 'through') {
        throw new Error(
          `holes[${i}] counterboreCountersink requires depth 'through' (auto-W) — a numeric ` +
          `depth (${String(h.depth)}) is rejected; the axial path W is derived from geometry`,
        );
      }
      // (1) compound tilt unsupported: the side-exit math assumes pure tiltV.
      if ((h.tiltU || 0) !== 0) {
        throw new Error(
          `holes[${i}] counterboreCountersink tiltU=${h.tiltU}° must be 0 — compound tilt is ` +
          `unsupported (pure tiltV toe screw only)`,
        );
      }
      // (2) tiltV finite and non-zero: θ=0 gives no side deflection (bore exits the back).
      if (typeof h.tiltV !== 'number' || !isFinite(h.tiltV) || h.tiltV === 0) {
        throw new Error(
          `holes[${i}] counterboreCountersink tiltV must be finite and non-zero (got ${h.tiltV}) — ` +
          `a straight bore exits the back, not a side face`,
        );
      }
      // (3) side-exit reachable: tan|tiltV| ≥ a/t. If false the bore blows out the back
      // before the side face and W is invalid (boot-time impossibility of the wrong exit).
      if (!pocketSideExitReachable(geom, h)) {
        throw new Error(
          `holes[${i}] counterboreCountersink tiltV=${h.tiltV}° is too shallow — the bore exits ` +
          `the back (X=0) before the intended side face (need tan|tiltV| ≥ a/t)`,
        );
      }
      // (4) exit lands ON a side face (endA Z≈0 or endB Z≈L) AND on real bevel-bounded
      // stock. Closes both the blind-bore and the bevel-overshoot gaps the entry-only
      // check (above) misses.
      const exit = pocketExitPoint(geom, h);
      const onSideFace = Math.abs(exit[2]) <= tol || Math.abs(exit[2] - geom.length) <= tol;
      if (!onSideFace) {
        throw new Error(
          `holes[${i}] counterboreCountersink exit Z=${exit[2].toFixed(3)} does not land on a ` +
          `side face (endA Z=0 or endB Z=${geom.length}) — it is a blind interior point`,
        );
      }
      if (!pointOnStock(geom, exit)) {
        throw new Error(
          `holes[${i}] counterboreCountersink exit (${exit.map((n) => n.toFixed(1)).join(', ')}) is ` +
          `off stock — above the bevel line on the trapezoidal end; lower v`,
        );
      }
    }
  });
}

/**
 * SOFT checks (console.warn, build continues): (1) a thin-wall tilt clamp fired
 * (recorded by clampHoleTilts); (2) two hole centers within shankD of each other
 * (likely collision); (3) a head / pocket recess deeper than the local stock.
 */
export function warnSoft(
  geom: ResolvedConfig, holes: ResolvedHole[], _features: FeatureSpec[],
): void {
  holes.forEach((h, i) => {
    if (h._clampedU) {
      console.warn(`holes[${i}] tiltU ${h._clampedU.from}° clamped to ${h._clampedU.to.toFixed(1)}° (thin-wall bound on '${h.face}')`);
    }
    if (h._clampedV) {
      console.warn(`holes[${i}] tiltV ${h._clampedV.from}° clamped to ${h._clampedV.to.toFixed(1)}° (thin-wall bound on '${h.face}')`);
    }
  });

  // (2) Near-collision: any two centers closer than the larger of their shank Ø.
  const pts = holes.map((h) => resolveFacePlacement(geom, h.face, h.u, h.v, h.units).point);
  for (let i = 0; i < holes.length; i++) {
    for (let j = i + 1; j < holes.length; j++) {
      const a = pts[i];
      const b = pts[j];
      const hi = holes[i];
      const hj = holes[j];
      if (a == null || b == null || hi == null || hj == null) continue;
      const d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      const minD = Math.max(hi.screw.shankD, hj.screw.shankD);
      if (d < minD) {
        console.warn(`holes[${i}] and holes[${j}] centers ${d.toFixed(2)}mm apart (< shankD ${minD}mm) — likely collision`);
      }
    }
  }

  // (3) Recess deeper than the local stock at that face.
  holes.forEach((h, i) => {
    const span = faceThroughSpan(geom, h.face);
    let recessDepth = 0;
    if (h.type === 'counterbore' || h.type === 'slot' || h.type === 'countersink') {
      recessDepth = h.screw.headDepth;
    } else if (h.type === 'insert') {
      recessDepth = h.insertDepth ?? 0;
    } else if (h.type === 'captiveNut') {
      recessDepth = (h.pocketDepth ?? 0) + (h.nutThickness ?? 0);
    } else if (h.type === 'counterboreCountersink') {
      // Seat sits at depth D; the cone adds coneDepth below it (design §3.7).
      const clear = h.holeClearance ?? geom.holeClearance ?? 0;
      const headR = h.screw.headD / 2;
      const shankR = (h.screw.shankD + clear) / 2;
      const tan = Math.tan(((h.screw.countersinkAngle || 90) / 2) * (Math.PI / 180));
      const coneDepth = tan > 1e-6 ? (headR - shankR) / tan : h.screw.headDepth;
      recessDepth = pocketSeatDepth(geom, h) + coneDepth;
    }
    if (recessDepth > span) {
      console.warn(`holes[${i}] recess depth ${recessDepth}mm exceeds local stock ${span.toFixed(2)}mm on '${h.face}'`);
    }
  });

  // Angled toe-screw soft warnings (design §3.6/§3.8), scoped to this type.
  holes.forEach((h, i) => {
    if (h.type !== 'counterboreCountersink') return;
    // (6) Seat flooring: if W − E < minDrill the seat can't deepen, so the tip protrudes
    // more than `protrusion` mm. Drill access wins (brief) — warn, don't block.
    const screwLen = h.screwLen ?? POCKET_DEFAULTS.screwLen;
    const protrusion = h.protrusion ?? POCKET_DEFAULTS.protrusion;
    const minDrill = h.minDrill ?? POCKET_DEFAULTS.minDrill;
    const W = pocketAxialPath(geom, h);
    if (W - (screwLen - protrusion) < minDrill) {
      const actual = screwLen - (W - minDrill);
      console.warn(
        `holes[${i}] counterboreCountersink seat floored at minDrill ${minDrill}mm — tip ` +
        `protrudes ${actual.toFixed(2)}mm (> nominal ${protrusion}mm); drill access wins`,
      );
    }
    // (8) Front-skim: at θ>70° the bore runs just under the front face (thin residual
    // wall) and the clamp bypass removes thin-wall protection here.
    if (Math.abs(h.tiltV || 0) > 70) {
      console.warn(
        `holes[${i}] counterboreCountersink tiltV=${h.tiltV}° > 70° — the bore skims just under ` +
        `the front face (thin residual wall); the thin-wall clamp is bypassed for this type`,
      );
    }
  });
}
