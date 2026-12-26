/** Geometry of the gothic wand holder. Frame and params: `./params.ts`. */

import modeling from '@jscad/modeling';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import {
  arc, crescent, fourPointStar, gothicArchBand, gothicArchHalfWidthAt, gothicArchPoints, mirrored, ribbon, scrollPath,
  type Point2,
} from '../ornament/index.js';
import {
  CONSTRUCTION, cradleHeights, resolveWandHolder, type CradleSeat, type ResolvedWandHolder, type WandHolderParams,
} from './params.js';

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
  const sill = h.titleBaselineY + CONSTRUCTION.tracery.aboveTitle;
  const moon: Point2 = [-1, sill + 32];
  return [
    ...h.windows.map((arch) => gothicArchBand(arch, 0, 1.6)),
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
  const title = h.titleGlyphs
    .map((glyph) => modeling.transforms.translate([0, h.titleBaselineY], glyph));
  return [gothicArchBand(h.arch, border.inset, border.width), ...trim, ...title, ...scrollShapes(h), ...traceryShapes(h)]
    .map((shape) => translate([0, 0, h.panelThickness - SINK], extrudeLinear({ height: h.reliefHeight + SINK }, shape)));
}

// ---------------------------------------------------------------- cradles

/**
 * Side view of a cradle as [z, y], y = 0 on the row's centre line: a flange behind the panel, a
 * neck through it, and an arm sweeping out to a round seat.
 */
function cradleProfile(h: ResolvedWandHolder, seat: CradleSeat): Point2[] {
  const { wall, flangeThickness, flangeOverlap } = CONSTRUCTION.cradle;
  const { seatCentre, bottom, top } = cradleHeights(seat);
  const back = CONSTRUCTION.flangeSink;
  const flange = back + flangeThickness;
  const front = h.panelThickness;
  const seatZ = front + h.standoff;
  const inner = seat.diameter / 2;
  const outer = inner + wall;
  const armStart = (-150 * Math.PI) / 180;
  const arm = arc(seatZ, seatCentre, outer, armStart, 0, 28);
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
  }).filter(([, y]) => y > seatCentre);
  return [
    [back, bottom - flangeOverlap], [flange, bottom - flangeOverlap], [flange, bottom],
    ...sweep, ...arm, ...lip,
    ...arc(seatZ, seatCentre, inner, 0, -Math.PI, 28),
    [seatZ - inner, top], [flange, top],
    [flange, top + flangeOverlap], [back, top + flangeOverlap],
  ];
}

/** Which of a row's two cradles: the narrow one under the shaft or the wide one under the handle. */
export type CradleKind = 'shaftSeat' | 'handleSeat';

/** One cradle lying on its side, as printed: layers run along the arm, so it cannot snap at a layer line. */
export function wandCradle(kind: CradleKind, params: WandHolderParams = {}): Geom3 {
  const h = resolveWandHolder(params);
  return prism(cradleProfile(h, h[kind]), 0, CONSTRUCTION.cradle.width);
}

/** One cradle in its installed pose, centred on x with its wand centre at height y. */
function placedCradle(cradle: Geom3, x: number, y: number): Geom3 {
  // Print pose [z, y, x] -> installed [x, y, z].
  return translate([x + CONSTRUCTION.cradle.width / 2, y, 0], rotate([0, -Math.PI / 2, 0], cradle));
}

interface CradleSite { readonly kind: CradleKind; readonly x: number; readonly y: number }

const cradleSites = (h: ResolvedWandHolder): CradleSite[] =>
  h.rowYs.flatMap((y): CradleSite[] => [
    { kind: 'shaftSeat', x: -h.cradleSpacing / 2, y },
    { kind: 'handleSeat', x: h.cradleSpacing / 2, y },
  ]);

function cradleCutters(h: ResolvedWandHolder): Geom3[] {
  const { cradle, fit, flangeSink } = CONSTRUCTION;
  const half = cradle.width / 2 + fit;
  return cradleSites(h).map(({ kind, x, y }) => {
    const { bottom, top } = cradleHeights(h[kind]);
    return union(
      box(x - half, x + half, y + bottom - fit, y + top + fit, -OVER, h.panelThickness + OVER),
      box(x - half, x + half, y + bottom - cradle.flangeOverlap - fit, y + top + cradle.flangeOverlap + fit,
        -OVER, flangeSink + cradle.flangeThickness),
    );
  });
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

/** Every loose part, laid out flat for one print: the wide cradles, the narrow ones, then the seam keys. */
export function wandHolderHardware(params: WandHolderParams = {}): Geom3[] {
  const h = resolveWandHolder(params);
  const { wall, flangeOverlap } = CONSTRUCTION.cradle;
  const gap = 6;
  let y = 0;
  const cradles = (['handleSeat', 'shaftSeat'] as const).flatMap((kind) => {
    const { bottom, top } = cradleHeights(h[kind]);
    const pitch = h.panelThickness + h.standoff + h[kind].diameter / 2 + wall + gap;
    const perRow = Math.max(1, Math.floor((CONSTRUCTION.plateWidth + gap) / pitch));
    const rowHeight = top - bottom + 2 * flangeOverlap + gap;
    const firstY = y - top - flangeOverlap;
    y -= Math.ceil(h.wandCount / perRow) * rowHeight;
    const part = wandCradle(kind, params);
    return h.rowYs.map((_, i) => translate([(i % perRow) * pitch, firstY - Math.floor(i / perRow) * rowHeight, 0], part));
  });
  const { xs, halfLength, endWidth } = CONSTRUCTION.key;
  const keys = xs.map((_, i) => translate([endWidth / 2 + i * (endWidth + gap), y - halfLength, 0], seamKey()));
  return [...cradles, ...keys];
}

/** The parts in their installed pose, by name; for previews and fit checks, not for printing. */
export function wandHolderAssembly(params: WandHolderParams = {}): Record<'top' | 'bottom' | 'cradles' | 'keys', Geom3[]> {
  const h = resolveWandHolder(params);
  const cradles = { shaftSeat: wandCradle('shaftSeat', params), handleSeat: wandCradle('handleSeat', params) };
  return {
    top: [wandHolderPanel('top', params)],
    bottom: [wandHolderPanel('bottom', params)],
    cradles: cradleSites(h).map(({ kind, x, y }) => placedCradle(cradles[kind], x, y)),
    keys: CONSTRUCTION.key.xs.map((x) => translate([x, h.seamY, CONSTRUCTION.flangeSink], seamKey())),
  };
}
