/**
 * Split cylinder mold — geometry.
 *
 * One half is a single exact 2D outline (half shell + two ears, filleted where
 * they meet) extruded to full height, unioned with a half-annulus base flange
 * and a raised size label. The other half is the same part rotated 180° about
 * Z; both are laid out split-face to split-face for printing upright.
 *
 * The base plate's tongue ring seats in a groove under both flanges, so the
 * closed mold has a sealed floor and the halves self-centre.
 */

import modeling from '@jscad/modeling';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { DEFAULTS, type ResolvedSplitMoldParams, type SplitMoldParams } from './params.js';

const { polygon, cylinder } = modeling.primitives;
const { union, subtract } = modeling.booleans;
const { translate, rotateZ } = modeling.transforms;
const { colorize } = modeling.colors;
const { extrudeLinear } = modeling.extrusions;
const { expand } = modeling.expansions;
const { vectorText } = modeling.text;
const { path2 } = modeling.geometries;
const { measureBoundingBox } = modeling.measurements;

/** In JSCAD's built-in vector font, digits stand 1.5x the `height` option. */
const VECTOR_DIGIT_SCALE = 1.5;

export function resolveParams(params: SplitMoldParams = {}): ResolvedSplitMoldParams {
  const p = { ...DEFAULTS, ...stripUndefined(params) };
  if (p.diameter <= 0) throw new Error(`diameter must be > 0 (got ${p.diameter})`);
  if (p.wallThickness <= 0) throw new Error(`wallThickness must be > 0 (got ${p.wallThickness})`);
  if (p.flangeReach <= p.wallThickness) {
    throw new Error(`flangeReach (${p.flangeReach}) must exceed wallThickness (${p.wallThickness})`);
  }
  if (p.height <= p.flangeThickness) {
    throw new Error(`height (${p.height}) must exceed flangeThickness (${p.flangeThickness})`);
  }
  const grooveOuter = p.wallThickness + p.sealOffset + p.tongueWidth / 2 + p.sealClearance;
  if (grooveOuter >= p.flangeReach - 1) {
    throw new Error(`seal groove (to ${grooveOuter} mm past the cavity) must end 1 mm inside flangeReach (${p.flangeReach})`);
  }
  if (p.tongueHeight + p.sealClearance > p.flangeThickness - 0.8) {
    throw new Error(`seal groove depth must leave 0.8 mm of flange above it (flangeThickness ${p.flangeThickness})`);
  }
  return { ...p, fn: Math.max(16, Math.round(p.fn)) };
}

function stripUndefined<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

/** Label text for a cavity diameter in mm: centimetres with a decimal comma ("7,5"). */
export function sizeLabel(diameterMm: number): string {
  return String(Math.round(diameterMm) / 10).replace('.', ',');
}

type Pt = [number, number];

/** Points on an arc of radius r about (cx, cy) from angle a0 to a1 (radians), both ends included. */
function arc(cx: number, cy: number, r: number, a0: number, a1: number, fn: number): Pt[] {
  const n = Math.max(2, Math.ceil((Math.abs(a1 - a0) / (2 * Math.PI)) * fn));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = a0 + ((a1 - a0) * i) / n;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)] as Pt;
  });
}

/** Half annulus on Y >= 0 as one exact outline (no 2D booleans on the split edge). */
function halfAnnulus(inner: number, outer: number, fn: number): Geom2 {
  return polygon({ points: [...arc(0, 0, outer, 0, Math.PI, fn), ...arc(0, 0, inner, Math.PI, 0, fn)] });
}

/**
 * Cross-section of one half: half shell plus an ear on each side of the split,
 * with a tangent fillet where each ear's top meets the shell's outer surface.
 * Built as one exact outline, counter-clockwise from the right ear tip.
 */
function shellProfile(p: ResolvedSplitMoldParams): Geom2 {
  const rIn = p.diameter / 2;
  const rOut = rIn + p.wallThickness;
  const reach = rIn + p.flangeReach;
  const t = p.earThickness;
  const f = p.earFillet;
  // Fillet circle tangent to the ear top (y = t) and the shell's outer circle.
  const cx = Math.sqrt((rOut + f) ** 2 - (t + f) ** 2);
  const cy = t + f;
  const towardAxis = Math.atan2(-cy, -cx); // fillet centre -> origin
  const shellStart = Math.atan2(cy, cx); // shell angle at the fillet tangent point
  const right: Pt[] = [
    [reach, 0],
    [reach, t],
    ...(f > 0 ? arc(cx, cy, f, -Math.PI / 2, towardAxis, p.fn) : [[Math.sqrt(rOut ** 2 - t ** 2), t] as Pt]),
  ];
  const outer = arc(0, 0, rOut, shellStart, Math.PI - shellStart, p.fn).slice(1, -1);
  const left = [...right].reverse().map(([x, y]) => [-x, y] as Pt);
  const inner = arc(0, 0, rIn, Math.PI, 0, p.fn);
  return polygon({ points: [...right, ...outer, ...left, ...inner] });
}

/**
 * Raised size label, centred on the flange band opposite the split, glyph tops
 * pointing at the cavity (it reads upright from outside the mold).
 */
function label(p: ResolvedSplitMoldParams): Geom3 | null {
  if (p.labelRelief <= 0) return null;
  const stroke = p.labelSize / 7;
  const segments = vectorText({ height: p.labelSize / VECTOR_DIGIT_SCALE, input: sizeLabel(p.diameter) });
  const glyphs = segments.map((points) =>
    expand({ delta: stroke / 2, corners: 'round', segments: 16 }, path2.fromPoints({}, points as [number, number][])),
  );
  let text = union(...glyphs);
  const [[x0], [x1]] = measureBoundingBox(text) as [[number, number, number], [number, number, number]];
  // Centre on the digits (baseline 0 .. labelSize) so a comma's descender doesn't shift them.
  text = translate([-(x0 + x1) / 2, -p.labelSize / 2, 0], text);
  const bandMid = p.diameter / 2 + (p.wallThickness + p.flangeReach) / 2;
  const placed = translate([0, bandMid], rotateZ(Math.PI, text));
  return translate([0, 0, p.flangeThickness], extrudeLinear({ height: p.labelRelief }, placed));
}

/** Seal ring radii and depths — the one place the tongue and its groove are sized. */
function sealRing(p: ResolvedSplitMoldParams) {
  const centre = p.diameter / 2 + p.wallThickness + p.sealOffset;
  const groove = p.tongueWidth / 2 + p.sealClearance;
  return {
    tongueInner: centre - p.tongueWidth / 2,
    tongueOuter: centre + p.tongueWidth / 2,
    grooveInner: centre - groove,
    grooveOuter: centre + groove,
    grooveDepth: p.tongueHeight + p.sealClearance,
  };
}

/** Full annulus solid between radii r0..r1, spanning z0..z1. */
function ring(r0: number, r1: number, z0: number, z1: number, fn: number): Geom3 {
  const h = z1 - z0;
  const disc = (r: number) => cylinder({ radius: r, height: h, center: [0, 0, z0 + h / 2], segments: fn });
  return subtract(disc(r1), disc(r0));
}

/** One mold half (Y >= 0, split face on Y = 0, flange on Z = 0, seal groove underneath). */
export function splitMoldHalf(params: SplitMoldParams = {}): Geom3 {
  const p = resolveParams(params);
  const rIn = p.diameter / 2;
  const seal = sealRing(p);
  const shell = extrudeLinear({ height: p.height }, shellProfile(p));
  const flange = extrudeLinear(
    { height: p.flangeThickness },
    halfAnnulus(rIn, rIn + p.flangeReach, p.fn),
  );
  const text = label(p);
  const body = text ? union(shell, flange, text) : union(shell, flange);
  // Cutter starts 1 mm below the bed so the groove opens cleanly through the underside.
  return subtract(body, ring(seal.grooveInner, seal.grooveOuter, -1, seal.grooveDepth, p.fn));
}

/** Base plate: a floor under the cavity with the seal tongue standing on it. */
export function moldBase(params: SplitMoldParams = {}): Geom3 {
  const p = resolveParams(params);
  const seal = sealRing(p);
  const disc = cylinder({
    radius: p.diameter / 2 + p.flangeReach,
    height: p.baseThickness,
    center: [0, 0, p.baseThickness / 2],
    segments: p.fn,
  });
  // Tongue overlaps the disc by 1 mm so the union fuses instead of meeting face-to-face.
  return union(disc, ring(seal.tongueInner, seal.tongueOuter, p.baseThickness - 1, p.baseThickness + p.tongueHeight, p.fn));
}

/** Both shell halves laid out split-face to split-face, `printGap` apart, ready to print. */
export function splitMold(params: SplitMoldParams = {}): Geom3[] {
  const p = resolveParams(params);
  const half = splitMoldHalf(p);
  return [
    translate([0, p.printGap / 2, 0], half),
    translate([0, -p.printGap / 2, 0], rotateZ(Math.PI, half)),
  ];
}

/** Closed mold as poured: both halves seated on the base plate (a preview, not a print layout). */
export function splitMoldAssembly(params: SplitMoldParams = {}): Geom3[] {
  const p = resolveParams(params);
  const half = translate([0, 0, p.baseThickness], splitMoldHalf(p));
  return [
    colorize([0.55, 0.55, 0.6], moldBase(p)),
    colorize([0.2, 0.45, 0.7], half),
    colorize([0.3, 0.6, 0.85], rotateZ(Math.PI, half)),
  ];
}
