/**
 * Value guardrails a type cannot express. Tracer scope: the assertHard checks the
 * frozen order names (finite u/v FIRST, off-face, off-stock) and the per-face
 * thin-wall tilt clamp. The near-collision / over-deep-recess soft warnings are a
 * later bead; warnSoft here reports only fired clamps.
 */

import type { Face, FeatureSpec, ResolvedConfig, ResolvedHole } from './params.js';
import { faceExtent, faceThroughSpan, pointOnStock, resolveFacePlacement } from './faces.js';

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
    }
    if (recessDepth > span) {
      console.warn(`holes[${i}] recess depth ${recessDepth}mm exceeds local stock ${span.toFixed(2)}mm on '${h.face}'`);
    }
  });
}
