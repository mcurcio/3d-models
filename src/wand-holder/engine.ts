/** Geometry of the gothic wand holder. Frame and params: `./params.ts`. */

import modeling from '@jscad/modeling';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import {
  crescent, fourPointStar, gothicArchBand, gothicArchHalfWidthAt, gothicArchPoints, mirrored, ribbon, scrollPath,
  type Point2,
} from '../ornament/index.js';
import { outlinedText } from '../text/index.js';
import { CONSTRUCTION, resolveWandHolder, type ResolvedWandHolder, type WandHolderParams } from './params.js';

const { cuboid, cylinder, polygon } = modeling.primitives;
const { intersect, subtract, union } = modeling.booleans;
const { extrudeLinear } = modeling.extrusions;
const { rotate, translate } = modeling.transforms;

/** How far relief sinks into the panel so the two fuse. */
const SINK = 0.4;
/** Overshoot of every cutter past the face it cuts. */
const OVER = 1;
/** Round cutters and seats. */
const SEGMENTS = 48;

const prism = (points: Point2[], z0: number, z1: number): Geom3 =>
  translate([0, 0, z0], extrudeLinear({ height: z1 - z0 }, polygon({ points })));

const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Geom3 =>
  cuboid({ center: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], size: [x1 - x0, y1 - y0, z1 - z0] });

// ---------------------------------------------------------------- gold relief

/** Three arched windows, a moon and stars, filling the point of the arch. */
function traceryShapes(h: ResolvedWandHolder): Geom2[] {
  const sill = h.titleBaselineY + 33;
  const centre = { centreX: 0, halfWidth: 24, baseY: sill, springY: sill + 27, apexY: sill + 72 };
  const side = (x: number) => ({ centreX: x, halfWidth: 21, baseY: sill, springY: sill + 16, apexY: sill + 50 });
  const moon: Point2 = [-1, sill + 32];
  return [
    ...[centre, side(-51), side(51)].map((arch) => gothicArchBand(arch, 0, 1.6)),
    crescent(moon, 12),
    fourPointStar([moon[0] + 8, moon[1]], 5),
    fourPointStar([-51, sill + 20], 8.5),
    fourPointStar([51, sill + 20], 8.5),
    fourPointStar([0, h.arch.apexY - 32], 7),
  ];
}

/** Mirrored scrollwork between the title and the seam. */
function scrollShapes(h: ResolvedWandHolder): Geom2[] {
  const y = h.titleBaselineY - 11;
  const stem = scrollPath([8, y], -0.3, 75, 55, 0.6);
  const curl = [...stem.slice(0, -1), ...scrollPath(stem[stem.length - 1]!, 0.3, 6.2, 1.9, 5.6)];
  const leaf = scrollPath(stem[Math.floor(stem.length * 0.3)]!, 0.45, 6, 1.7, 4.6);
  return [
    ...[curl, leaf].flatMap((path) => [ribbon(path, 1.5), ribbon(mirrored(path), 1.5)]),
    fourPointStar([0, y], 4.5),
  ];
}

/** Everything printed in the second colour, as solids standing on the panel's front face. */
export function wandHolderRelief(params: WandHolderParams = {}): Geom3[] {
  const h = resolveWandHolder(params);
  const { border, seam } = CONSTRUCTION;
  const trim = [h.seamY - seam.trimOffset, h.seamY + seam.trimOffset].map((y) => {
    // Ends inside the border line, so the two fuse.
    const reach = gothicArchHalfWidthAt(h.arch, y, border.inset + border.width / 2);
    return polygon({ points: [
      [-reach, y - seam.trimWidth / 2], [reach, y - seam.trimWidth / 2],
      [reach, y + seam.trimWidth / 2], [-reach, y + seam.trimWidth / 2],
    ] });
  });
  const title = outlinedText({ text: h.title, font: 'imFellEnglishSC', width: h.titleWidth })
    .map((glyph) => modeling.transforms.translate([0, h.titleBaselineY], glyph));
  return [gothicArchBand(h.arch, border.inset, border.width), ...trim, ...title, ...scrollShapes(h), ...traceryShapes(h)]
    .map((shape) => translate([0, 0, h.panelThickness - SINK], extrudeLinear({ height: h.reliefHeight + SINK }, shape)));
}

// ---------------------------------------------------------------- cradles

/** Cradle heights relative to the wand centre: bottom and top of the part that passes the panel. */
function cradleSpan(h: ResolvedWandHolder): { bottom: number; top: number } {
  return { bottom: -(h.seatDiameter / 2 + CONSTRUCTION.cradle.wall), top: CONSTRUCTION.cradle.lipAbove };
}

/**
 * Side view of a cradle as [z, y], y = 0 at the wand centre: a flange behind the panel, a
 * neck through it, and an arm sweeping out to a round seat.
 */
function cradleProfile(h: ResolvedWandHolder): Point2[] {
  const { wall, flangeThickness, flangeOverlap } = CONSTRUCTION.cradle;
  const { bottom, top } = cradleSpan(h);
  const back = CONSTRUCTION.flangeSink;
  const flange = back + flangeThickness;
  const front = h.panelThickness;
  const seatZ = front + h.standoff;
  const inner = h.seatDiameter / 2;
  const outer = inner + wall;
  const arc = (r: number, from: number, to: number, steps: number): Point2[] =>
    Array.from({ length: steps + 1 }, (_, i): Point2 => {
      const a = from + ((to - from) * i) / steps;
      return [seatZ + r * Math.cos(a), r * Math.sin(a)];
    });
  const armStart = (-150 * Math.PI) / 180;
  const arm = arc(outer, armStart, 0, 28);
  const joint = arm[0]!;
  const elbow: Point2 = [front + 0.35 * (joint[0] - front), joint[1] + 1];
  const sweep = Array.from({ length: 12 }, (_, i): Point2 => {
    const t = i / 12;
    const mix = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c;
    return [mix(front, elbow[0], joint[0]), mix(bottom, elbow[1], joint[1])];
  });
  // Lip tip: a half round between the outer and inner walls, standing on their straight ends.
  const lipCentre: Point2 = [seatZ + inner + wall / 2, top - wall / 2];
  const lip = Array.from({ length: 11 }, (_, i): Point2 => {
    const a = (Math.PI * i) / 10;
    return [lipCentre[0] + (wall / 2) * Math.cos(a), lipCentre[1] + (wall / 2) * Math.sin(a)];
  }).filter(([, y]) => y > 0);
  return [
    [back, bottom - flangeOverlap], [flange, bottom - flangeOverlap], [flange, bottom],
    ...sweep, ...arm, ...lip,
    ...arc(inner, 0, -Math.PI, 28),
    [seatZ - inner, top], [flange, top],
    [flange, top + flangeOverlap], [back, top + flangeOverlap],
  ];
}

/** One cradle lying on its side, as printed: layers run along the arm, so it cannot snap at a layer line. */
export function wandCradle(params: WandHolderParams = {}): Geom3 {
  return prism(cradleProfile(resolveWandHolder(params)), 0, CONSTRUCTION.cradle.width);
}

/** One cradle in its installed pose, centred on x with its wand centre at height y. */
function placedCradle(cradle: Geom3, x: number, y: number): Geom3 {
  // Print pose [z, y, x] -> installed [x, y, z].
  return translate([x + CONSTRUCTION.cradle.width / 2, y, 0], rotate([0, -Math.PI / 2, 0], cradle));
}

const cradlePositions = (h: ResolvedWandHolder): Point2[] =>
  h.rowYs.flatMap((y): Point2[] => [[-h.cradleSpacing / 2, y], [h.cradleSpacing / 2, y]]);

function cradleCutters(h: ResolvedWandHolder): Geom3[] {
  const { cradle, fit, flangeSink } = CONSTRUCTION;
  const { bottom, top } = cradleSpan(h);
  const half = cradle.width / 2 + fit;
  return cradlePositions(h).map(([x, y]) => union(
    box(x - half, x + half, y + bottom - fit, y + top + fit, -OVER, h.panelThickness + OVER),
    box(x - half, x + half, y + bottom - cradle.flangeOverlap - fit, y + top + cradle.flangeOverlap + fit,
      -OVER, flangeSink + cradle.flangeThickness),
  ));
}

// ---------------------------------------------------------------- seam keys and wall fixing

function keyPoints(grow: number): Point2[] {
  const { halfLength, endWidth, waist } = CONSTRUCTION.key;
  const e = endWidth / 2 + grow;
  const w = waist / 2 + grow;
  const l = halfLength + grow;
  return [[-e, -l], [e, -l], [w, 0], [e, l], [-e, l], [-w, 0]];
}

/** Bow-tie key that joins the two panel halves from behind. */
export function seamKey(): Geom3 {
  return prism(keyPoints(0), 0, CONSTRUCTION.key.depth - CONSTRUCTION.flangeSink);
}

function backCutters(h: ResolvedWandHolder): Geom3[] {
  const { key, keyhole, fit } = CONSTRUCTION;
  const keys = key.xs.map((x) => translate([x, h.seamY, 0], prism(keyPoints(fit), -OVER, key.depth)));
  const y0 = h.seamY + keyhole.aboveSeam;
  const y1 = y0 + keyhole.travel;
  const bore = (x: number, y: number, d: number, z0: number, z1: number): Geom3 =>
    cylinder({ center: [x, y, (z0 + z1) / 2], radius: d / 2, height: z1 - z0, segments: SEGMENTS });
  const cavityTop = keyhole.skin + keyhole.headDepth;
  const slot = (x: number, d: number, z0: number, z1: number): Geom3 =>
    union(bore(x, y0, d, z0, z1), bore(x, y1, d, z0, z1), box(x - d / 2, x + d / 2, y0, y1, z0, z1));
  const keyholes = keyhole.xs.map((x) => union(
    bore(x, y0, keyhole.headD, -OVER, cavityTop),
    slot(x, keyhole.shankD, -OVER, cavityTop - 0.5),
    slot(x, keyhole.headD, keyhole.skin, cavityTop),
  ));
  return [...keys, ...keyholes];
}

// ---------------------------------------------------------------- parts

export type PanelHalf = 'top' | 'bottom';

/** One half of the panel with its gold relief. Everything above z = `panelThickness` is gold. */
export function wandHolderPanel(half: PanelHalf, params: WandHolderParams = {}): Geom3 {
  const h = resolveWandHolder(params);
  const reach = h.panelWidth;
  const keep = half === 'top'
    ? box(-reach, reach, h.seamY, h.arch.apexY + OVER, -2 * OVER, h.panelThickness + h.reliefHeight + OVER)
    : box(-reach, reach, -OVER, h.seamY, -2 * OVER, h.panelThickness + h.reliefHeight + OVER);
  const slab = prism(gothicArchPoints(h.arch), 0, h.panelThickness);
  const plain = subtract(intersect(slab, keep), ...cradleCutters(h), ...backCutters(h));
  const relief = wandHolderRelief(params).map((part) => intersect(part, keep))
    .filter((part) => modeling.geometries.geom3.toPolygons(part).length > 0);
  return union(plain, ...relief);
}

/** Every loose part, laid out flat for one print: two cradles per wand and the seam keys. */
export function wandHolderHardware(params: WandHolderParams = {}): Geom3[] {
  const h = resolveWandHolder(params);
  const cradle = wandCradle(params);
  const pitchX = h.panelThickness + h.standoff + h.seatDiameter / 2 + CONSTRUCTION.cradle.wall + 6;
  const pitchY = 32;
  const cradles = cradlePositions(h).map((_, i) =>
    translate([(i % 4) * pitchX, -Math.floor(i / 4) * pitchY, 0], cradle));
  const keyY = 30;
  const keys = CONSTRUCTION.key.xs.map((_, i) => translate([12 + i * 24, keyY, 0], seamKey()));
  return [...cradles, ...keys];
}

/** The parts in their installed pose, by name; for previews and fit checks, not for printing. */
export function wandHolderAssembly(params: WandHolderParams = {}): Record<'top' | 'bottom' | 'cradles' | 'keys', Geom3[]> {
  const h = resolveWandHolder(params);
  const cradle = wandCradle(params);
  return {
    top: [wandHolderPanel('top', params)],
    bottom: [wandHolderPanel('bottom', params)],
    cradles: cradlePositions(h).map(([x, y]) => placedCradle(cradle, x, y)),
    keys: CONSTRUCTION.key.xs.map((x) => translate([x, h.seamY, CONSTRUCTION.flangeSink], seamKey())),
  };
}
