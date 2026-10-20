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
import { DEFAULTS, type CableGap, type ResolvedSplitMoldParams, type SplitMoldParams } from './params.js';

const { polygon, cylinder, circle, cuboid } = modeling.primitives;
const { hull } = modeling.hulls;
const { union, subtract } = modeling.booleans;
const { translate, rotateX, rotateY, rotateZ, mirrorX } = modeling.transforms;
const { colorize } = modeling.colors;
const { extrudeLinear } = modeling.extrusions;
const { vectorText } = modeling.text;
const { measureBoundingBox } = modeling.measurements;

/** Rise per unit of run of the ear relief's roof: 1 = 45°, the steepest overhang printed unsupported. */
const EAR_RELIEF_SLOPE = 1;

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
  assertRiser(p);
  assertPins(p);
  for (const gap of p.cableGaps) assertCableGap(p, gap);
  return { ...p, fn: Math.max(16, Math.round(p.fn)) };
}

/** The riser must have height and fit inside the plate with room for its wall and hub. */
function assertRiser(p: ResolvedSplitMoldParams): void {
  if (p.baseHeight < p.baseThickness + 2) {
    throw new Error(`baseHeight (${p.baseHeight}) must exceed baseThickness (${p.baseThickness}) by at least 2 mm`);
  }
  const outer = p.diameter / 2 + p.flangeReach - p.riserInset;
  if (p.riserInset < 0 || outer - p.riserWall < 2 * p.spokeThickness) {
    throw new Error(`riserInset (${p.riserInset}) leaves no room for a ${p.riserWall} mm riser wall and hub`);
  }
  if (!Number.isInteger(p.riserSpokes) || p.riserSpokes < 3) {
    throw new Error(`riserSpokes must be a whole number >= 3 (got ${p.riserSpokes})`);
  }
}

/** Pins must be whole, and their holes must leave plate above them. */
function assertPins(p: ResolvedSplitMoldParams): void {
  if (!Number.isInteger(p.riserPins) || p.riserPins < 0) {
    throw new Error(`riserPins must be a whole number >= 0 (got ${p.riserPins})`);
  }
  if (p.riserPins === 0) return;
  if (!(p.pinDiameter > 0) || !(p.pinHeight > 0)) throw new Error('pinDiameter and pinHeight must be > 0');
  if (p.pinHeight + p.pinClearance > p.baseThickness - 1) {
    throw new Error(`pin holes must leave 1 mm of plate above them (baseThickness ${p.baseThickness})`);
  }
}

/** A gap must clear the flange (or it breaks the floor seal) and stay below the top. */
function assertCableGap(p: ResolvedSplitMoldParams, gap: CableGap): void {
  const where = `cable gap (${gap.side}, z ${gap.z}, Ø${gap.diameter})`;
  if (gap.side !== 'left' && gap.side !== 'right') throw new Error(`${where}: side must be 'left' or 'right'`);
  if (!(gap.diameter > 0)) throw new Error(`${where}: diameter must be > 0`);
  if (gap.z - gap.diameter / 2 < p.flangeThickness) {
    throw new Error(`${where}: bottom edge must clear the ${p.flangeThickness} mm flange`);
  }
  if (gap.z + gap.diameter / 2 > p.height) throw new Error(`${where}: top edge is above the ${p.height} mm mold`);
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
  const penRadius = p.labelSize / 14;
  const pen = (at: [number, number]) => circle({ radius: penRadius, center: at, segments: 16 });
  // One rounded bar per straight pen move. Thickening a whole stroke with expand()
  // instead gives self-crossing outlines (the "8" loops over itself), and merging
  // those into the flange drops triangles from its top face: an open hole in the STL.
  const bars = vectorText({ height: p.labelSize / VECTOR_DIGIT_SCALE, input: sizeLabel(p.diameter) })
    .flatMap((points) => {
      const pts = points as [number, number][];
      return pts.slice(1).map((to, i) => hull(pen(pts[i]!), pen(to)));
    });
  let text = union(...bars);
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

/** One uncut mold half (Y >= 0, split face on Y = 0, flange on Z = 0, seal groove underneath). */
function moldHalf(p: ResolvedSplitMoldParams): Geom3 {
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

/**
 * Cutter for one cable gap, in the closed-mold frame. Two parts:
 *  - a round bore on the seam (Y = 0) through the shell wall — where the halves close
 *    around the cable;
 *  - beside it, a relief through the ears from the wall to the ear tip, whose roof
 *    starts at the bore's top at the wall and slopes up and out at EAR_RELIEF_SLOPE.
 *    The halves print standing up, so a flat roof there would hang over air; the slope
 *    lets each layer of ear step out only a little past the one below.
 */
function cableGapCutter(p: ResolvedSplitMoldParams, gap: CableGap): Geom3 {
  const rIn = p.diameter / 2;
  const rOut = rIn + p.wallThickness;
  const reach = rIn + p.flangeReach;
  const sign = gap.side === 'right' ? 1 : -1;
  const r = gap.diameter / 2;
  const boreLength = rOut - rIn + 2;
  const bore = translate(
    [rIn - 1 + boreLength / 2, 0, gap.z],
    rotateY(Math.PI / 2, cylinder({ radius: r, height: boreLength, segments: 48 })),
  );
  // Relief profile in X/Z (X outward from the wall, Z up), cut through both ears and
  // their fillets. It runs 1 mm past the tip so the slope ends cleanly at the ear's edge.
  const tip = reach + 1;
  const profile = polygon({ points: [
    [rOut, gap.z - r],
    [tip, gap.z - r],
    [tip, gap.z + r + (tip - rOut) * EAR_RELIEF_SLOPE],
    [rOut, gap.z + r],
  ] });
  const halfWidth = p.earThickness + p.earFillet + 1;
  // extrudeLinear grows along +Z; rotateX(π/2) turns that into -Y and the profile's Y into Z.
  const relief = translate([0, halfWidth, 0], rotateX(Math.PI / 2, extrudeLinear({ height: 2 * halfWidth }, profile)));
  const cutter = union(bore, relief);
  return sign === 1 ? cutter : mirrorX(cutter);
}

/**
 * Both halves in the closed-mold frame — A on Y >= 0, B (A turned 180° about Z)
 * on Y <= 0 — with every cable gap cut from both, so a gap lands on its named
 * seam even though B is the rotated part.
 */
export function splitMoldHalves(params: SplitMoldParams = {}): [Geom3, Geom3] {
  const p = resolveParams(params);
  const a = moldHalf(p);
  const b = rotateZ(Math.PI, a);
  if (p.cableGaps.length === 0) return [a, b];
  const cutters = union(...p.cableGaps.map((gap) => cableGapCutter(p, gap)));
  return [subtract(a, cutters), subtract(b, cutters)];
}

/** Height of the casting floor (the plate's top) above the table: plate plus riser. */
export function baseTop(params: SplitMoldParams = {}): number {
  return resolveParams(params).baseHeight;
}

/** Riser ring radii and height — the one place the riser is sized. */
function riserRing(p: ResolvedSplitMoldParams) {
  const outer = p.diameter / 2 + p.flangeReach - p.riserInset;
  return { outer, inner: outer - p.riserWall, height: p.baseHeight - p.baseThickness };
}

/**
 * Where the locating pins stand (riser frame, XY) and how big each pin, its pad and its
 * hole are — the one place pins are laid out, so riser pins and plate holes always line up.
 * Pins sit between spokes on pads that grow inward from the ring, keeping the clip
 * pocket outside the ring clear.
 */
function riserPinLayout(p: ResolvedSplitMoldParams) {
  const r = riserRing(p);
  const padRadius = p.pinDiameter;
  const centre = r.outer - padRadius;
  const spots = Array.from({ length: p.riserPins }, (_, i) => {
    const a = Math.PI / p.riserSpokes + (2 * Math.PI * i) / p.riserPins;
    return [centre * Math.cos(a), centre * Math.sin(a)] as [number, number];
  });
  return {
    spots,
    padRadius,
    pinRadius: p.pinDiameter / 2,
    holeRadius: p.pinDiameter / 2 + p.pinClearance,
    holeDepth: p.pinHeight + p.pinClearance,
  };
}

/**
 * Base plate (printed flat): a floor under the cavity with the seal tongue on top, flat
 * underneath apart from blind holes for the riser's locating pins.
 */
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
  const plate = union(disc, ring(seal.tongueInner, seal.tongueOuter, p.baseThickness - 1, p.baseThickness + p.tongueHeight, p.fn));
  if (p.riserPins === 0) return plate;
  const pins = riserPinLayout(p);
  // Holes start 1 mm below the underside so they open cleanly through it.
  const holes = pins.spots.map(([x, y]) => cylinder({
    radius: pins.holeRadius,
    height: pins.holeDepth + 1,
    center: [x, y, (pins.holeDepth - 1) / 2],
    segments: 32,
  }));
  return subtract(plate, ...holes);
}

/**
 * Riser (printed upright, no supports): an open ring wall with spokes to a hub, all
 * ending in one flat top the plate's flat underside rests on — carried all the way round
 * by the ring. Pins on that top drop into the plate's holes so it can't slide or turn.
 * The space outside the ring, under the plate's rim, is for clip legs.
 */
export function moldRiser(params: SplitMoldParams = {}): Geom3 {
  const p = resolveParams(params);
  const r = riserRing(p);
  const wall = ring(r.inner, r.outer, 0, r.height, p.fn);
  const hub = cylinder({ radius: 2 * p.spokeThickness, height: r.height, center: [0, 0, r.height / 2], segments: 32 });
  // Each spoke runs from the hub 1 mm into the ring wall so the union fuses.
  const spokeLength = r.inner + 1;
  const spokes = Array.from({ length: p.riserSpokes }, (_, i) =>
    rotateZ((2 * Math.PI * i) / p.riserSpokes, cuboid({
      size: [spokeLength, p.spokeThickness, r.height],
      center: [spokeLength / 2, 0, r.height / 2],
    })));
  if (p.riserPins === 0) return union(wall, hub, ...spokes);
  const pins = riserPinLayout(p);
  const pads = pins.spots.map(([x, y]) => cylinder({ radius: pins.padRadius, height: r.height, center: [x, y, r.height / 2], segments: 32 }));
  // Pins run 1 mm down into their pads so the union fuses instead of meeting face-to-face.
  const pinSolids = pins.spots.map(([x, y]) => cylinder({
    radius: pins.pinRadius,
    height: p.pinHeight + 1,
    center: [x, y, r.height + (p.pinHeight - 1) / 2],
    segments: 32,
  }));
  return union(wall, hub, ...spokes, ...pads, ...pinSolids);
}

/** Both shell halves laid out split-face to split-face, `printGap` apart, ready to print. */
export function splitMold(params: SplitMoldParams = {}): Geom3[] {
  const p = resolveParams(params);
  const [a, b] = splitMoldHalves(p);
  return [translate([0, p.printGap / 2, 0], a), translate([0, -p.printGap / 2, 0], b)];
}

/** Closed mold as poured: riser, plate on it, halves on the plate (a preview, not a print layout). */
export function splitMoldAssembly(params: SplitMoldParams = {}): Geom3[] {
  const p = resolveParams(params);
  const [a, b] = splitMoldHalves(p).map((half) => translate([0, 0, baseTop(p)], half));
  return [
    colorize([0.4, 0.4, 0.45], moldRiser(p)),
    colorize([0.55, 0.55, 0.6], translate([0, 0, riserRing(p).height], moldBase(p))),
    colorize([0.2, 0.45, 0.7], a!),
    colorize([0.3, 0.6, 0.85], b!),
  ];
}
