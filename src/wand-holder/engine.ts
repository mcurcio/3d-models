/** Geometry of the gothic wand holder. Frame and params: `./params.ts`. */

import modeling from '@jscad/modeling';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import {
  arc, crescent, fourPointStar, gothicArchBand, gothicArchHalfWidthAt, gothicArchPoints, mirrored, ribbon, scrollPath,
  type Point2,
} from '../ornament/index.js';
import {
  CONSTRUCTION, cradleSpan, resolveWandHolder, type CradleKind, type CradleSite, type ResolvedWandHolder, type WandHolderParams,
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
 * Side view of a cradle as [z, y], y = 0 at the seat centre: a flange behind the panel, a
 * neck through it, and an arm sweeping out to a round seat, with a latch along its top.
 */
function cradleProfile(h: ResolvedWandHolder, kind: CradleKind): Point2[] {
  const { latch, fit } = CONSTRUCTION;
  const { wall, flangeThickness, flangeOverlap } = CONSTRUCTION.cradle;
  const { bottom, top } = cradleSpan(h.seatDiameters[kind]);
  const back = CONSTRUCTION.flangeSink;
  const flange = back + flangeThickness;
  const front = h.panelThickness;
  const seatZ = front + h.standoff;
  const inner = h.seatDiameters[kind] / 2;
  const outer = inner + wall;
  const armStart = (-150 * Math.PI) / 180;
  const arm = arc(seatZ, 0, outer, armStart, 0, 28);
  const joint = arm[0]!;
  const elbow: Point2 = [front + 0.35 * (joint[0] - front), joint[1] + 1];
  const sweep = Array.from({ length: 12 }, (_, i): Point2 => {
    const t = i / 12;
    const mix = (a: number, b: number, c: number) => (1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c;
    return [mix(front, elbow[0], joint[0]), mix(bottom, elbow[1], joint[1])];
  });
  // Latch: anchored near the seat, free end facing back against the panel's front face.
  const tipZ = front + latch.endGap;
  const rootZ = tipZ + latch.length;
  const tipY = top + fit + latch.catch;
  const slitY = top - latch.slit;
  const latchOutline: Point2[] = [
    [rootZ, top], [tipZ, tipY], [tipZ, tipY - latch.thickness], [rootZ, top - latch.thickness],
    [rootZ, slitY], [front - 0.5, slitY], [front - 0.5, top],
  ];
  // Lip tip: a half round between the outer and inner walls, standing on their straight ends.
  const lipCentre: Point2 = [seatZ + inner + wall / 2, top - wall / 2];
  const lip = Array.from({ length: 11 }, (_, i): Point2 => {
    const a = (Math.PI * i) / 10;
    return [lipCentre[0] + (wall / 2) * Math.cos(a), lipCentre[1] + (wall / 2) * Math.sin(a)];
  }).filter(([, y]) => y > 0);
  return [
    [back, bottom - flangeOverlap], [flange, bottom - flangeOverlap], [flange, bottom],
    ...sweep, ...arm, ...lip,
    ...arc(seatZ, 0, inner, 0, -Math.PI, 28),
    [seatZ - inner, top], ...latchOutline, [flange, top],
    [flange, top + flangeOverlap], [back, top + flangeOverlap],
  ];
}

/** One cradle lying on its side, as printed: layers run along the arm, so it cannot snap at a layer line. */
export function wandCradle(kind: CradleKind, params: WandHolderParams = {}): Geom3 {
  return prism(cradleProfile(resolveWandHolder(params), kind), 0, CONSTRUCTION.cradle.width);
}

/** A cradle in its installed pose. */
function placedCradle(cradle: Geom3, { x, y }: CradleSite): Geom3 {
  // Print pose [z, y, x] -> installed [x, y, z].
  return translate([x + CONSTRUCTION.cradle.width / 2, y, 0], rotate([0, -Math.PI / 2, 0], cradle));
}

function cradleCutters(h: ResolvedWandHolder): Geom3[] {
  const { cradle, fit, flangeSink } = CONSTRUCTION;
  const half = cradle.width / 2 + fit;
  return h.cradleSites.map(({ kind, x, y }) => {
    const { bottom, top } = cradleSpan(h.seatDiameters[kind]);
    return union(
      box(x - half, x + half, y + bottom - fit, y + top + fit, -OVER, h.panelThickness + OVER),
      box(x - half, x + half, y + bottom - cradle.flangeOverlap - fit, y + top + cradle.flangeOverlap + fit,
        -OVER, flangeSink + cradle.flangeThickness),
    );
  });
}

// ---------------------------------------------------------------- seam joint and wall fixing

/** A key's solid outline and side ridges; `grow` widens it into the pocket that receives it. */
function keyBlank(grow: number, z0: number, z1: number): Geom3 {
  const { halfLength, headWidth, headLength, waist, depth, detent } = CONSTRUCTION.key;
  const head = headWidth / 2 + grow;
  const w = waist / 2 + grow;
  const l = halfLength + grow;
  const shoulder = halfLength - headLength - grow;
  const outline: Point2[] = [
    [-head, -l], [head, -l], [head, -shoulder], [w, -shoulder], [w, shoulder], [head, shoulder],
    [head, l], [-head, l], [-head, shoulder], [-w, shoulder], [-w, -shoulder], [-head, -shoulder],
  ];
  // Ridge at mid-depth with 45 degree flanks, so it snaps in and prints without supports.
  const ridgeZ = (CONSTRUCTION.flangeSink + depth) / 2;
  const tip = headWidth / 2 + detent + grow / 2;
  const rise = tip - head;
  const ridgeHalf = headLength / 2 - 1.5 + grow;
  const ridgeY = halfLength - headLength / 2;
  const ridge = (side: 1 | -1, y: number): Geom3 => {
    const section: Point2[] = [[head - 0.5, -(rise + 0.5)], [tip, 0], [head - 0.5, rise + 0.5]];
    const lying = translate([0, 0, -ridgeHalf], extrudeLinear({ height: 2 * ridgeHalf }, polygon({ points: section })));
    const standing = rotate([Math.PI / 2, 0, 0], lying);
    return translate([0, y, ridgeZ], side === 1 ? standing : rotate([0, 0, Math.PI], standing));
  };
  return union(
    prism(outline, z0, z1),
    ridge(1, ridgeY), ridge(1, -ridgeY), ridge(-1, ridgeY), ridge(-1, -ridgeY),
  );
}

/** Snap-in key that joins the two panel halves from behind, lying flat as printed. */
export function seamKey(): Geom3 {
  const { halfLength, slot, bridge, depth } = CONSTRUCTION.key;
  const { flangeSink } = CONSTRUCTION;
  const slots = [1, -1].map((side) => {
    const [y0, y1] = [side * (bridge / 2), side * (halfLength + OVER)].sort((a, b) => a - b) as [number, number];
    return box(-slot / 2, slot / 2, y0, y1, -OVER, depth + OVER);
  });
  return translate([0, 0, -flangeSink], subtract(keyBlank(0, flangeSink, depth), ...slots));
}

/** The seam's tongue, in runs between the keys; `grow` widens it into the groove. */
function seamTongue(h: ResolvedWandHolder, grow: number): Geom3[] {
  const { key, tongue } = CONSTRUCTION;
  const edge = h.panelWidth / 2 - tongue.edgeMargin;
  const keepOut = key.headWidth / 2 + tongue.keyMargin;
  const xs = [-edge, ...key.xs.flatMap((x) => [x - keepOut, x + keepOut]), edge];
  const mid = h.panelThickness / 2;
  const base = tongue.baseWidth / 2 + grow;
  const tip = tongue.tipWidth / 2 + grow;
  // Section as [z, y]; it starts inside the bottom half so the two fuse.
  const section: Point2[] = [
    [mid - base, h.seamY - 1], [mid + base, h.seamY - 1], [mid + base, h.seamY],
    [mid + tip, h.seamY + tongue.height + grow], [mid - tip, h.seamY + tongue.height + grow], [mid - base, h.seamY],
  ];
  return Array.from({ length: xs.length / 2 }, (_, i) => {
    const [x0, x1] = [xs[2 * i]! - grow, xs[2 * i + 1]! + grow];
    // [z, y, x] -> [x, y, z]
    return translate([x1, 0, 0], rotate([0, -Math.PI / 2, 0], prism(section, 0, x1 - x0)));
  });
}

function backCutters(h: ResolvedWandHolder): Geom3[] {
  const { key, keyhole, fit } = CONSTRUCTION;
  const keys = key.xs.map((x) => translate([x, h.seamY, 0], keyBlank(fit, -OVER, key.depth)));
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

/** The half's side of the seam. */
function halfSpace(h: ResolvedWandHolder, half: PanelHalf): Geom3 {
  const reach = h.panelWidth;
  const [y0, y1] = half === 'top' ? [h.seamY, h.arch.apexY + OVER] : [-OVER, h.seamY];
  return box(-reach, reach, y0, y1, -2 * OVER, h.panelThickness + h.reliefHeight + OVER);
}

/** One half of the panel with its joints and fixings, without the gold relief. */
function panelBody(h: ResolvedWandHolder, half: PanelHalf): Geom3 {
  const blank = intersect(prism(gothicArchPoints(h.arch), 0, h.panelThickness), halfSpace(h, half));
  const cutters = [...cradleCutters(h), ...backCutters(h)];
  return half === 'top'
    ? subtract(blank, ...seamTongue(h, CONSTRUCTION.fit), ...cutters)
    : subtract(union(blank, ...seamTongue(h, 0)), ...cutters);
}

/** One half of the panel with its gold relief. Everything above z = `panelThickness` is gold. */
export function wandHolderPanel(half: PanelHalf, params: WandHolderParams = {}): Geom3 {
  const h = resolveWandHolder(params);
  const relief = wandHolderRelief(params).map((part) => intersect(part, halfSpace(h, half)))
    .filter((part) => modeling.geometries.geom3.toPolygons(part).length > 0);
  return union(panelBody(h, half), ...relief);
}

/** Space between parts on a print plate. */
const PLATE_GAP = 6;

/** Every loose part, laid out flat for one print: two cradles per wand, then the seam keys. */
export function wandHolderHardware(params: WandHolderParams = {}): Geom3[] {
  const h = resolveWandHolder(params);
  const { wall, flangeOverlap } = CONSTRUCTION.cradle;
  const parts: Geom3[] = [];
  let y = 0;
  for (const kind of ['handle', 'shaft'] as const) {
    const { bottom, top } = cradleSpan(h.seatDiameters[kind]);
    const pitchX = h.panelThickness + h.standoff + h.seatDiameters[kind] / 2 + wall + PLATE_GAP;
    const perRow = Math.max(1, Math.floor((CONSTRUCTION.plateWidth + PLATE_GAP) / pitchX));
    const cradle = wandCradle(kind, params);
    for (let i = 0; i < h.wandCount; i += 1) {
      if (i % perRow === 0) y -= top + flangeOverlap;
      parts.push(translate([(i % perRow) * pitchX, y, 0], cradle));
      if (i % perRow === perRow - 1 || i === h.wandCount - 1) y += bottom - flangeOverlap - PLATE_GAP;
    }
  }
  const { xs, halfLength, headWidth } = CONSTRUCTION.key;
  const key = seamKey();
  return [...parts, ...xs.map((_, i) => translate([headWidth / 2 + i * (headWidth + PLATE_GAP), y - halfLength, 0], key))];
}

/**
 * A small sample of every joint, cut from the real panel around its right-hand key and top
 * handle cradle: two panel pieces, one key and one cradle.
 */
export function wandHolderFitTest(params: WandHolderParams = {}): Geom3[] {
  const h = resolveWandHolder(params);
  const { cradle, key, tongue } = CONSTRUCTION;
  const site = h.cradleSites[h.cradleSites.length - 1]!;
  const { bottom, top } = cradleSpan(h.seatDiameters[site.kind]);
  const keyX = Math.max(...key.xs);
  const x0 = keyX - key.headWidth / 2 - tongue.keyMargin + 0.5;
  const y0 = site.y + bottom - cradle.flangeOverlap - 4;
  const y1 = h.seamY + key.halfLength + 4;
  const sample = box(x0, h.panelWidth, y0, y1, -OVER, h.panelThickness + OVER);
  const piece = (half: PanelHalf): Geom3 => intersect(panelBody(h, half), sample);
  const partsY = y0 - PLATE_GAP;
  return [
    piece('bottom'),
    translate([0, PLATE_GAP, 0], piece('top')),
    translate([x0, partsY - top - cradle.flangeOverlap, 0], wandCradle(site.kind, params)),
    translate([h.panelWidth / 2 - key.headWidth / 2 - 1, partsY - key.halfLength, 0], seamKey()),
  ];
}

/** The parts in their installed pose, by name; for previews and fit checks, not for printing. */
export function wandHolderAssembly(params: WandHolderParams = {}): Record<'top' | 'bottom' | 'cradles' | 'keys', Geom3[]> {
  const h = resolveWandHolder(params);
  const cradles = { shaft: wandCradle('shaft', params), handle: wandCradle('handle', params) };
  return {
    top: [wandHolderPanel('top', params)],
    bottom: [wandHolderPanel('bottom', params)],
    cradles: h.cradleSites.map((site) => placedCradle(cradles[site.kind], site)),
    keys: CONSTRUCTION.key.xs.map((x) => translate([x, h.seamY, CONSTRUCTION.flangeSink], seamKey())),
  };
}
