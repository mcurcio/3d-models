/**
 * Decorative 2D outlines for raised or engraved detail: gothic arches, stars, a crescent
 * and scrollwork. Each is one exact polygon (no 2D booleans), ready for `extrudeLinear`.
 * Y is up.
 *
 * @module ornament
 */

import modeling from '@jscad/modeling';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';

const { geom2 } = modeling.geometries;

export type Point2 = [number, number];

/** A pointed arch: straight sides up to the spring line, then two arcs meeting at the apex. */
export interface GothicArch {
  readonly centreX: number;
  readonly halfWidth: number;
  readonly baseY: number;
  /** Where the sides stop being straight. */
  readonly springY: number;
  readonly apexY: number;
}

/** Points along a circular arc, both ends included; angles in radians. */
export const arc = (cx: number, cy: number, r: number, from: number, to: number, steps: number): Point2[] =>
  Array.from({ length: steps + 1 }, (_, i): Point2 => {
    const a = from + ((to - from) * i) / steps;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });

/**
 * Counter-clockwise outline of the arch, moved inward by `inset` on every side. Each side's
 * arc is centred on the spring line, so an inset arch is exactly parallel to the original.
 */
export function gothicArchPoints(arch: GothicArch, inset = 0, steps = 40): Point2[] {
  const { centreX, halfWidth, baseY, springY, apexY } = arch;
  const rise = apexY - springY;
  if (rise < halfWidth) throw new Error(`gothic arch: rise ${rise} must be at least the half width ${halfWidth}`);
  if (inset >= halfWidth) throw new Error(`gothic arch: inset ${inset} must be less than the half width ${halfWidth}`);
  const radius = (halfWidth ** 2 + rise ** 2) / (2 * halfWidth);
  const offset = radius - halfWidth;
  const r = radius - inset;
  const right = arc(centreX - offset, springY, r, 0, Math.acos(offset / r), steps);
  const left = right.slice(0, -1).reverse().map(([x, y]): Point2 => [2 * centreX - x, y]);
  const w = halfWidth - inset;
  return [[centreX - w, baseY + inset], [centreX + w, baseY + inset], ...right, ...left];
}

/** Half the arch's width at height `y`, moved in by `inset`; 0 outside it. */
export function gothicArchHalfWidthAt(arch: GothicArch, y: number, inset = 0): number {
  const { halfWidth, baseY, springY, apexY } = arch;
  if (y < baseY + inset || y > apexY) return 0;
  if (y <= springY) return halfWidth - inset;
  const rise = apexY - springY;
  const radius = (halfWidth ** 2 + rise ** 2) / (2 * halfWidth);
  const reach = (radius - inset) ** 2 - (y - springY) ** 2;
  return reach <= 0 ? 0 : Math.max(0, Math.sqrt(reach) - (radius - halfWidth));
}

const loop = (points: Point2[]): [Point2, Point2][] => points.map((p, i) => [p, points[(i + 1) % points.length]!]);

/** A line of `width` following the arch, its outer edge `inset` inside the outline. */
export function gothicArchBand(arch: GothicArch, inset: number, width: number): Geom2 {
  const outer = gothicArchPoints(arch, inset);
  const inner = gothicArchPoints(arch, inset + width);
  return geom2.create([...loop(outer), ...loop([...inner].reverse())]);
}

/** Four-pointed star with concave sides. */
export function fourPointStar([x, y]: Point2, radius: number, waist = 0.24): Geom2 {
  return geom2.fromPoints(
    Array.from({ length: 8 }, (_, i): Point2 => {
      const a = (i * Math.PI) / 4;
      const r = i % 2 === 0 ? radius : radius * waist;
      return [x + r * Math.cos(a), y + r * Math.sin(a)];
    }),
  );
}

/** Crescent moon opening to the right; `bite` is the cut circle's radius and shift, as fractions. */
export function crescent([x, y]: Point2, radius: number, bite = { radius: 0.8, shift: 0.42 }): Geom2 {
  const r = radius * bite.radius;
  const d = radius * bite.shift;
  // Where the two circles cross.
  const cx = (d ** 2 + radius ** 2 - r ** 2) / (2 * d);
  const cy = Math.sqrt(radius ** 2 - cx ** 2);
  const outer = arc(x, y, radius, Math.atan2(cy, cx), 2 * Math.PI - Math.atan2(cy, cx), 48);
  const tip = Math.atan2(cy, cx - d);
  const inner = arc(x + d, y, r, 2 * Math.PI - tip, tip, 36).slice(1, -1);
  return geom2.fromPoints([...outer, ...inner]);
}

/** A round-ended line of `width` along `path`. The path must not cross itself. */
export function ribbon(path: Point2[], width: number, capSteps = 8): Geom2 {
  const h = width / 2;
  const headings = path.map((_, i) => {
    const a = path[Math.max(0, i - 1)]!;
    const b = path[Math.min(path.length - 1, i + 1)]!;
    return Math.atan2(b[1] - a[1], b[0] - a[0]);
  });
  const side = (sign: 1 | -1): Point2[] =>
    path.map(([x, y], i) => [x - sign * h * Math.sin(headings[i]!), y + sign * h * Math.cos(headings[i]!)]);
  const cap = ([x, y]: Point2, from: number): Point2[] => arc(x, y, h, from, from + Math.PI, capSteps).slice(1, -1);
  return geom2.fromPoints([
    ...side(-1),
    ...cap(path[path.length - 1]!, headings[path.length - 1]! - Math.PI / 2),
    ...side(1).reverse(),
    ...cap(path[0]!, headings[0]! + Math.PI / 2),
  ]);
}

/**
 * Centreline of a scroll: leaves `start` heading along `heading` (radians) and winds into a
 * spiral, its radius shrinking from `radius` to `endRadius` over `turn` radians
 * (positive = anticlockwise).
 */
export function scrollPath(
  start: Point2, heading: number, radius: number, endRadius: number, turn: number, steps = 60,
): Point2[] {
  const points: Point2[] = [start];
  const dTurn = turn / steps;
  for (let i = 0; i < steps; i++) {
    const [x, y] = points[i]!;
    const r = radius * (endRadius / radius) ** ((i + 0.5) / steps);
    const a = heading + dTurn * (i + 0.5);
    const step = r * Math.abs(dTurn);
    points.push([x + step * Math.cos(a), y + step * Math.sin(a)]);
  }
  return points;
}

/** The same path reflected across x = 0. */
export const mirrored = (path: Point2[]): Point2[] => path.map(([x, y]): Point2 => [-x, y]);
