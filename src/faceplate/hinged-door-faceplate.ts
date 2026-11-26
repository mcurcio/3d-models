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
 * lifting A carries B and the hidden step faces close in on each other. With B at its
 * stop, A swings to its own stop past B (`verifySwing` proves it).
 * Two hinge styles share all of this (`hinge` param):
 * - 'pin': plate and doors print as separate parts; the hinge pins are 1.75 mm filament
 *   pushed through the knuckles from one end.
 * - 'print-in-place': plate and both doors print as one job, face down and closed. Each door
 *   knuckle carries a 45 degree cone at both ends that runs in a conical socket in the next
 *   plate knuckle. The cones are the axial bearing: each flat cone tip seats on its socket
 *   floor (coneClearance away) before the knuckle end faces (knuckleGap apart) can meet, so
 *   the door's axial play is coneClearance each way and the large end faces never rub.
 *   Every knuckle underside is cut to 45 degrees, and the half-lap and the
 *   end ledges become 45 degree seats lifted one layer gap clear, so nothing overhangs more
 *   than 45 degrees and no door touches the plate or the other door. The room-face edges
 *   of every gap are chamfered against elephant's foot.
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
const { intersect, subtract, union } = modeling.booleans;
const { extrudeLinear } = modeling.extrusions;
const { hull } = modeling.hulls;
const { rotateX, rotateY, rotateZ, translate } = modeling.transforms;
const { measureBoundingBox } = modeling.measurements;
/** JSCAD's typings declare `modifiers.snap` as a module; at runtime it is the function. */
const snap = modeling.modifiers.snap as unknown as (geometry: Geom3) => Geom3;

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

export type HingeStyle = 'pin' | 'print-in-place';

export interface FaceplateParams {
  hinge?: HingeStyle;
  plateThickness?: number;
  edgeChamfer?: number;
  cornerRadius?: number;
  ledgeDepth?: number;
  ledgeWidth?: number;
  lapThickness?: number;
  lapWidth?: number;
  doorGap?: number;
  hingeClearance?: number;
  knuckleGap?: number;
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
  coneBaseRadius?: number;
  coneTipRadius?: number;
  coneClearance?: number;
  socketWall?: number;
  layerGap?: number;
  bedChamfer?: number;
}

type ResolvedParams = Required<FaceplateParams>;

const DEFAULTS: ResolvedParams = {
  hinge: 'pin',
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
  /** Radial gap between a knuckle and the plate back. */
  hingeClearance: 0.3,
  /**
   * Axial gap between neighbouring knuckle end faces. Printed, these are vertical walls, so
   * XY tolerance sets it, not layerGap; with cones it must exceed coneClearance.
   */
  knuckleGap: 0.3,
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
  // Print-in-place hinge only (layer height assumed 0.2 mm):
  /** Cone on each door-knuckle end: base radius on the knuckle face, flat tip radius (45 degree flank). */
  coneBaseRadius: 1.5,
  coneTipRadius: 0.4,
  /**
   * Gap between a cone and its socket, normal to the 45 degree flank and axially at the flat
   * tip: the door's axial play is this each way, its radial play this times sqrt 2. 0.25 is
   * the tightest the first hinge test printed (all of 0.25, 0.35 and 0.45 swung free).
   */
  coneClearance: 0.25,
  /** Thinnest plate-knuckle wall around a socket; sets the knuckle radius. */
  socketWall: 1,
  /** Least air gap wherever a door sits over the plate or the other door (at least one layer). */
  layerGap: 0.25,
  /** 45 degree chamfer on the room-face edges of every gap, against elephant's foot. */
  bedChamfer: 0.3,
};

export interface ParameterDefinition {
  name: string;
  type: string;
  initial: number;
  caption: string;
}

const param = (name: keyof FaceplateParams, caption: string): ParameterDefinition => ({
  name,
  type: 'number',
  initial: DEFAULTS[name] as number,
  caption,
});

export const faceplateParameterDefinitions = (hinge: HingeStyle = DEFAULTS.hinge): ParameterDefinition[] => [
  param('stopAngle', 'Door stop angle (deg):'),
  param('doorGap', 'Door gap (mm):'),
  param('hingeClearance', 'Hinge clearance (mm):'),
  param('knuckleGap', 'Knuckle end gap (mm):'),
  ...(hinge === 'pin'
    ? [param('pinHoleDiameter', 'Pin hole diameter (mm):')]
    : [param('coneClearance', 'Cone clearance (mm):'), param('layerGap', 'Layer air gap (mm):'), param('bedChamfer', 'Bed-edge chamfer (mm):')]),
  param('maxSwingDepth', 'Max swing depth into box (mm):'),
];

function resolveParams(params: FaceplateParams = {}): ResolvedParams {
  const p: ResolvedParams = { ...DEFAULTS };
  for (const key of Object.keys(DEFAULTS) as (keyof ResolvedParams)[]) {
    (p as Record<keyof ResolvedParams, unknown>)[key] = params[key] ?? DEFAULTS[key];
  }
  const fail = (why: string): never => {
    throw new Error(`hinged-door faceplate: ${why}`);
  };
  if (!(p.stopAngle > 0 && p.stopAngle <= 90)) fail('stopAngle must be in (0, 90]');
  if (p.knuckleCount < 3 || p.knuckleCount % 2 !== 1) fail('knuckleCount must be odd and >= 3');
  if (!(p.ledgeDepth > 0 && p.ledgeDepth < p.plateThickness)) fail('ledgeDepth must be inside the plate');
  if (!(p.lapThickness > 0 && p.lapThickness < p.plateThickness)) fail('lapThickness must be inside the plate');
  if (p.cornerRadius <= p.edgeChamfer) fail('cornerRadius must exceed edgeChamfer');
  if (p.hinge === 'print-in-place') {
    if (!(p.coneTipRadius > 0 && p.coneTipRadius < p.coneBaseRadius)) fail('coneTipRadius must be in (0, coneBaseRadius)');
    if (p.coneBaseRadius - p.coneTipRadius <= p.knuckleGap) fail('cones must reach past the knuckle gap');
    if (p.coneClearance >= p.knuckleGap) fail('coneClearance must be under knuckleGap, so the cones seat axially before the knuckle end faces meet');
    // Gaps stacked in z: knuckle over plate back, door gap, and the cone flank (45 degrees, so coneClearance * sqrt 2 tall).
    if (Math.min(p.coneClearance * Math.SQRT2, p.hingeClearance, p.doorGap) < p.layerGap) fail('every gap stacked in z must be at least layerGap');
    if (p.ledgeDepth + p.layerGap >= p.plateThickness || p.lapThickness + p.layerGap >= p.plateThickness) fail('seats leave no door above the layer gap');
    if (p.plateThickness - p.ledgeDepth - p.layerGap >= p.ledgeWidth - p.doorGap + 1) fail('ledgeWidth too narrow for the 45 degree door seat');
  }
  return p;
}

// ---------------------------------------------------------------------------------------
// Hinge style: the one place the two hinge styles differ in their numbers
// ---------------------------------------------------------------------------------------

/** Door-relative (u, v) half-plane: keeps points where normal . (pt - point) >= 0. */
interface HalfPlane {
  readonly point: Point2;
  readonly normal: Point2;
}

/** Print-in-place cone joint at each door-knuckle end (distances along the axis from the door knuckle face). */
interface ConeJoint {
  readonly baseRadius: number;
  readonly tipRadius: number;
  /** Cone length, base to tip (45 degree flank). */
  readonly length: number;
  readonly clearance: number;
  /** Socket radius where the socket meets the plate knuckle face. */
  readonly mouthRadius: number;
}

interface Hinge {
  readonly style: HingeStyle;
  /** Knuckle radius about the hinge axis. */
  readonly radius: number;
  /** Knuckle sections are cut to these, so their undersides overhang no more than 45 degrees. */
  readonly clips: { readonly door: HalfPlane; readonly frame: HalfPlane } | null;
  /** Filament pin (hole through every knuckle) or print-in-place cones. */
  readonly cone: ConeJoint | null;
  /** Air gap under the door seats (lap, ledges), whose undersides turn 45 degrees; null: flat contact seats. */
  readonly seatGap: number | null;
  /** Room-face gap-edge chamfer (0: none). */
  readonly bedChamfer: number;
  /** How far each knuckle web reaches down into its door or plate, so the knuckle fuses into one body with it. */
  readonly webRoot: number;
}

function resolveHinge(p: ResolvedParams): Hinge {
  if (p.hinge === 'pin') {
    return { style: 'pin', radius: p.pinHoleDiameter / 2 + p.knuckleWall, clips: null, cone: null, seatGap: null, bedChamfer: 0, webRoot: 0 };
  }
  const c = p.hingeClearance;
  const length = p.coneBaseRadius - p.coneTipRadius;
  // The socket mouth is on the plate knuckle face, knuckleGap along the cone from its base.
  const mouthRadius = p.coneBaseRadius - p.knuckleGap + p.coneClearance * Math.SQRT2;
  // The plate knuckle's 45 degree cut lies (d0 - doorGap) / sqrt 2 from the axis; size the
  // knuckle so that cut leaves socketWall around the socket mouth.
  const radius = Math.SQRT2 * (mouthRadius + p.socketWall) - c + p.doorGap;
  const d0 = radius + c;
  return {
    style: 'print-in-place',
    radius,
    // Door knuckle: 45 degrees up and out from the door's back edge. Plate knuckle: 45
    // degrees up and in from the plate's back edge at the opening.
    clips: {
      door: { point: [0, -d0], normal: [1, 1] },
      frame: { point: [-p.doorGap, -d0], normal: [-1, 1] },
    },
    cone: { baseRadius: p.coneBaseRadius, tipRadius: p.coneTipRadius, length, clearance: p.coneClearance, mouthRadius },
    seatGap: p.layerGap,
    bedChamfer: p.bedChamfer,
    webRoot: 1,
  };
}

const side = (hp: HalfPlane, [u, v]: Point2): number => hp.normal[0] * (u - hp.point[0]) + hp.normal[1] * (v - hp.point[1]);

/** Convex polygon cut to a half-plane (Sutherland-Hodgman). */
function clipConvex(pts: Point2[], hp: HalfPlane): Point2[] {
  const out: Point2[] = [];
  pts.forEach((a, i) => {
    const b = pts[(i + 1) % pts.length]!;
    const da = side(hp, a);
    const db = side(hp, b);
    if (da >= 0) out.push(a);
    if (da * db < 0) {
      const t = da / (da - db);
      out.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
    }
  });
  return out;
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
  readonly hinge: Hinge;
  readonly gang: GangSpec;
  readonly theta: number;
  readonly knuckleRadius: number;
  /** Room-side opening edges across the seam (s), door A's side then door B's; the seam is at s = 0. */
  readonly opening: Point2;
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
function stopTail(d0: number, theta: number, length: number, start = 0): Point2[] {
  const foot: Point2 = [-d0 * Math.sin(theta), -d0 * Math.cos(theta)];
  const reach = start + length;
  const tip: Point2 = [foot[0] - reach * Math.cos(theta), foot[1] + reach * Math.sin(theta)];
  return [[0, 0], foot, tip];
}

/**
 * Knuckle cross-sections (u, v about the axis): door knuckle (disc, web down to the door
 * back, stop tail) and plate knuckle (disc, web down to the plate back). With support clips
 * each piece is cut to its 45 degree half-plane; the tail's contact face then starts where
 * it leaves the cut and keeps its full stopTailLength.
 */
function knuckleSections(p: ResolvedParams, hinge: Hinge, theta: number): { knuckle: Point2[][]; tail: Point2[]; frameKnuckle: Point2[][] } {
  const r = hinge.radius;
  const d0 = r + p.hingeClearance;
  const g = p.doorGap;
  const clip = (pts: Point2[], hp: HalfPlane | undefined): Point2[] => (hp ? clipConvex(pts, hp) : pts);
  let start = 0;
  const doorClip = hinge.clips?.door;
  if (doorClip) {
    const foot: Point2 = [-d0 * Math.sin(theta), -d0 * Math.cos(theta)];
    const rise = doorClip.normal[0] * -Math.cos(theta) + doorClip.normal[1] * Math.sin(theta);
    const below = side(doorClip, foot);
    if (below < 0) {
      if (rise <= 0) throw new Error('hinged-door faceplate: print-in-place stop tail needs stopAngle > 45');
      start = -below / rise;
    }
  }
  const tail = clip(stopTail(d0, theta, p.stopTailLength, start), doorClip);
  const foot = -d0 - hinge.webRoot;
  return {
    knuckle: [clip(circlePoints(r), doorClip), [[0, foot], [r, foot], [r, 0], [0, 0]], tail],
    tail,
    frameKnuckle: [clip(circlePoints(r), hinge.clips?.frame), [[-r, foot], [-g, foot], [-g, 0], [-r, 0]]],
  };
}

/**
 * Door cross-sections, hinge axes at s = -axisA and s = +axisB. The seam faces are arcs
 * about door B's axis, so B swings out of the half-lap without rubbing: the visible seam
 * sits at s = 0, the hidden step at s = -lapWidth, each with a radial gap of doorGap.
 * With a seat gap, door B's overhang is instead a 45 degree chamfer starting seatGap
 * above door A's step.
 */
function buildDoors(p: ResolvedParams, hinge: Hinge, [sA, axisS]: Point2, axisZ: number, theta: number): [Door, Door] {
  const T = p.plateThickness;
  const h = p.lapThickness;
  const g = p.doorGap;
  const axisA: Point2 = [-sA, axisZ];
  const axisB: Point2 = [axisS, axisZ];
  const rho1 = Math.hypot(axisS, axisZ);
  const rho2 = Math.hypot(axisS + p.lapWidth, axisZ - h);
  const arc = (rho: number, z0: number, z1: number, steps = 8): Point2[] =>
    Array.from({ length: steps + 1 }, (_, i): Point2 => {
      const z = z0 + ((z1 - z0) * i) / steps;
      return [axisS - Math.sqrt(rho * rho - (axisZ - z) ** 2), z];
    });
  const bodyA: Point2[] = [[-sA, 0], ...arc(rho1 + g / 2, 0, h), ...arc(rho2 + g / 2, h, T), [-sA, T]];
  const lapB = (): Point2[] => {
    if (hinge.seatGap === null) return [...arc(rho2 - g / 2, T, h), ...arc(rho1 - g / 2, h, 0)];
    const seat = arc(rho1 - g / 2, h + hinge.seatGap, 0);
    const [sSeat, zSeat] = seat[0]!;
    return [[sSeat - (T - zSeat), T], ...seat];
  };
  const bodyB: Point2[] = [[axisS, 0], [axisS, T], ...lapB()];

  const { knuckle, tail, frameKnuckle } = knuckleSections(p, hinge, theta);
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
  const hinge = resolveHinge(p);
  const r = hinge.radius;
  const d0 = r + p.hingeClearance;
  const axisZ = p.plateThickness + d0;
  const backReach = Math.max(r, ...knuckleSections(p, hinge, theta).tail.map(([u, v]) => Math.hypot(u, v)));

  const alongHinge = gang.hingeAxis === 'y';
  const acrossHalf = (alongHinge ? gang.boxInteriorWidth : gang.boxInteriorHeight) / 2;
  const alongHalf = (alongHinge ? gang.boxInteriorHeight : gang.boxInteriorWidth) / 2;
  const screws = gang.screwPositions.map(([x, y]): Point2 => (alongHinge ? [x, y] : [-y, x]));
  const acrossLimit = acrossHalf - p.boxMargin;

  // Hinge axes (distance from the seam at s = 0, door A then B) as far out as the box
  // allows, then each pulled in just until its own open door fits the depth.
  let axes: Point2 = [acrossLimit - backReach, acrossLimit - backReach];
  let doors = buildDoors(p, hinge, axes, axisZ, theta);
  for (let i = 0; i < 50; i += 1) {
    const excess = doors.map((d) => maxZ(d, theta) - p.plateThickness - p.maxSwingDepth);
    if (excess.every((e) => e <= 0)) break;
    axes = axes.map((s, k) => (excess[k]! > 0 ? s - excess[k]! / Math.sin(theta) - 1e-3 : s)) as Point2;
    doors = buildDoors(p, hinge, axes, axisZ, theta);
  }
  // A screw boss beside the opening (clear of the nearer-in door's sweep) also caps how far
  // out the other door goes, rather than shortening the opening along the hinges.
  const bossInner = (s: number): number => Math.abs(s) - p.screwBossClearance - p.boxMargin;
  const beside = screws.map(([s]) => bossInner(s)).filter((limit) => limit >= Math.min(...axes) + backReach);
  const cap = Math.min(acrossLimit, ...beside) - backReach;
  if (axes.some((s) => s > cap)) {
    axes = axes.map((s) => Math.min(s, cap)) as Point2;
    doors = buildDoors(p, hinge, axes, axisZ, theta);
  }

  // Along the hinges: inside the box, and short of any screw boss the swept doors would reach.
  const sweptAcross = Math.max(...axes) + backReach;
  const bossLimits = screws
    .filter(([s]) => bossInner(s) < sweptAcross - 1e-9)
    .map(([, a]) => Math.abs(a) - p.screwBossClearance - p.boxMargin);
  const halfRecess = Math.min(alongHalf - p.boxMargin, ...bossLimits);

  const layout: Layout = {
    p,
    hinge,
    gang,
    theta,
    knuckleRadius: r,
    opening: [-axes[0] - p.doorGap, axes[1] + p.doorGap],
    halfLength: halfRecess - p.ledgeWidth,
    halfRecess,
    acrossLimit,
    doors,
  };
  verifySwing(layout);
  verifyConeJoint(layout);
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

/** Even-odd point-in-polygon test. */
function contains(poly: Point2[], pt: Point2): boolean {
  let inside = false;
  poly.forEach((a, i) => {
    const b = poly[(i + 1) % poly.length]!;
    if (a[1] > pt[1] !== b[1] > pt[1] && pt[0] < ((b[0] - a[0]) * (pt[1] - a[1])) / (b[1] - a[1]) + a[0]) {
      inside = !inside;
    }
  });
  return inside;
}

/** Strictly inside the polygon by more than `eps` (touching contact does not count). */
const insideBy = (pt: Point2, poly: Point2[], eps = 1e-4): boolean =>
  contains(poly, pt) && poly.every((a, i) => segmentDistance(pt, a, poly[(i + 1) % poly.length]!) > eps);

/** True if two polygons overlap by more than a touch (checked by dense boundary samples). */
const overlaps = (a: Point2[], b: Point2[]): boolean =>
  densify(a).some((pt) => insideBy(pt, b)) || densify(b).some((pt) => insideBy(pt, a));

const cross = (o: Point2, a: Point2, b: Point2): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Exact distance between segments ab and cd (0 where they cross). */
function segmentsDistance(a: Point2, b: Point2, c: Point2, d: Point2): number {
  const [d1, d2, d3, d4] = [cross(a, b, c), cross(a, b, d), cross(c, d, a), cross(c, d, b)];
  if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
  return Math.min(segmentDistance(a, c, d), segmentDistance(b, c, d), segmentDistance(c, a, b), segmentDistance(d, a, b));
}

/** Exact distance between two polygons (0 where they overlap or one holds the other). */
function polygonDistance(a: Point2[], b: Point2[]): number {
  if (contains(b, a[0]!) || contains(a, b[0]!)) return 0;
  let nearest = Infinity;
  a.forEach((a0, i) => {
    const a1 = a[(i + 1) % a.length]!;
    b.forEach((b0, j) => {
      nearest = Math.min(nearest, segmentsDistance(a0, a1, b0, b[(j + 1) % b.length]!));
    });
  });
  return nearest;
}

/** True if two polygons come within `gap` of each other (bounding boxes first, then exactly). */
function within(a: Point2[], b: Point2[], gap: number): boolean {
  const box = (pts: Point2[]): [number, number, number, number] => [
    Math.min(...pts.map(([x]) => x)), Math.min(...pts.map(([, y]) => y)), Math.max(...pts.map(([x]) => x)), Math.max(...pts.map(([, y]) => y)),
  ];
  const [ax0, ay0, ax1, ay1] = box(a);
  const [bx0, by0, bx1, by1] = box(b);
  if (Math.hypot(Math.max(0, bx0 - ax1, ax0 - bx1), Math.max(0, by0 - ay1, ay0 - by1)) > gap) return false;
  return polygonDistance(a, b) <= gap;
}

/** Every cross-section piece of a door: body and knuckle (disc, web, stop tail). */
const doorPieces = (door: Door): Point2[][] => [door.body, ...door.knuckle];

const movedPieces = (door: Door, angle: number): Point2[][] => doorPieces(door).map((pts) => pts.map((pt) => swing(pt, door, angle)));

/** Clearance the door-vs-door sweep demands at every sampled angle; also bounds how far any point moves between samples. */
const SWEEP_TOLERANCE = 0.05;

/**
 * First angle (radians) at which `door`, swinging from closed to `theta`, meets any of
 * `obstacles`; null if it never does. Exact polygon distances at angle steps fine enough
 * that no point of the door moves more than SWEEP_TOLERANCE between a sample and the
 * nearest sample, so clearance above SWEEP_TOLERANCE at every sample proves no contact
 * anywhere in the sweep (a near miss inside SWEEP_TOLERANCE counts as a hit).
 */
function firstContact(door: Door, theta: number, obstacles: Point2[][]): number | null {
  const reach = Math.max(...doorPieces(door).flat().map(([s, z]) => Math.hypot(s - door.axis[0], z - door.axis[1])));
  const steps = Math.ceil((theta * reach) / (2 * SWEEP_TOLERANCE));
  for (let k = 0; k <= steps; k += 1) {
    const angle = (theta * k) / steps;
    const pieces = movedPieces(door, angle);
    if (pieces.some((piece) => obstacles.some((obstacle) => within(piece, obstacle, SWEEP_TOLERANCE)))) return angle;
  }
  return null;
}

/** First angle at which door A, opening, meets door B held open at `angleB`; null if A sweeps to the stop. */
const aHitsOpenB = (layout: Layout, angleB: number): number | null =>
  firstContact(layout.doors[0], layout.theta, movedPieces(layout.doors[1], angleB));

/**
 * Least angle (degrees, to 0.1) door B must be open by for door A to sweep to its stop,
 * with B held at that angle or anywhere further open up to its stop.
 */
function minBAngleForA(layout: Layout): number {
  const stop = layout.p.stopAngle;
  const clears = (deg: number): boolean => aHitsOpenB(layout, (deg * Math.PI) / 180) === null;
  let lo = stop;
  while (lo > 0 && clears(Math.max(0, lo - 1))) lo = Math.max(0, lo - 1);
  if (lo === 0) return 0;
  let hi = lo;
  lo = Math.max(0, lo - 1);
  while (hi - lo > 0.1) {
    const mid = (lo + hi) / 2;
    if (clears(mid)) hi = mid;
    else lo = mid;
  }
  return Math.ceil(hi * 10 - 1e-9) / 10;
}

/**
 * Proves the swing, failing construction otherwise. From closed to the stop angle, each
 * door must not enter the plate or the frame knuckles, door B must not enter the closed
 * door A, door A (body and knuckle) must clear door B (body and knuckle) held at its stop,
 * and each must stay inside the box footprint and the depth limit; at the stop angle the
 * tail must land flat on the plate back. A opening under a closed B is not checked: B
 * opens first (see the module note).
 */
function verifySwing(layout: Layout): void {
  const { p, theta, opening, acrossLimit, doors } = layout;
  const frameKnuckles = doors.flatMap((d) => d.frameKnuckle);
  const T = p.plateThickness;
  const plateBand = (edge: number, outer: number): Point2[] => ccw([[edge, 0], [outer, 0], [outer, T], [edge, T]]);
  const plate = [plateBand(opening[0], -acrossLimit - 10), plateBand(opening[1], acrossLimit + 10)];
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
  const hit = aHitsOpenB(layout, theta);
  if (hit !== null) fail(`door A hits door B (B at ${p.stopAngle} deg) at ${((hit * 180) / Math.PI).toFixed(1)} deg`);
}

/**
 * Proves the print-in-place joint fits, failing construction otherwise: the cone root sits
 * inside the door knuckle, the socket keeps socketWall inside the plate knuckle's 45 degree
 * cut, and a plate knuckle holds a socket from each end with a wall between them.
 */
function verifyConeJoint(layout: Layout): void {
  const { hinge, p } = layout;
  const { cone, clips } = hinge;
  if (!cone || !clips) return;
  const fail = (why: string): never => {
    throw new Error(`hinged-door faceplate cone joint: ${why}`);
  };
  const reach = (hp: HalfPlane): number => Math.min(hinge.radius, side(hp, [0, 0]) / Math.hypot(...hp.normal));
  if (reach(clips.door) < cone.baseRadius + CONE_ROOT) fail('cone base does not fit the door knuckle');
  if (reach(clips.frame) < cone.mouthRadius + p.socketWall - 1e-9) fail('socket wall thinner than socketWall');
  const socketDepth = cone.length + cone.clearance - p.knuckleGap;
  if (knuckleSpans(layout)[0]!.length < 2 * socketDepth + p.socketWall) fail('knuckles too short for a socket at each end');
}

/** Measured layout numbers, for previews and reports. */
export function faceplateLayoutSummary(gang: GangSpec, params: FaceplateParams = {}): Record<string, number> {
  const layout = deriveLayout(gang, resolveParams(params));
  const [a, b] = layout.doors;
  const width = (pts: Point2[]): number => Math.max(...pts.map(([s]) => s)) - Math.min(...pts.map(([s]) => s));
  return {
    openingAcross: layout.opening[1] - layout.opening[0],
    openingAlong: 2 * layout.halfLength,
    recessAlong: 2 * layout.halfRecess,
    hingeAxisAFromCentre: a.axis[0],
    hingeAxisBFromCentre: b.axis[0],
    hingeAxisHeight: a.axis[1],
    doorAWidth: width(a.body),
    doorBWidth: width(b.body),
    swingDepthAbovePlateBack: Math.max(maxZ(a, layout.theta), maxZ(b, layout.theta)) - layout.p.plateThickness,
    minBAngleForA: minBAngleForA(layout),
    knuckleLength: knuckleSpans(layout)[0]!.length,
    knuckleRadius: layout.knuckleRadius,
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
  const { knuckleCount: n, knuckleGap: c, doorGap } = layout.p;
  const span = 2 * (layout.halfLength - doorGap);
  const length = (span - (n - 1) * c) / n;
  return Array.from({ length: n }, (_, i) => ({ a0: -span / 2 + i * (length + c), length, onFrame: i % 2 === 0 }));
}

/** Knuckle prisms over their spans, with the filament pin hole through them unless the hinge has cones. */
function knuckles(layout: Layout, pieces: Point2[][], axis: Point2, onFrame: boolean): Geom3[] {
  const section = layout.hinge.cone
    ? shape(pieces)
    : subtract(shape(pieces), translate([axis[0], 0, axis[1]], polygon({ points: circlePoints(layout.p.pinHoleDiameter / 2) })));
  return knuckleSpans(layout)
    .filter((k) => k.onFrame === onFrame)
    .map((k) => prism(section, k.a0, k.a0 + k.length));
}

/** How far a cone reaches back into its door knuckle, so the two fuse into one body. */
const CONE_ROOT = 0.2;

/** Frustum on a hinge axis (local frame) from (a0, radius r0) to (a1, radius r1). */
function frustumOnAxis(axis: Point2, a0: number, r0: number, a1: number, r1: number): Geom3 {
  const height = Math.abs(a1 - a0);
  const frustum = cylinderElliptic({ height, startRadius: [r0, r0], endRadius: [r1, r1], center: [0, 0, height / 2], segments: 48 });
  return translate([axis[0], a0, axis[1]], rotateX(a1 > a0 ? -Math.PI / 2 : Math.PI / 2, frustum));
}

/**
 * Print-in-place joint on one hinge: a cone out of each end of every door knuckle and the
 * matching socket in the plate knuckle it points into (socket = cone grown by the
 * clearance normal to every face, starting at the door knuckle face so it cuts cleanly).
 */
function coneJoint(layout: Layout, axis: Point2): { cones: Geom3[]; sockets: Geom3[] } {
  const cone = layout.hinge.cone;
  if (!cone) return { cones: [], sockets: [] };
  const grow = cone.clearance * Math.SQRT2;
  const ends = knuckleSpans(layout)
    .filter((k) => !k.onFrame)
    .flatMap((k) => [{ at: k.a0, dir: -1 }, { at: k.a0 + k.length, dir: 1 }]);
  return {
    cones: ends.map(({ at, dir }) =>
      frustumOnAxis(axis, at - dir * CONE_ROOT, cone.baseRadius + CONE_ROOT, at + dir * cone.length, cone.tipRadius)),
    sockets: ends.map(({ at, dir }) =>
      frustumOnAxis(axis, at, cone.baseRadius + grow, at + dir * (cone.length + cone.clearance), cone.tipRadius + grow - cone.clearance)),
  };
}

/** Large enough to hold every door and plate feature above the bed chamfer. */
const KEEP_HEIGHT = 60;

/**
 * Solid that trims a 45 degree chamfer of size e off the bed (z = 0) edges of a part whose
 * room-face footprint is the rectangle [s0, s1] x [a0, a1]; everything above stays.
 */
function bedChamferKeep([s0, s1]: Point2, [a0, a1]: Point2, e: number): Geom3 {
  // Thin slabs on one 45 degree flank: inset e + 1 at z = -1, so inset e at z = 0.
  const slab = (grow: number, z: number): Geom3 =>
    cuboid({ size: [s1 - s0 + 2 * grow, a1 - a0 + 2 * grow, 1e-3], center: [(s0 + s1) / 2, (a0 + a1) / 2, z] });
  return hull(slab(-(e + 1), -1), slab(KEEP_HEIGHT - e, KEEP_HEIGHT));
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

  const [s0, s1] = layout.opening;
  const open = s1 - s0;
  const mid = (s0 + s1) / 2;
  const opening = cuboid({ size: [open, 2 * layout.halfLength, T + 2], center: [mid, 0, T / 2] });
  const recessHeight = T - p.ledgeDepth + 1;
  const recess = cuboid({ size: [open, 2 * layout.halfRecess, recessHeight], center: [mid, 0, p.ledgeDepth + recessHeight / 2] });
  // Bed chamfer round the opening's room-face rim: the opening grown by e at z = 0, 45 degrees in to it at z = e.
  const e = layout.hinge.bedChamfer;
  const rim = e > 0
    ? [hull(
        cuboid({ size: [open + 2 * (e + 1), 2 * (layout.halfLength + e + 1), 1e-3], center: [mid, 0, -1] }),
        cuboid({ size: [open, 2 * layout.halfLength, 1e-3], center: [mid, 0, e] }),
      )]
    : [];
  const frameKnuckles = layout.doors.flatMap((door) => {
    const sockets = coneJoint(layout, door.axis).sockets;
    const solids = knuckles(layout, door.frameKnuckle, door.axis, true);
    return sockets.length > 0 ? [subtract(union(solids), ...sockets)] : solids;
  });

  // Snapped: the float drift the cut leaves can make the union below drop a frame knuckle face.
  const cut = snap(subtract(slab, toWorld(gang, union(opening, recess, ...rim)), ...gang.screwPositions.map((pt) => countersink(p, pt))));
  return weldTJunctions(union(cut, toWorld(gang, union(frameKnuckles))));
}

/**
 * Cut that lifts a door end off its ledge (local frame, end `sign`). Flat contact seat:
 * the face layer notched off over the ledge. With a seat gap: the door underside sits
 * seatGap above the ledge out to the ledge's inner edge, then rises at 45 degrees.
 */
function ledgeNotch(layout: Layout, sign: 1 | -1, halfDoor: number): Geom3 {
  const { p } = layout;
  const width = 4 * layout.acrossLimit;
  const gap = layout.hinge.seatGap;
  if (gap === null) {
    const notchLength = halfDoor - (layout.halfLength - p.doorGap) + 1;
    return cuboid({
      size: [width, notchLength, p.ledgeDepth + 1],
      center: [0, sign * (halfDoor + 1 - notchLength / 2), (p.ledgeDepth - 1) / 2],
    });
  }
  const top = p.plateThickness + 1;
  const seat = p.ledgeDepth + gap;
  const hl = layout.halfLength;
  const az: Point2[] = [[hl - p.doorGap, -1], [halfDoor + 1, -1], [halfDoor + 1, top], [hl + (top - seat), top], [hl, seat], [hl - p.doorGap, seat]];
  const section = polygon({ points: ccw(az.map(([a, z]): Point2 => [sign * a, z])) });
  // Extruded along s: (a, z, e) -> (e, a, z).
  return translate([-width / 2, 0, 0], rotateZ(Math.PI / 2, rotateX(Math.PI / 2, extrudeLinear({ height: width }, section))));
}

/** One door, local frame, closed, with its face layer notched off over the end ledges. */
function doorLocal(layout: Layout, door: Door): Geom3 {
  const { p } = layout;
  const halfDoor = layout.halfRecess - p.doorGap;
  const notches = ([-1, 1] as const).map((sign) => ledgeNotch(layout, sign, halfDoor));
  const body = subtract(prism(shape([door.body]), -halfDoor, halfDoor), ...notches);
  const solid = union(body, ...knuckles(layout, door.knuckle, door.axis, false), ...coneJoint(layout, door.axis).cones);
  const e = layout.hinge.bedChamfer;
  if (e <= 0) return solid;
  const onBed = door.body.filter(([, z]) => Math.abs(z) < 1e-9).map(([s]) => s);
  const faceEnd = layout.halfLength - p.doorGap;
  return intersect(solid, bedChamferKeep([Math.min(...onBed), Math.max(...onBed)], [-faceEnd, faceEnd], e));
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

/**
 * Print layout, all face down on z = 0. Pin hinge: plate, door A and door B side by side.
 * Print-in-place: the plate with both doors closed in it, one print of three separate bodies.
 */
export function faceplatePrintLayout(gang: GangSpec, params: FaceplateParams = {}): Geom3[] {
  const { layout, plate: plateGeom, doors } = parts(gang, params);
  if (layout.hinge.style === 'print-in-place') return [plateGeom, ...doors.map((door) => weldTJunctions(toWorld(gang, door)))];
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

/** A model file's exports for one gang and hinge style; `fixed` params win over viewer params. */
export function faceplateModel(gang: GangSpec, fixed: FaceplateParams = {}) {
  return {
    getParameterDefinitions: (): ParameterDefinition[] => faceplateParameterDefinitions(fixed.hinge),
    assembled: (params: FaceplateParams = {}, openAngle = 0): Geom3[] => faceplateAssembly(gang, { ...params, ...fixed }, openAngle),
    main: (params: FaceplateParams = {}): Geom3[] => faceplatePrintLayout(gang, { ...params, ...fixed }),
  };
}
