/**
 * The 7-face `(u,v)` rule + silhouette authority + the world-orient helper.
 *
 * The `(u,v)` placement rule is FROZEN by the v1 spec, so the full face switch is
 * ported here verbatim (not a per-face stub): origin at each face's global-min
 * corner; +u tracks +Z on the five long faces / +X on the two ends; +v toward the
 * global max, up-slope on the bevel. The tracer exercises the `front` branch.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { Face, ResolvedConfig, Units, Vec3 } from './params.js';

const { mat4 } = modeling.maths;
const { transform } = modeling.transforms;

/**
 * BOUNDING in-plane rectangle — defines the (u,v) fraction frame ONLY. NOT the
 * real silhouette (top degenerate, ends trapezoidal): that is pointOnStock's job
 * (errata E2/E3). THROWS on an unknown face.
 */
export function faceExtent(geom: ResolvedConfig, face: Face): { uLen: number; vLen: number } {
  switch (face) {
    case 'front':
    case 'back':
      return { uLen: geom.length, vLen: geom.height };
    case 'top':
    case 'bottom':
      return { uLen: geom.length, vLen: geom.cleatThickness };
    case 'endA':
    case 'endB':
      return { uLen: geom.cleatThickness, vLen: geom.height };
    case 'bevel':
      return { uLen: geom.length, vLen: Math.hypot(geom.cleatThickness, geom.hookRise) };
    default:
      throw new Error(`faceExtent: '${String(face)}' is not a face`);
  }
}

/**
 * The single (u,v) rule for all 7 faces; {uAxis,vAxis,inward} orthonormal on every
 * face incl. bevel. Bevel rides the mateClearance-lowered slope (backTopY) so bevel
 * holes stay on stock. Off-face is NOT thrown here (assertHard owns it).
 */
export function resolveFacePlacement(
  geom: ResolvedConfig, face: Face, u: number, v: number, units: Units,
): { point: Vec3; inward: Vec3; uAxis: Vec3; vAxis: Vec3 } {
  const ext = faceExtent(geom, face);
  const uMm = units === 'frac' ? u * ext.uLen : u;
  const vMm = units === 'frac' ? v * ext.vLen : v;
  const t = geom.cleatThickness;
  const H = geom.height;
  const L = geom.length;
  // Effective back-top corner: bevel is lowered by bevelDrop when mateClearance > 0.
  const ph = geom.backTopY ?? geom.bevelBaseY;

  switch (face) {
    case 'front':
      return { point: [t, vMm, uMm], inward: [-1, 0, 0], uAxis: [0, 0, 1], vAxis: [0, 1, 0] };
    case 'back':
      return { point: [0, vMm, uMm], inward: [1, 0, 0], uAxis: [0, 0, 1], vAxis: [0, 1, 0] };
    case 'top':
      return { point: [vMm, H, uMm], inward: [0, -1, 0], uAxis: [0, 0, 1], vAxis: [1, 0, 0] };
    case 'bottom':
      return { point: [vMm, 0, uMm], inward: [0, 1, 0], uAxis: [0, 0, 1], vAxis: [1, 0, 0] };
    case 'endA':
      return { point: [uMm, vMm, 0], inward: [0, 0, 1], uAxis: [1, 0, 0], vAxis: [0, 1, 0] };
    case 'endB':
      return { point: [uMm, vMm, L], inward: [0, 0, -1], uAxis: [1, 0, 0], vAxis: [0, 1, 0] };
    case 'bevel': {
      const hr = geom.hookRise;
      const slope = Math.hypot(t, hr) || 1;
      const vx = t / slope, vy = hr / slope;
      return {
        point: [vx * vMm, ph + vy * vMm, uMm],
        inward: [hr / slope, -t / slope, 0],
        uAxis: [0, 0, 1],
        vAxis: [vx, vy, 0],
      };
    }
    default:
      throw new Error(`resolveFacePlacement: '${String(face)}' is not a face`);
  }
}

/** Stock depth a 'through' bore must span along the inward axis for the face. */
export function faceThroughSpan(geom: ResolvedConfig, face: Face): number {
  switch (face) {
    case 'front':
    case 'back':
      return geom.cleatThickness;
    case 'top':
    case 'bottom':
      return geom.height;
    case 'endA':
    case 'endB':
      return geom.length;
    case 'bevel':
      return Math.hypot(geom.cleatThickness, geom.height);
    default:
      throw new Error(`faceThroughSpan: '${String(face)}' is not a face`);
  }
}

/**
 * SINGLE authority for the body top silhouette: bevel diagonal + returnLip rib +
 * hookTip chamfer. buildCleatBody MUST match it; pointOnStock tests against it.
 */
export function bevelYAt(geom: ResolvedConfig, x: number): number {
  const t = geom.cleatThickness;
  let y = t <= 0 ? geom.backTopY : geom.backTopY + (geom.hookRise / t) * x;
  // Return-lip rib: flat top at topY over the front strip.
  if (geom.returnLip > 0 && geom.lipW > 0 && x >= t - geom.lipW - 1e-9) {
    y = geom.topY;
  }
  // Hook-tip chamfer: the 45° line x + y = C removes the top-front corner.
  if (geom.hookTip === 'chamfer' && geom.hookTipSize > 0) {
    const C = t + geom.topY - geom.hookTipSize;
    y = Math.min(y, C - x);
  }
  return y;
}

/**
 * True containment test (0..t × 0..L × y ≤ bevelYAt(x)) — flags the degenerate
 * top, high-v trapezoidal ends, high-v short back. Self-corrects if the profile
 * changes (single silhouette authority via bevelYAt).
 */
export function pointOnStock(geom: ResolvedConfig, p: Vec3): boolean {
  const tol = 1e-6;
  const [x, y, z] = p;
  if (x < -tol || x > geom.cleatThickness + tol) return false;
  if (z < -tol || z > geom.length + tol) return false;
  if (y < -tol) return false;
  if (y > bevelYAt(geom, x) + tol) return false;
  return true;
}

/**
 * Map a local-frame tool (drill axis = local +Z into material, u = +X, v = +Y)
 * into world via a mat4 whose columns are [uAxis, vAxis, inward, point]. v2 mat4
 * is column-major (translation at indices 12–14), so local +X → uAxis, +Y → vAxis,
 * +Z → inward. REPLACES v1 CSG.Matrix4x4 + tool.transform(m).
 */
export function orientTool(
  tool: Geom3, uAxis: Vec3, vAxis: Vec3, inward: Vec3, point: Vec3,
): Geom3 {
  const m = mat4.fromValues(
    uAxis[0], uAxis[1], uAxis[2], 0,
    vAxis[0], vAxis[1], vAxis[2], 0,
    inward[0], inward[1], inward[2], 0,
    point[0], point[1], point[2], 1,
  );
  return transform(m, tool);
}
