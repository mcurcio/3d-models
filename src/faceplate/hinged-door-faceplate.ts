/**
 * Ceiling faceplate for a US junction box with two hinged doors that meet in the middle.
 *
 * Closed, it reads as a flat blank plate: each door's room face is flush with the plate
 * face, and the doors meet at a half-lap seam (door A's lip runs under door B's overhang),
 * so from below there is one thin seam line and no gap into the box. Pushed up, each door
 * swings into the box about a pin (1.75 mm filament) along a long edge of the opening; a
 * stop tail on each door knuckle lands flat on the plate back at `stopAngle`, so gravity
 * always closes the door again. Doors rest on ledges at the opening's short ends.
 * Door B (the overhang) opens on its own; door A (the lip) opens once B is open, since
 * lifting A carries B and the hidden step faces close in on each other.
 * Hinge pins are 1.75 mm filament pushed through the knuckles from one end.
 *
 * Coordinates: z = 0 is the room face, +z points up into the box. Geometry is built in a
 * local frame (s across the seam, a along the hinge axes) and rotated to the gang's
 * world orientation. The opening is sized from the box interior, the screw bosses and the
 * swing-depth limit; `verifySwing` proves the door swing at construction time.
 */

import modeling from '@jscad/modeling';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { weldTJunctions } from '../core/index.js';
import { inches } from '../units/index.js';

const { cuboid, cylinder, cylinderElliptic, polygon, roundedRectangle } = modeling.primitives;
const { subtract, union } = modeling.booleans;
const { extrudeLinear } = modeling.extrusions;
const { hull } = modeling.hulls;
const { rotateX, rotateY, rotateZ, translate } = modeling.transforms;
const { measureBoundingBox } = modeling.measurements;

type Point2 = [number, number];

/** What differs between box sizes; everything else derives from it. */
export interface GangSpec {
  /** Plate outline along world x and y. */
  readonly plateWidth: number;
  readonly plateHeight: number;
  /** Box interior footprint along world x and y; everything above the plate back stays inside. */
  readonly boxInteriorWidth: number;
  readonly boxInteriorHeight: number;
  /** #6-32 mounting screw centres (world x, y). */
  readonly screwPositions: readonly Point2[];
  /** World axis the hinges run along (the opening's long edges). */
  readonly hingeAxis: 'x' | 'y';
}

/** Standard 1-gang plate, 3.28" screw spacing; hinges vertical, doors split left/right. */
export const ONE_GANG: GangSpec = {
  plateWidth: inches(2.75),
  plateHeight: inches(4.5),
  boxInteriorWidth: inches(2.0),
  boxInteriorHeight: inches(3.0),
  screwPositions: [[0, inches(3.28) / 2], [0, -inches(3.28) / 2]],
  hingeAxis: 'y',
};

/** Standard 2-gang plate, screw columns 1.81" apart; hinges horizontal, doors split top/bottom. */
export const TWO_GANG: GangSpec = {
  plateWidth: inches(4.56),
  plateHeight: inches(4.5),
  boxInteriorWidth: inches(3.8),
  boxInteriorHeight: inches(3.0),
  screwPositions: [-1, 1].flatMap((sx): Point2[] =>
    [-1, 1].map((sy): Point2 => [(sx * inches(1.81)) / 2, (sy * inches(3.28)) / 2]),
  ),
  hingeAxis: 'x',
};

export interface FaceplateParams {
  plateThickness?: number;
  edgeChamfer?: number;
  cornerRadius?: number;
  ledgeDepth?: number;
  ledgeWidth?: number;
  lapThickness?: number;
  lapWidth?: number;
  doorGap?: number;
  hingeClearance?: number;
  pinHoleDiameter?: number;
  knuckleWall?: number;
  knuckleCount?: number;
  stopAngle?: number;
  stopTailLength?: number;
  boxMargin?: number;
  screwBossClearance?: number;
  maxSwingDepth?: number;
  screwClearanceDiameter?: number;
  screwHeadDiameter?: number;
  countersinkAngle?: number;
  printSpacing?: number;
}

type ResolvedParams = Required<FaceplateParams>;

const DEFAULTS: ResolvedParams = {
  /** Plate and door thickness (doors are flush on both faces). */
  plateThickness: 4.5,
  /** Chamfer on the room-side outer edge. */
  edgeChamfer: 1,
  cornerRadius: 3,
  /** Height of the end ledges above the room face = door face-layer thickness. */
  ledgeDepth: 2.5,
  /** How far each end ledge reaches under the door flange. */
  ledgeWidth: 3,
  /** Thickness of door A's lip (door B's overhang is the rest of the plate thickness). */
  lapThickness: 2.25,
  /** Overlap of the half-lap across the seam. */
  lapWidth: 3,
  /** Door-to-frame and door-to-door gap. */
  doorGap: 0.4,
  /** Axial gap between knuckles and radial gap between a knuckle and the plate back. */
  hingeClearance: 0.3,
  /** Pin hole for 1.75 mm filament. */
  pinHoleDiameter: 1.9,
  knuckleWall: 1.6,
  /** Odd: frame knuckles at both ends hold the pin. */
  knuckleCount: 5,
  /** Degrees; the door stops here and gravity returns it. */
  stopAngle: 70,
  /** Length of the stop tail's contact face. */
  stopTailLength: 3,
  /** Kept clear inside the box interior walls. */
  boxMargin: 2,
  /** Keep-out radius around each screw for the box's screw bosses. */
  screwBossClearance: 6.5,
  /** Furthest any part reaches above the plate back, doors open. */
  maxSwingDepth: 30,
  /** #6 clearance and oval/flat head (0.262") plus clearance, 82 degree countersink. */
  screwClearanceDiameter: 3.8,
  screwHeadDiameter: 6.9,
  countersinkAngle: 82,
  printSpacing: 8,
};

export interface ParameterDefinition {
  name: string;
  type: string;
  initial: number;
  caption: string;
}

export const faceplateParameterDefinitions = (): ParameterDefinition[] => [
  { name: 'stopAngle', type: 'number', initial: DEFAULTS.stopAngle, caption: 'Door stop angle (deg):' },
  { name: 'doorGap', type: 'number', initial: DEFAULTS.doorGap, caption: 'Door gap (mm):' },
  { name: 'hingeClearance', type: 'number', initial: DEFAULTS.hingeClearance, caption: 'Hinge clearance (mm):' },
  { name: 'pinHoleDiameter', type: 'number', initial: DEFAULTS.pinHoleDiameter, caption: 'Pin hole diameter (mm):' },
  { name: 'maxSwingDepth', type: 'number', initial: DEFAULTS.maxSwingDepth, caption: 'Max swing depth into box (mm):' },
];

function resolveParams(params: FaceplateParams = {}): ResolvedParams {
  const p: ResolvedParams = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS) as (keyof ResolvedParams)[]) {
    p[key] = params[key] ?? DEFAULTS[key];
  }
  const fail = (why: string): never => {
    throw new Error(`hinged-door faceplate: ${why}`);
  };
  if (!(p.stopAngle > 0 && p.stopAngle <= 90)) fail('stopAngle must be in (0, 90]');
  if (p.knuckleCount < 3 || p.knuckleCount % 2 !== 1) fail('knuckleCount must be odd and >= 3');
  if (!(p.ledgeDepth > 0 && p.ledgeDepth < p.plateThickness)) fail('ledgeDepth must be inside the plate');
  if (!(p.lapThickness > 0 && p.lapThickness < p.plateThickness)) fail('lapThickness must be inside the plate');
  if (p.cornerRadius <= p.edgeChamfer) fail('cornerRadius must exceed edgeChamfer');
  return p;
}

// ---------------------------------------------------------------------------------------
// 2D cross-sections (s, z) and the swing check
// ---------------------------------------------------------------------------------------

/** One door: its hinge side (+1 hinged at -s, -1 hinged at +s), axis, body and knuckle. */
interface Door {
  readonly side: 1 | -1;
  readonly axis: Point2;
  readonly body: Point2[];
  readonly knuckle: Point2[][];
  readonly tail: Point2[];
  /** The plate's knuckles on this door's hinge (other spans along a). */
  readonly frameKnuckle: Point2[][];
}

/** Everything derived from the gang and params, in the local frame. */
interface Layout {
  readonly p: ResolvedParams;
  readonly gang: GangSpec;
  readonly theta: number;
  readonly knuckleRadius: number;
  /** Room-side opening half-width across the seam (s). */
  readonly halfOpening: number;
  /** Room-side opening half-length along the hinges (a). */
  readonly halfLength: number;
  /** Half-length of the back recess the door flanges sit in (ledges at the ends). */
  readonly halfRecess: number;
  /** Across-seam limit for anything above the plate back. */
  readonly acrossLimit: number;
  readonly doors: readonly [Door, Door];
}

const signedArea = (pts: Point2[]): number =>
  pts.reduce((sum, [x0, y0], i) => {
    const [x1, y1] = pts[(i + 1) % pts.length]!;
    return sum + (x0 * y1 - x1 * y0);
  }, 0) / 2;

const ccw = (pts: Point2[]): Point2[] => (signedArea(pts) < 0 ? [...pts].reverse() : pts);

const circlePoints = (radius: number, segments = 48): Point2[] =>
  Array.from({ length: segments }, (_, i): Point2 => {
    const t = (2 * Math.PI * i) / segments;
    return [radius * Math.cos(t), radius * Math.sin(t)];
  });

/** Door-relative (u toward the seam, v up from the axis) to local (s, z). */
const place = (pts: Point2[], axis: Point2, side: 1 | -1): Point2[] =>
  ccw(pts.map(([u, v]): Point2 => [axis[0] + side * u, axis[1] + v]));

/** Point after the door swings open by `angle` about its axis. */
function swing(pt: Point2, door: Door, angle: number): Point2 {
  const u = door.side * (pt[0] - door.axis[0]);
  const v = pt[1] - door.axis[1];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [door.axis[0] + door.side * (u * c - v * s), door.axis[1] + u * s + v * c];
}

/**
 * Stop tail on each door knuckle (u, v about the axis). Its contact face is the plate-back
 * plane turned back by the stop angle, so at the stop it lies flat on the plate back. It
 * sits only where points reach that plane no earlier than the stop angle.
 */
function stopTail(d0: number, theta: number, length: number): Point2[] {
  const foot: Point2 = [-d0 * Math.sin(theta), -d0 * Math.cos(theta)];
  const tip: Point2 = [foot[0] - length * Math.cos(theta), foot[1] + length * Math.sin(theta)];
  return [[0, 0], foot, tip];
}

/**
 * Door cross-sections. The seam faces are arcs about door B's axis, so B swings out of
 * the half-lap without rubbing: the visible seam sits at s = 0, the hidden step at
 * s = -lapWidth, each with a radial gap of doorGap.
 */
function buildDoors(p: ResolvedParams, axisS: number, axisZ: number, theta: number): [Door, Door] {
  const r = p.pinHoleDiameter / 2 + p.knuckleWall;
  const d0 = r + p.hingeClearance;
  const T = p.plateThickness;
  const h = p.lapThickness;
  const g = p.doorGap;
  const axisA: Point2 = [-axisS, axisZ];
  const axisB: Point2 = [axisS, axisZ];
  const rho1 = Math.hypot(axisS, axisZ);
  const rho2 = Math.hypot(axisS + p.lapWidth, axisZ - h);
  const arc = (rho: number, z0: number, z1: number, steps = 8): Point2[] =>
    Array.from({ length: steps + 1 }, (_, i): Point2 => {
      const z = z0 + ((z1 - z0) * i) / steps;
      return [axisS - Math.sqrt(rho * rho - (axisZ - z) ** 2), z];
    });
  const bodyA: Point2[] = [[-axisS, 0], ...arc(rho1 + g / 2, 0, h), ...arc(rho2 + g / 2, h, T), [-axisS, T]];
  const bodyB: Point2[] = [[axisS, 0], [axisS, T], ...arc(rho2 - g / 2, T, h), ...arc(rho1 - g / 2, h, 0)];

  const tail = stopTail(d0, theta, p.stopTailLength);
  const knuckle = [circlePoints(r), [[0, -d0], [r, -d0], [r, 0], [0, 0]] as Point2[], tail];
  const frameKnuckle = [circlePoints(r), [[-r, -d0], [-g, -d0], [-g, 0], [-r, 0]] as Point2[]];
  const door = (side: 1 | -1, axis: Point2, body: Point2[]): Door => ({
    side,
    axis,
    body: ccw(body),
    knuckle: knuckle.map((pts) => place(pts, axis, side)),
    tail: place(tail, axis, side),
    frameKnuckle: frameKnuckle.map((pts) => place(pts, axis, side)),
  });
  return [door(1, axisA, bodyA), door(-1, axisB, bodyB)];
}

function maxZ(door: Door, angle: number): number {
  return Math.max(...[door.body, ...door.knuckle].flat().map((pt) => swing(pt, door, angle)[1]));
}

function deriveLayout(gang: GangSpec, p: ResolvedParams): Layout {
  const theta = (p.stopAngle * Math.PI) / 180;
  const r = p.pinHoleDiameter / 2 + p.knuckleWall;
  const d0 = r + p.hingeClearance;
  const axisZ = p.plateThickness + d0;
  const backReach = Math.max(r, ...stopTail(d0, theta, p.stopTailLength).map(([u, v]) => Math.hypot(u, v)));

  const alongHinge = gang.hingeAxis === 'y';
  const acrossHalf = (alongHinge ? gang.boxInteriorWidth : gang.boxInteriorHeight) / 2;
  const alongHalf = (alongHinge ? gang.boxInteriorHeight : gang.boxInteriorWidth) / 2;
  const screws = gang.screwPositions.map(([x, y]): Point2 => (alongHinge ? [x, y] : [-y, x]));
  const acrossLimit = acrossHalf - p.boxMargin;

  // Hinge axes as far out as the box allows, then pulled in until the open doors fit the depth.
  let axisS = acrossLimit - backReach;
  let doors = buildDoors(p, axisS, axisZ, theta);
  for (let i = 0; i < 50; i += 1) {
    const excess = Math.max(...doors.map((d) => maxZ(d, theta))) - p.plateThickness - p.maxSwingDepth;
    if (excess <= 0) break;
    axisS -= excess / Math.sin(theta) + 1e-3;
    doors = buildDoors(p, axisS, axisZ, theta);
  }

  // Along the hinges: inside the box, and short of any screw boss the swept doors would reach.
  const sweptAcross = axisS + backReach;
  const bossLimits = screws
    .filter(([s]) => Math.abs(s) - p.screwBossClearance < sweptAcross + p.boxMargin)
    .map(([, a]) => Math.abs(a) - p.screwBossClearance - p.boxMargin);
  const halfRecess = Math.min(alongHalf - p.boxMargin, ...bossLimits);

  const layout: Layout = {
    p,
    gang,
    theta,
    knuckleRadius: r,
    halfOpening: axisS + p.doorGap,
    halfLength: halfRecess - p.ledgeWidth,
    halfRecess,
    acrossLimit,
    doors,
  };
  verifySwing(layout);
  return layout;
}

const densify = (pts: Point2[], step = 0.1): Point2[] =>
  pts.flatMap(([x0, y0], i) => {
    const [x1, y1] = pts[(i + 1) % pts.length]!;
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
    return Array.from({ length: n }, (_, k): Point2 => [x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n]);
  });

function segmentDistance([px, py]: Point2, [ax, ay]: Point2, [bx, by]: Point2): number {
  const dx = bx - ax;
  const dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

/** Strictly inside the polygon by more than `eps` (touching contact does not count). */
function insideBy(pt: Point2, poly: Point2[], eps = 1e-4): boolean {
  let inside = false;
  let nearest = Infinity;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    if (a[1] > pt[1] !== b[1] > pt[1] && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
    nearest = Math.min(nearest, segmentDistance(pt, a, b));
  });
  return inside && nearest > eps;
}

/** True if two polygons overlap by more than a touch (checked by dense boundary samples). */
const overlaps = (a: Point2[], b: Point2[]): boolean =>
  densify(a).some((pt) => insideBy(pt, b)) || densify(b).some((pt) => insideBy(pt, a));

/**
 * Proves the swing, failing construction otherwise. From closed to the stop angle, each
 * door must not enter the plate or the frame knuckles, door B must not enter the closed
 * door A (A opening under a closed B is not checked: see the module note), and each must
 * stay inside the box footprint and the depth limit; at the stop angle the tail must
 * land flat on the plate back.
 */
function verifySwing(layout: Layout): void {
  const { p, theta, halfOpening, acrossLimit, doors } = layout;
  const frameKnuckles = doors.flatMap((d) => d.frameKnuckle);
  const T = p.plateThickness;
  const plateBand = (sign: number): Point2[] =>
    ccw([[sign * halfOpening, 0], [sign * (acrossLimit + 10), 0], [sign * (acrossLimit + 10), T], [sign * halfOpening, T]]);
  const plate = [plateBand(-1), plateBand(1)];
  const fail = (why: string): never => {
    throw new Error(`hinged-door faceplate swing check: ${why}`);
  };
  const steps = 70;
  for (const [index, door] of doors.entries()) {
    const name = index === 0 ? 'door A' : 'door B';
    const other = doors[1 - index]!;
    for (let k = 0; k <= steps; k += 1) {
      const angle = (theta * k) / steps;
      const moved = (pts: Point2[]): Point2[] => pts.map((pt) => swing(pt, door, angle));
      const body = moved(door.body);
      const knuckle = door.knuckle.map(moved);
      const deg = ((angle * 180) / Math.PI).toFixed(1);
      if ([...plate, ...frameKnuckles].some((obstacle) => overlaps(body, obstacle))) fail(`${name} body hits the frame at ${deg} deg`);
      if (knuckle.some((piece) => plate.some((obstacle) => overlaps(piece, obstacle)))) fail(`${name} knuckle hits the plate at ${deg} deg`);
      if (index === 1 && k > 0 && overlaps(body, other.body)) fail(`${name} hits door A at ${deg} deg`);
      for (const [s, z] of [body, ...knuckle].flat()) {
        if (Math.abs(s) > acrossLimit + 1e-6) fail(`${name} leaves the box footprint at ${deg} deg`);
        if (z - T > p.maxSwingDepth + 1e-6) fail(`${name} exceeds the swing depth at ${deg} deg`);
      }
    }
    const lowest = (angle: number): number => Math.min(...door.tail.map((pt) => swing(pt, door, angle)[1]));
    if (Math.abs(lowest(theta) - T) > 1e-6) fail(`${name} stop tail does not land on the plate back`);
    if (lowest(theta + (2 * Math.PI) / 180) > T - 0.05) fail(`${name} stop tail does not block past the stop`);
  }
}

/** Measured layout numbers, for previews and reports. */
export function faceplateLayoutSummary(gang: GangSpec, params: FaceplateParams = {}): Record<string, number> {
  const layout = deriveLayout(gang, resolveParams(params));
  const [a, b] = layout.doors;
  const width = (pts: Point2[]): number => Math.max(...pts.map(([s]) => s)) - Math.min(...pts.map(([s]) => s));
  return {
    openingAcross: 2 * layout.halfOpening,
    openingAlong: 2 * layout.halfLength,
    recessAlong: 2 * layout.halfRecess,
    hingeAxisFromCentre: a.axis[0],
    hingeAxisHeight: a.axis[1],
    doorAWidth: width(a.body),
    doorBWidth: width(b.body),
    swingDepthAbovePlateBack: Math.max(maxZ(a, layout.theta), maxZ(b, layout.theta)) - layout.p.plateThickness,
    knuckleLength: knuckleSpans(layout)[0]!.length,
  };
}

// ---------------------------------------------------------------------------------------
// 3D geometry
// ---------------------------------------------------------------------------------------

const shape = (pieces: Point2[][]): Geom2 => union(pieces.map((points) => polygon({ points })));

/** Extrude an (s, z) cross-section along a, over [a0, a1]. */
const prism = (section: Geom2, a0: number, a1: number): Geom3 =>
  translate([0, a1, 0], rotateX(Math.PI / 2, extrudeLinear({ height: a1 - a0 }, section)));

interface KnuckleSpan {
  readonly a0: number;
  readonly length: number;
  readonly onFrame: boolean;
}

/** Knuckles alternate frame/door along the opening length, frame knuckles at both ends. */
function knuckleSpans(layout: Layout): KnuckleSpan[] {
  const { knuckleCount: n, hingeClearance: c, doorGap } = layout.p;
  const span = 2 * (layout.halfLength - doorGap);
  const length = (span - (n - 1) * c) / n;
  return Array.from({ length: n }, (_, i) => ({ a0: -span / 2 + i * (length + c), length, onFrame: i % 2 === 0 }));
}

/** Knuckle prisms over their spans with the pin hole through them. */
function knuckles(layout: Layout, pieces: Point2[][], axis: Point2, onFrame: boolean): Geom3[] {
  const hole = translate([axis[0], 0, axis[1]], polygon({ points: circlePoints(layout.p.pinHoleDiameter / 2) }));
  const section = subtract(shape(pieces), hole);
  return knuckleSpans(layout)
    .filter((k) => k.onFrame === onFrame)
    .map((k) => prism(section, k.a0, k.a0 + k.length));
}

const toWorld = (gang: GangSpec, geometry: Geom3): Geom3 =>
  gang.hingeAxis === 'y' ? geometry : rotateZ(-Math.PI / 2, geometry);

function countersink(p: ResolvedParams, [x, y]: Point2): Geom3 {
  const holeR = p.screwClearanceDiameter / 2;
  const headR = p.screwHeadDiameter / 2;
  const flank = Math.tan((p.countersinkAngle * Math.PI) / 360); // radius change per mm of depth
  const depth = (headR - holeR) / flank;
  const through = cylinder({ radius: holeR, height: p.plateThickness + 2, center: [0, 0, p.plateThickness / 2], segments: 32 });
  // Cone from 1 mm below the room face (so the face is cut cleanly) up to the clearance hole.
  const mouthR = headR + flank;
  const cone = cylinderElliptic({
    height: depth + 1,
    startRadius: [mouthR, mouthR],
    endRadius: [holeR, holeR],
    center: [0, 0, (depth - 1) / 2],
    segments: 32,
  });
  return translate([x, y, 0], union(through, cone));
}

/** Plate in world coordinates, room face at z = 0 (prints face down as is). */
function plate(layout: Layout): Geom3 {
  const { p, gang } = layout;
  const T = p.plateThickness;
  const c = p.edgeChamfer;
  const outline = (inset: number) =>
    roundedRectangle({ size: [gang.plateWidth - 2 * inset, gang.plateHeight - 2 * inset], roundRadius: p.cornerRadius - inset, segments: 48 });
  const slab = hull(extrudeLinear({ height: T }, outline(c)), translate([0, 0, c], extrudeLinear({ height: T - c }, outline(0))));

  const open = 2 * layout.halfOpening;
  const opening = cuboid({ size: [open, 2 * layout.halfLength, T + 2], center: [0, 0, T / 2] });
  const recessHeight = T - p.ledgeDepth + 1;
  const recess = cuboid({ size: [open, 2 * layout.halfRecess, recessHeight], center: [0, 0, p.ledgeDepth + recessHeight / 2] });
  const frameKnuckles = layout.doors.flatMap((door) => knuckles(layout, door.frameKnuckle, door.axis, true));

  const cut = subtract(slab, toWorld(gang, union(opening, recess)), ...gang.screwPositions.map((pt) => countersink(p, pt)));
  return weldTJunctions(union(cut, toWorld(gang, union(frameKnuckles))));
}

/** One door, local frame, closed, with its face layer notched off over the end ledges. */
function doorLocal(layout: Layout, door: Door): Geom3 {
  const { p } = layout;
  const halfDoor = layout.halfRecess - p.doorGap;
  const notchLength = halfDoor - (layout.halfLength - p.doorGap) + 1;
  const notches = [-1, 1].map((sign) =>
    cuboid({
      size: [4 * layout.acrossLimit, notchLength, p.ledgeDepth + 1],
      center: [0, sign * (halfDoor + 1 - notchLength / 2), (p.ledgeDepth - 1) / 2],
    }),
  );
  const body = subtract(prism(shape([door.body]), -halfDoor, halfDoor), ...notches);
  return union(body, ...knuckles(layout, door.knuckle, door.axis, false));
}

/** Door swung open by `angle` (radians) about its own hinge axis, local frame. */
const swungOpen = (door: Door, geometry: Geom3, angle: number): Geom3 => {
  const [s, z] = door.axis;
  return translate([s, 0, z], rotateY(-door.side * angle, translate([-s, 0, -z], geometry)));
};

function parts(gang: GangSpec, params: FaceplateParams): { layout: Layout; plate: Geom3; doors: Geom3[] } {
  const layout = deriveLayout(gang, resolveParams(params));
  return { layout, plate: plate(layout), doors: layout.doors.map((door) => doorLocal(layout, door)) };
}

/** Print layout: plate, door A and door B side by side, all face down on z = 0. */
export function faceplatePrintLayout(gang: GangSpec, params: FaceplateParams = {}): Geom3[] {
  const { layout, plate: plateGeom, doors } = parts(gang, params);
  let nextX = measureBoundingBox(plateGeom)[1][0] + layout.p.printSpacing;
  const placed = doors.map((door) => {
    const [[minX, minY], [maxX, maxY]] = measureBoundingBox(door);
    const moved = translate([nextX - minX, -(minY + maxY) / 2, 0], door);
    nextX += maxX - minX + layout.p.printSpacing;
    return weldTJunctions(moved);
  });
  return [plateGeom, ...placed];
}

/** Installed view (room face at z = 0, box above), doors swung open by `openAngle` degrees. */
export function faceplateAssembly(gang: GangSpec, params: FaceplateParams = {}, openAngle = 0): Geom3[] {
  const { layout, plate: plateGeom, doors } = parts(gang, params);
  const angle = (openAngle * Math.PI) / 180;
  return [plateGeom, ...doors.map((geom, i) => toWorld(gang, swungOpen(layout.doors[i]!, geom, angle)))];
}
