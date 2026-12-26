/**
 * Ceiling faceplate for a US junction box with two print-in-place doors that meet in the middle.
 *
 * Closed, it reads as a flat blank plate: each door's room face is flush with the plate
 * face and the doors meet at a half-lap seam (door A's lip runs under door B's overhang), so
 * from below there are only straight gap lines of doorGap: the seam, the door ends and the
 * two hinge lines. Pushed up, each door swings into the box to its stop (stopAngle, 80
 * degrees by default: short of upright, so gravity has a long arm to close it), leaving the
 * opening clear between the two open doors.
 *
 * The hinge sits inside the plate: its axis runs along the opening edge at hingeAxisHeight
 * above the room face, solved so the open door's centre of mass still lies minClosingArm
 * on the closing side of the axis, so gravity always closes the door. Along each opening
 * edge, the hinge alternates:
 * - plate knuckles: a short round knuckle on the plate (45 degree teardrop underneath),
 *   with a 45 degree cone on each end that faces a door knuckle;
 * - door knuckles: a round knuckle on the door (45 degree teardrop underneath) with a
 *   conical socket at each end that the plate cone runs in. The cones are the only
 *   bearing: the door hangs on their flanks (radial play coneClearance * sqrt 2), every
 *   other hinge face (knuckles, stop notch) sits bearingMargin further off, so nothing
 *   but the small cones rubs while gravity closes the door (`verifyHinge` proves it over
 *   the swing). Axially, each flat cone tip seats on its socket floor (coneTipGap away)
 *   before the knuckle end faces (knuckleGap apart) or the door ends (doorGap) can meet;
 * - stop spans at both ends: plain door edge, with a notch in the plate above the axis;
 *   at the stop angle the door's back face lands flat on the notch's outer wall.
 * Plate and both doors print as one job, face down and closed, as three separate bodies:
 * nothing overhangs more than 45 degrees (beyond flats under 0.5 mm), every gap stacked in
 * z is at least layerGap, and `verifySwing` proves the swing at construction time.
 *
 * Coordinates: z = 0 is the room face, +z points up into the box. Geometry is built in a
 * local frame (s across the seam, a along the hinge axes) and rotated to the gang's world
 * orientation. Each hinge's sections are drawn door-relative: u from the axis toward the
 * seam, v up from the axis.
 */

import modeling from '@jscad/modeling';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { triangulated, weldTJunctions } from '../core/index.js';
import { inches } from '../units/index.js';

const { cuboid, cylinder, cylinderElliptic, polygon, roundedRectangle } = modeling.primitives;
const { intersect, subtract, union } = modeling.booleans;
const { extrudeLinear } = modeling.extrusions;
const { hull } = modeling.hulls;
const { rotateX, rotateY, rotateZ, translate } = modeling.transforms;
const { measureArea, measureCenterOfMass } = modeling.measurements;
const { geom2 } = modeling.geometries;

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
  knuckleGap?: number;
  knuckleCount?: number;
  stopLength?: number;
  stopAngle?: number;
  minClosingArm?: number;
  minStopFace?: number;
  /** Hinge axis height above the room face; omitted, it is solved (gravity return, straight hinge line). */
  hingeAxisHeight?: number;
  boxMargin?: number;
  screwBossClearance?: number;
  maxSwingDepth?: number;
  screwClearanceDiameter?: number;
  screwHeadDiameter?: number;
  countersinkAngle?: number;
  coneTipRadius?: number;
  coneEngagement?: number;
  coneClearance?: number;
  coneTipGap?: number;
  bearingMargin?: number;
  socketWall?: number;
  layerHeight?: number;
  layerGapLayers?: number;
  bedChamfer?: number;
}

type ResolvedParams = Required<Omit<FaceplateParams, 'hingeAxisHeight'>> & { readonly hingeAxisHeight?: number };

/** How much further than the cones every other hinge face sits from a door hanging on them (radially, mm). */
const BEARING_MARGIN = 0.08;

/**
 * The hinge gaps for a given hinge play: how far (mm) a door can move across its axis,
 * hanging on its cones. One number sets them all, so the cones always bear first: the cone
 * flank gap is the play / sqrt 2 (45 degree flanks), and the knuckle clearance and knuckle
 * end gap are the play plus the bearing margin (pass the same bearingMargin param). The seam
 * (doorGap, bedChamfer) and the axial play (coneTipGap) do not change with it.
 */
export function hingeGaps(play: number, margin = BEARING_MARGIN): Required<Pick<FaceplateParams, 'coneClearance' | 'hingeClearance' | 'knuckleGap'>> {
  return { coneClearance: play / Math.SQRT2, hingeClearance: play + margin, knuckleGap: play + margin };
}

/**
 * Hinge play of the faceplate defaults: the middle strip of the hinge test, which brackets
 * it (owner, 2026-11-26, after the 0.10 / 0.15 / 0.20 strips: "none of them close on their
 * own", "the hinge needs to have more "give"").
 */
export const DEFAULT_HINGE_PLAY = 0.3;

/**
 * Plate and door thickness (doors are flush on both faces). Owner, 2026-11-26: "Make the
 * plate 5.1 mm thick and test hinge play 30 / 40 / 50". At an 80 degree stop every play
 * from 0.30 to 0.50 builds between 5.0 and 5.1 mm: the 0.50 play's taller axis leaves
 * under minStopFace below 5.0 (0.888 mm at 5.1), and above 5.1 the 0.30 play's door
 * bridges more than MAX_FLAT over the plate knuckle cut (0.48 mm at 5.1).
 */
export const DEFAULT_PLATE_THICKNESS = 5.1;

/**
 * Defaults for a Bambu Lab P2S at 0.12 mm layers (owner, 2026-11-25: "We can go tighter on
 * gaps. I have a Bambi p2s and can print ~12mm layers"). The seam gaps are the 0.20 strip's,
 * which printed best (owner, 2026-11-26: "20 was the best"); the hinge gaps are looser
 * than any strip so far and untested until the hinge test strip prints.
 */
const DEFAULTS: Required<Omit<FaceplateParams, 'hingeAxisHeight'>> = {
  plateThickness: DEFAULT_PLATE_THICKNESS,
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
  /**
   * Gap between vertical walls of different bodies (XY): the seam, the door ends and the
   * hinge lines, so the visible room-face gap. 0.20 printed best of 0.10 / 0.15 / 0.20.
   */
  doorGap: 0.2,
  /**
   * Gap around the knuckles (normal to their round and 45 degree faces), and the stop notch
   * floor's drop below the door's hinge face at the stop: see hingeGaps.
   */
  hingeClearance: hingeGaps(DEFAULT_HINGE_PLAY).hingeClearance,
  /** Axial gap between knuckle end faces (vertical walls): see hingeGaps. */
  knuckleGap: hingeGaps(DEFAULT_HINGE_PLAY).knuckleGap,
  /** Odd: plate knuckles at both ends, door knuckles between. */
  knuckleCount: 5,
  /** Length along the hinge of the stop span at each end. */
  stopLength: 4,
  /** Degrees; the door's back face lands on the plate's stop face here. Short of 90 so gravity has a long closing arm. */
  stopAngle: 80,
  /** Least horizontal offset (mm) of an open door's centre of mass from its axis, closing side: beats hinge friction. */
  minClosingArm: 1,
  /** Least height of the stop face the door's back face lands on. */
  minStopFace: 0.8,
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
  /** Flat tip of each 45 degree cone (proven at 0.4). */
  coneTipRadius: 0.4,
  /**
   * How far the cone reaches into its socket past the door knuckle face (radially, = axially
   * at 45 degrees). The door hangs on the flank from the tip out to here, so the shorter it
   * is, the smaller the radius its friction acts at (mean coneTipRadius + coneEngagement / 2).
   */
  coneEngagement: 0.35,
  /**
   * Gap between a cone and its socket, normal to the 45 degree flank: the door hangs on the
   * flank with coneClearance * sqrt 2 of radial play (see hingeGaps), which also stacks in z.
   */
  coneClearance: hingeGaps(DEFAULT_HINGE_PLAY).coneClearance,
  /**
   * Axial gap between each flat cone tip and its socket floor (vertical walls): the door's
   * axial play each way. Held at the 0.20 strip's 0.15: the door's weight puts no load
   * along the axis, and more play let earlier test doors slide side to side. Under doorGap,
   * so the door ends never reach the recess end walls.
   */
  coneTipGap: 0.15,
  /** Least radial gap between a door hanging on its cones and any other plate face over the swing (mm). */
  bearingMargin: BEARING_MARGIN,
  /** Thinnest door-knuckle wall around a socket; sets the door knuckle radius. */
  socketWall: 1,
  /** Print layer height. */
  layerHeight: 0.12,
  /**
   * Least air gap stacked in z, in layers: above 1, so at least one whole empty layer
   * whatever the layer alignment.
   */
  layerGapLayers: 1.25,
  /** 45 degree chamfer on the room-face edges of every gap, against elephant's foot. 0.15 with the 0.20 strip's seam. */
  bedChamfer: 0.15,
};

export interface ParameterDefinition {
  name: string;
  type: string;
  initial: number;
  caption: string;
}

const param = (name: keyof typeof DEFAULTS, caption: string): ParameterDefinition => ({
  name,
  type: 'number',
  initial: DEFAULTS[name],
  caption,
});

export const faceplateParameterDefinitions = (): ParameterDefinition[] => [
  param('stopAngle', 'Door stop angle (deg):'),
  param('minClosingArm', 'Gravity closing arm at the stop (mm):'),
  param('doorGap', 'Door gap (mm):'),
  param('hingeClearance', 'Knuckle clearance (mm):'),
  param('knuckleGap', 'Knuckle end gap (mm):'),
  param('coneClearance', 'Cone clearance (mm):'),
  param('coneTipGap', 'Cone tip axial gap (mm):'),
  param('bearingMargin', 'Bearing margin beyond the cones (mm):'),
  param('layerHeight', 'Layer height (mm):'),
  param('bedChamfer', 'Bed-edge chamfer (mm):'),
  param('maxSwingDepth', 'Max swing depth into box (mm):'),
];

const layerGapOf = (p: ResolvedParams): number => p.layerHeight * p.layerGapLayers;

function resolveParams(params: FaceplateParams = {}): ResolvedParams {
  const p = { ...DEFAULTS } as Record<string, unknown>;
  for (const key of Object.keys(DEFAULTS)) p[key] = params[key as keyof FaceplateParams] ?? DEFAULTS[key as keyof typeof DEFAULTS];
  if (params.hingeAxisHeight !== undefined) p.hingeAxisHeight = params.hingeAxisHeight;
  const r = p as ResolvedParams;
  const fail = (why: string): never => {
    throw new Error(`hinged-door faceplate: ${why}`);
  };
  const layerGap = layerGapOf(r);
  if (!(r.stopAngle > 45 && r.stopAngle <= 120)) fail('stopAngle must be in (45, 120]');
  if (r.knuckleCount < 3 || r.knuckleCount % 2 !== 1) fail('knuckleCount must be odd and >= 3');
  if (!(r.ledgeDepth > 0 && r.ledgeDepth < r.plateThickness)) fail('ledgeDepth must be inside the plate');
  if (!(r.lapThickness > 0 && r.lapThickness < r.plateThickness)) fail('lapThickness must be inside the plate');
  if (r.cornerRadius <= r.edgeChamfer) fail('cornerRadius must exceed edgeChamfer');
  if (!(r.coneTipRadius > 0 && r.coneEngagement > 0)) fail('coneTipRadius and coneEngagement must be positive');
  if (!(r.doorGap > 0 && r.hingeClearance > 0 && r.knuckleGap > 0 && r.coneTipGap > 0 && r.bearingMargin >= 0 && r.layerHeight > 0 && r.layerGapLayers >= 1)) {
    fail('gaps, layerHeight must be positive and layerGapLayers at least 1');
  }
  // Axial: the flat tip seats before the flank (axial shift coneClearance * sqrt 2), the knuckle end faces or the door ends.
  if (r.coneTipGap >= Math.min(r.coneClearance * Math.SQRT2, r.knuckleGap, r.doorGap)) {
    fail('coneTipGap must be under coneClearance * sqrt 2, knuckleGap and doorGap, so each cone tip seats axially before its flank, the knuckle end faces or the door ends meet');
  }
  // Gaps stacked in z: the 45 degree cone flanks and knuckle teardrops (clearance * sqrt 2 tall).
  if (Math.min(r.coneClearance, r.hingeClearance) * Math.SQRT2 < layerGap - 1e-9) {
    fail(`every gap stacked in z must be at least layerGap (${layerGap.toFixed(3)} mm): coneClearance and hingeClearance need ${(layerGap / Math.SQRT2).toFixed(3)}`);
  }
  if (r.ledgeDepth + layerGap >= r.plateThickness || r.lapThickness + layerGap >= r.plateThickness) fail('seats leave no door above the layer gap');
  if (r.plateThickness - r.ledgeDepth - layerGap >= r.ledgeWidth - r.doorGap + 1) fail('ledgeWidth too narrow for the 45 degree door seat');
  return r;
}

// ---------------------------------------------------------------------------------------
// 2D polygon helpers
// ---------------------------------------------------------------------------------------

/** Door-relative (u, v) half-plane: keeps points where normal . (pt - point) >= 0. */
interface HalfPlane {
  readonly point: Point2;
  readonly normal: Point2;
}

const side = (hp: HalfPlane, [u, v]: Point2): number => hp.normal[0] * (u - hp.point[0]) + hp.normal[1] * (v - hp.point[1]);

/** Polygon cut to a half-plane (Sutherland-Hodgman). */
function clip(pts: Point2[], hp: HalfPlane): Point2[] {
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

const signedArea = (pts: Point2[]): number =>
  pts.reduce((sum, [x0, y0], i) => {
    const [x1, y1] = pts[(i + 1) % pts.length]!;
    return sum + (x0 * y1 - x1 * y0);
  }, 0) / 2;

const ccw = (pts: Point2[]): Point2[] => (signedArea(pts) < 0 ? [...pts].reverse() : pts);

/** Circle as a polygon; 48 segments put vertices on every multiple of 7.5 degrees (so 45, 225, 315). */
const circlePoints = (radius: number, segments = 48, [cx, cy]: Point2 = [0, 0]): Point2[] =>
  Array.from({ length: segments }, (_, i): Point2 => {
    const t = (2 * Math.PI * i) / segments;
    return [cx + radius * Math.cos(t), cy + radius * Math.sin(t)];
  });

const cross = (o: Point2, a: Point2, b: Point2): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

/** Convex hull, counter-clockwise (monotone chain). */
function convexHull(points: Point2[]): Point2[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Point2[]): Point2[] => {
    const out: Point2[] = [];
    for (const pt of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, pt) <= 1e-12) out.pop();
      out.push(pt);
    }
    out.pop();
    return out;
  };
  return [...half(pts), ...half([...pts].reverse())];
}

/** Convex polygon grown by at least `gap` all round (each vertex swept by a 24-gon circumscribing the gap circle). */
const grown = (pts: Point2[], gap: number): Point2[] =>
  convexHull(pts.flatMap((pt) => circlePoints(gap / Math.cos(Math.PI / 24), 24, pt)));

/** Rotate about the origin (door-relative frame), counter-clockwise = opening. */
const rotate = ([u, v]: Point2, angle: number): Point2 => [u * Math.cos(angle) - v * Math.sin(angle), u * Math.sin(angle) + v * Math.cos(angle)];

/** Outlines of a 2D boolean result, counter-clockwise. */
const outlines = (geometry: Geom2): Point2[][] => geom2.toOutlines(geometry).map((pts) => ccw(pts.map(([x, y]): Point2 => [x, y])));

const shape = (pieces: Point2[][]): Geom2 => union(pieces.map((points) => polygon({ points })));

// ---------------------------------------------------------------------------------------
// Hinge cross-sections (door-relative u, v; the same for both doors)
// ---------------------------------------------------------------------------------------

/** Print-in-place cone joint (distances along the axis from the plate knuckle face). */
interface ConeJoint {
  readonly baseRadius: number;
  readonly tipRadius: number;
  /** Cone length, base to tip (45 degree flank). */
  readonly length: number;
  /** Normal to the flank; the radial play is clearance * sqrt 2. */
  readonly clearance: number;
  /** Axial gap from the flat tip to the socket floor. */
  readonly tipGap: number;
  /** Socket radius where the socket meets the door knuckle face. */
  readonly mouthRadius: number;
}

/** How far a cone reaches back into its plate knuckle, so the two fuse into one body. */
const CONE_ROOT = 0.2;
/** Plate knuckle radius beyond the cone root, so the cone root never grazes the knuckle surface. */
const PLATE_KNUCKLE_RIM = 0.1;

interface HingeSections {
  /** Axis height above the room face, and depth below the plate back. */
  readonly height: number;
  readonly depth: number;
  readonly cone: ConeJoint;
  readonly doorKnuckleRadius: number;
  readonly plateKnuckleRadius: number;
  /** Door knuckle (disc with a 45 degree teardrop under it), and it grown by hingeClearance (cut from the plate). */
  readonly doorKnuckle: Point2[];
  readonly doorKnuckleCut: Point2[];
  /** Plate knuckle (disc with a 45 degree teardrop into the plate), and it grown by hingeClearance (cut from the door). */
  readonly plateKnuckle: Point2[];
  readonly plateKnuckleCut: Point2[];
  /**
   * Cut from the plate along the whole hinge: where the door's back edge swings, from the
   * door's hinge face at the stop (lowered by hingeClearance) to the stop face, the door's
   * back face at the stop angle, which the door lands on.
   */
  readonly notch: Point2[];
  /** Plate edge below the axis, and room face / plate back (v). */
  readonly plateEdge: number;
  readonly bed: number;
  readonly back: number;
}

function coneJointOf(p: ResolvedParams): ConeJoint {
  const baseRadius = p.coneTipRadius + p.knuckleGap + p.coneEngagement;
  return {
    baseRadius,
    tipRadius: p.coneTipRadius,
    length: baseRadius - p.coneTipRadius,
    clearance: p.coneClearance,
    tipGap: p.coneTipGap,
    mouthRadius: baseRadius - p.knuckleGap + p.coneClearance * Math.SQRT2,
  };
}

/** Least axis height that keeps both knuckle teardrops (and their cuts) above the room face, two layers clear. */
function straightHingeLineHeight(p: ResolvedParams): number {
  const cone = coneJointOf(p);
  const rd = cone.mouthRadius + p.socketWall;
  const rp = cone.baseRadius + CONE_ROOT + PLATE_KNUCKLE_RIM;
  const skin = 2 * p.layerHeight;
  // Plate cut under the door knuckle meets the plate edge (u = -doorGap) at v = doorGap - (rd + c) sqrt 2;
  // the door's cut under the plate knuckle meets the door's hinge face (u = 0) at v = -(rp + c) sqrt 2.
  return Math.max((rd + p.hingeClearance) * Math.SQRT2 - p.doorGap, (rp + p.hingeClearance) * Math.SQRT2) + skin;
}

function hingeSections(p: ResolvedParams, height: number): HingeSections {
  const cone = coneJointOf(p);
  const c = p.hingeClearance;
  const g = p.doorGap;
  const T = p.plateThickness;
  const b = T - height;
  const theta = (p.stopAngle * Math.PI) / 180;
  const rd = cone.mouthRadius + p.socketWall;
  const rp = cone.baseRadius + CONE_ROOT + PLATE_KNUCKLE_RIM;
  const aboveBed: HalfPlane = { point: [0, -height], normal: [0, 1] };
  // Door knuckle: disc plus the 45 degree teardrop down to the door's hinge face (u = 0).
  const doorKnuckle = clip(convexHull([...circlePoints(rd), [0, -rd * Math.SQRT2]]), aboveBed);
  // Plate knuckle: disc plus the 45 degree teardrop down-outboard, carried 1 mm on into the plate.
  const tail: Point2 = [-g - 1, -rp * Math.SQRT2 - g - 1];
  const plateKnuckle = clip(convexHull([...circlePoints(rp), tail]), aboveBed);
  // Stop notch: outboard of the hinge face, above the hinge face's stop position (less c),
  // inside the stop face (the door's back face at the stop angle).
  const big = 4 * (T + rd + 10);
  const square: Point2[] = [[-big, -big], [big, -big], [big, big], [-big, big]];
  const notch = [
    { point: [0, 0], normal: [-1, 0] },
    { point: [-c * Math.cos(theta), -c * Math.sin(theta)], normal: [Math.cos(theta), Math.sin(theta)] },
    { point: [-b * Math.sin(theta), b * Math.cos(theta)], normal: [Math.sin(theta), -Math.cos(theta)] },
    { point: [0, b + 1], normal: [0, -1] },
  ].reduce<Point2[]>((pts, hp) => clip(pts, hp as HalfPlane), square);
  return {
    height,
    depth: b,
    cone,
    doorKnuckleRadius: rd,
    plateKnuckleRadius: rp,
    doorKnuckle,
    doorKnuckleCut: grown(doorKnuckle, c),
    plateKnuckle,
    plateKnuckleCut: grown(plateKnuckle, c),
    notch,
    plateEdge: -g,
    bed: -height,
    back: b,
  };
}

/** Hinge-zone plate block, door-relative: everything outboard of the plate edge, room face to plate back. */
const plateBlock = (h: HingeSections): Point2[] => {
  const far = h.plateEdge - 30;
  return [[far, h.bed], [h.plateEdge, h.bed], [h.plateEdge, h.back], [far, h.back]];
};

/** Hinge spans, and 'end': the door's end over its ledge (face layer notched off, the ledge under it). */
type SpanKind = 'stop' | 'door' | 'plate' | 'end';

/** Door-relative cross-sections of door and plate over each kind of span along the hinge (closed, as printed). */
function spanSections(h: HingeSections, doorBody: Point2[], kind: SpanKind, seat: number, ledgeTop: number): { door: Point2[][]; plate: Point2[][] } {
  const block = subtract(polygon({ points: plateBlock(h) }), polygon({ points: h.notch }));
  const body = polygon({ points: doorBody });
  if (kind === 'stop') return { door: [doorBody], plate: outlines(block) };
  if (kind === 'end') {
    const far = 100;
    const ledge = polygon({ points: [[h.plateEdge, h.bed], [far, h.bed], [far, ledgeTop], [h.plateEdge, ledgeTop]] });
    return { door: [clip(doorBody, { point: [0, seat], normal: [0, 1] })], plate: outlines(union(block, ledge)) };
  }
  if (kind === 'door') return { door: [doorBody, h.doorKnuckle], plate: outlines(subtract(block, polygon({ points: h.doorKnuckleCut }))) };
  return { door: outlines(subtract(body, polygon({ points: h.plateKnuckleCut }))), plate: outlines(union(block, polygon({ points: h.plateKnuckle }))) };
}

// ---------------------------------------------------------------------------------------
// Doors and layout
// ---------------------------------------------------------------------------------------

/** One door: its hinge side (+1 hinged at -s, -1 hinged at +s), axis and closed sections, local (s, z). */
interface Door {
  readonly side: 1 | -1;
  readonly axis: Point2;
  readonly body: Point2[];
  readonly knuckle: Point2[];
  readonly knuckleCut: Point2[];
  readonly frameKnuckle: Point2[];
  readonly frameKnuckleCut: Point2[];
  readonly notch: Point2[];
}

/** What fixed a dimension, for the summary. */
type Binding = string;

/** Everything derived from the gang and params, in the local frame. */
interface Layout {
  readonly p: ResolvedParams;
  readonly gang: GangSpec;
  readonly theta: number;
  readonly hinge: HingeSections;
  /** Room-side opening edges across the seam (s), door A's side then door B's; the seam is at s = 0. */
  readonly opening: Point2;
  /** Room-side opening half-length along the hinges (a). */
  readonly halfLength: number;
  /** Half-length of the back recess the door flanges sit in (ledges at the ends). */
  readonly halfRecess: number;
  /** Across-seam limit for anything above the plate back. */
  readonly acrossLimit: number;
  /** Furthest any hinge part reaches outboard of its axis above the plate back, over the swing. */
  readonly outboardReach: number;
  readonly doors: readonly [Door, Door];
  readonly binding: { readonly axisHeight: Binding; readonly doorA: Binding; readonly doorB: Binding };
}

/** Door-relative (u toward the seam, v up from the axis) to local (s, z). */
const place = (pts: Point2[], axis: Point2, side: 1 | -1): Point2[] =>
  ccw(pts.map(([u, v]): Point2 => [axis[0] + side * u, axis[1] + v]));

/** Local (s, z) to door-relative (u, v). */
const toDoorFrame = (pts: Point2[], door: Door): Point2[] =>
  ccw(pts.map(([s, z]): Point2 => [door.side * (s - door.axis[0]), z - door.axis[1]]));

/** Point after the door swings open by `angle` about its axis. */
function swing(pt: Point2, door: Door, angle: number): Point2 {
  const [u, v] = rotate([door.side * (pt[0] - door.axis[0]), pt[1] - door.axis[1]], angle);
  return [door.axis[0] + door.side * u, door.axis[1] + v];
}

/**
 * Door cross-sections, hinge axes at s = -axisA and s = +axisB, height axisZ. The seam faces
 * are arcs about door B's axis, so B swings out of the half-lap without rubbing: the visible
 * seam sits at s = 0, the hidden step at s = -lapWidth, each with a radial gap of doorGap.
 * Door B's overhang is a 45 degree chamfer starting layerGap above door A's step.
 */
function buildDoors(p: ResolvedParams, h: HingeSections, [sA, axisS]: Point2): [Door, Door] {
  const T = p.plateThickness;
  const lap = p.lapThickness;
  const g = p.doorGap;
  const axisZ = h.height;
  const rho1 = Math.hypot(axisS, axisZ);
  const rho2 = Math.hypot(axisS + p.lapWidth, axisZ - lap);
  const arc = (rho: number, z0: number, z1: number, steps = 8): Point2[] =>
    Array.from({ length: steps + 1 }, (_, i): Point2 => {
      const z = z0 + ((z1 - z0) * i) / steps;
      return [axisS - Math.sqrt(rho * rho - (axisZ - z) ** 2), z];
    });
  const bodyA: Point2[] = [[-sA, 0], ...arc(rho1 + g / 2, 0, lap), ...arc(rho2 + g / 2, lap, T), [-sA, T]];
  const seat = arc(rho1 - g / 2, lap + layerGapOf(p), 0);
  const [sSeat, zSeat] = seat[0]!;
  const bodyB: Point2[] = [[axisS, 0], [axisS, T], [sSeat - (T - zSeat), T], ...seat];
  const door = (doorSide: 1 | -1, axis: Point2, body: Point2[]): Door => ({
    side: doorSide,
    axis,
    body: ccw(body),
    knuckle: place(h.doorKnuckle, axis, doorSide),
    knuckleCut: place(h.doorKnuckleCut, axis, doorSide),
    frameKnuckle: place(h.plateKnuckle, axis, doorSide),
    frameKnuckleCut: place(h.plateKnuckleCut, axis, doorSide),
    notch: place(h.notch, axis, doorSide),
  });
  return [door(1, [-sA, axisZ], bodyA), door(-1, [axisS, axisZ], bodyB)];
}

/** Every cross-section piece that moves with a door: body and knuckle. */
const doorPieces = (door: Door): Point2[][] => [door.body, door.knuckle];

const movedPieces = (door: Door, angle: number): Point2[][] => doorPieces(door).map((pts) => pts.map((pt) => swing(pt, door, angle)));

/**
 * Door angles from closed to `theta` (both ends), every 0.1 degree: the one grid that the
 * layout solve (swing depth, outboard reach) and verifySwing's footprint and depth checks
 * all sample, so the check never meets an angle the solve skipped. A polygon corner peaks
 * between samples by under ~1e-6 mm.
 */
function swingAngles(theta: number): number[] {
  const steps = Math.ceil((theta * 1800) / Math.PI - 1e-9);
  return Array.from({ length: steps + 1 }, (_, k) => (theta * k) / steps);
}

/**
 * The part of a section at or above a level (v door-relative, or z local): the points where
 * its edges cross the level included, so what it reaches changes continuously as a corner
 * swings through the level (a corner-only test jumps when the corner crosses).
 */
const aboveLevel = (pts: Point2[], level: number): Point2[] => clip(pts, { point: [0, level], normal: [0, 1] });

/** Highest point of a door anywhere in its swing. */
function maxSweepZ(door: Door, theta: number): number {
  let top = -Infinity;
  for (const angle of swingAngles(theta)) {
    for (const pt of movedPieces(door, angle).flat()) top = Math.max(top, pt[1]);
  }
  return top;
}

/** How far outboard of the axis any hinge part reaches above the plate back, over the swing (door-relative). */
function outboardReachOf(h: HingeSections, theta: number): number {
  // The door body near the hinge (its far end rises away from the plate) and the door knuckle.
  const moving = [[[0, h.bed], [3 * (h.height + h.depth), h.bed], [3 * (h.height + h.depth), h.back], [0, h.back]] as Point2[], h.doorKnuckle];
  let reach = 0;
  const visit = (pts: Point2[]): void => {
    for (const [u] of aboveLevel(pts, h.back)) reach = Math.max(reach, -u);
  };
  for (const angle of swingAngles(theta)) moving.forEach((pts) => visit(pts.map((pt) => rotate(pt, angle))));
  visit(h.plateKnuckle);
  return reach;
}

/** Hinge axes and the rest of the layout for a given axis height (no verification). */
function layoutAt(gang: GangSpec, p: ResolvedParams, height: number, axisHeightBinding: Binding): Layout {
  const theta = (p.stopAngle * Math.PI) / 180;
  const hinge = hingeSections(p, height);
  const reach = outboardReachOf(hinge, theta);

  const alongHinge = gang.hingeAxis === 'y';
  const acrossHalf = (alongHinge ? gang.boxInteriorWidth : gang.boxInteriorHeight) / 2;
  const alongHalf = (alongHinge ? gang.boxInteriorHeight : gang.boxInteriorWidth) / 2;
  const screws = gang.screwPositions.map(([x, y]): Point2 => (alongHinge ? [x, y] : [-y, x]));
  const acrossLimit = acrossHalf - p.boxMargin;

  // Hinge axes (distance from the seam at s = 0, door A then B) as far out as the box
  // allows, then each pulled in just until its own open door fits the depth.
  let axes: Point2 = [acrossLimit - reach, acrossLimit - reach];
  const bindings: [Binding, Binding] = ['box interior', 'box interior'];
  let doors = buildDoors(p, hinge, axes);
  for (let i = 0; i < 50; i += 1) {
    const excess = doors.map((d) => maxSweepZ(d, theta) - p.plateThickness - p.maxSwingDepth);
    if (excess.every((e) => e <= 0)) break;
    axes = axes.map((s, k) => {
      if (excess[k]! <= 0) return s;
      bindings[k] = 'swing depth';
      return s - excess[k]! - 1e-3;
    }) as Point2;
    doors = buildDoors(p, hinge, axes);
  }
  // A screw boss beside the opening (clear of the nearer-in door's sweep) also caps how far
  // out the other door goes, rather than shortening the opening along the hinges.
  const bossInner = (s: number): number => Math.abs(s) - p.screwBossClearance - p.boxMargin;
  const beside = screws.map(([s]) => bossInner(s)).filter((limit) => limit >= Math.min(...axes) + reach);
  const cap = Math.min(acrossLimit, ...beside) - reach;
  if (axes.some((s) => s > cap)) {
    axes = axes.map((s, k) => {
      if (s <= cap) return s;
      bindings[k] = cap < acrossLimit - reach - 1e-9 ? 'screw boss' : bindings[k]!;
      return cap;
    }) as Point2;
    doors = buildDoors(p, hinge, axes);
  }
  if (!(Math.min(...axes) >= p.lapWidth + hinge.doorKnuckleRadius + 1)) {
    throw new Error(`hinged-door faceplate: the box (${bindings.join(', ')}) leaves no room for the doors`);
  }

  // Along the hinges: inside the box, and short of any screw boss the swept doors would reach.
  const sweptAcross = Math.max(...axes) + reach;
  const bossLimits = screws
    .filter(([s]) => bossInner(s) < sweptAcross - 1e-9)
    .map(([, a]) => Math.abs(a) - p.screwBossClearance - p.boxMargin);
  const halfRecess = Math.min(alongHalf - p.boxMargin, ...bossLimits);

  return {
    p,
    gang,
    theta,
    hinge,
    opening: [-axes[0] - p.doorGap, axes[1] + p.doorGap],
    halfLength: halfRecess - p.ledgeWidth,
    halfRecess,
    acrossLimit,
    outboardReach: reach,
    doors,
    binding: { axisHeight: axisHeightBinding, doorA: bindings[0], doorB: bindings[1] },
  };
}

/** A section piece with its extruded length along the hinge (negative: removed). */
interface MassPiece {
  readonly section: Geom2;
  readonly length: number;
}

/**
 * A door's centre of mass (local s, z): its body over the door length, less the face layer
 * notched off over the end ledges, plus its knuckles, less the cuts round the plate
 * knuckles. Cones and sockets are under 0.1% of the mass and left out.
 */
function centreOfMass(layout: Layout, door: Door): Point2 {
  const { p } = layout;
  const body = polygon({ points: door.body });
  const halfDoor = layout.halfRecess - p.doorGap;
  const spans = knuckleSpans(layout);
  const total = (onFrame: boolean, extra: number): number =>
    spans.filter((k) => k.onFrame === onFrame).reduce((sum, k) => sum + k.length + extra, 0);
  const seat = p.ledgeDepth + layerGapOf(p);
  const faceLayer = polygon({ points: [[-1e3, -1], [1e3, -1], [1e3, seat], [-1e3, seat]] });
  const pieces: MassPiece[] = [
    { section: body, length: 2 * halfDoor },
    { section: intersect(body, faceLayer), length: -2 * (halfDoor - (layout.halfLength - p.doorGap)) },
    { section: subtract(polygon({ points: door.knuckle }), body), length: total(false, 0) },
    { section: intersect(polygon({ points: door.frameKnuckleCut }), body), length: -total(true, 2 * p.knuckleGap) },
  ];
  let mass = 0;
  let s = 0;
  let z = 0;
  for (const { section, length } of pieces) {
    const area = measureArea(section);
    if (area <= 0) continue;
    const [cs, cz] = measureCenterOfMass(section) as unknown as [number, number];
    mass += area * length;
    s += cs * area * length;
    z += cz * area * length;
  }
  return [s / mass, z / mass];
}

/** Closing arm at `angle`: horizontal offset (mm) of the door's centre of mass from its axis, toward the seam. */
function closingArm(door: Door, com: Point2, angle: number): number {
  return door.side * (swing(com, door, angle)[0] - door.axis[0]);
}

/**
 * The layout, with the hinge axis as low as the gravity return and a straight room-face
 * hinge line allow (the lower the axis, the less an open door stands into the opening).
 * The closing arm grows with the axis height (one for one at a 90 degree stop).
 */
function deriveLayout(gang: GangSpec, p: ResolvedParams): Layout {
  const theta = (p.stopAngle * Math.PI) / 180;
  const straight = straightHingeLineHeight(p);
  let layout: Layout;
  if (p.hingeAxisHeight !== undefined) {
    layout = layoutAt(gang, p, p.hingeAxisHeight, 'fixed (hingeAxisHeight param)');
  } else {
    let height = Math.max(straight, p.plateThickness / 2 + p.minClosingArm);
    layout = layoutAt(gang, p, height, '');
    for (let i = 0; i < 30; i += 1) {
      // Raising the axis by dh moves the arm by dh * sin(theta) (centre of mass fixed).
      const gravity = Math.max(...layout.doors.map((door) =>
        height + (p.minClosingArm - closingArm(door, centreOfMass(layout, door), theta)) / Math.sin(theta)));
      const next = Math.max(gravity, straight);
      const binding = gravity >= straight ? 'gravity return (minClosingArm)' : 'straight room-face hinge line';
      const done = Math.abs(next - height) < 1e-6;
      height = next;
      layout = layoutAt(gang, p, height, binding);
      if (done) break;
    }
  }
  verifyHinge(layout);
  verifySwing(layout);
  verifyConeJoint(layout);
  return layout;
}

// ---------------------------------------------------------------------------------------
// Construction-time checks
// ---------------------------------------------------------------------------------------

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

/** True if two polygons overlap by more than `eps` (checked by dense boundary samples). */
const overlaps = (a: Point2[], b: Point2[], eps = 1e-4): boolean =>
  densify(a).some((pt) => insideBy(pt, b, eps)) || densify(b).some((pt) => insideBy(pt, a, eps));

/**
 * Touch tolerance against sections built by JSCAD 2D booleans, which snap coordinates by
 * up to ~1e-4 mm (so a stop face can land 1e-4 mm early).
 */
const BOOLEAN_EPS = 1e-3;

const anyOverlap = (as: Point2[][], bs: Point2[][]): boolean => as.some((a) => bs.some((b) => overlaps(a, b, BOOLEAN_EPS)));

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

const piecesDistance = (as: Point2[][], bs: Point2[][]): number => Math.min(...as.flatMap((a) => bs.map((b) => polygonDistance(a, b))));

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

/** Clearance the door-vs-door sweep demands at every sampled angle; also bounds how far any point moves between samples. */
const SWEEP_TOLERANCE = 0.05;
/** Longest downward-facing run steeper than 45 degrees that prints as a bridge. */
const MAX_FLAT = 0.5;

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
 * Fails unless every downward-facing run of a printed section (z up, bed at `bed`) is
 * 45 degrees or steeper, or a flat under MAX_FLAT wide.
 */
function verifyOverhangs(name: string, pts: Point2[], bed: number): void {
  const ring = ccw(pts);
  const n = ring.length;
  const down = ring.map((a, i) => {
    const b = ring[(i + 1) % n]!;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const normalZ = len > 0 ? -(b[0] - a[0]) / len : 0; // outward normal of a CCW edge is (dy, -dx)
    const onBed = Math.abs(a[1] - bed) < BOOLEAN_EPS && Math.abs(b[1] - bed) < BOOLEAN_EPS;
    return !onBed && normalZ < -Math.SQRT1_2 - 1e-4;
  });
  if (down.every(Boolean)) throw new Error(`hinged-door faceplate print check: ${name} is all overhang`);
  const start = down.findIndex((d) => !d);
  let run: Point2[] = [];
  for (let k = 1; k <= n; k += 1) {
    const i = (start + k) % n;
    if (down[i]) {
      run.push(ring[i]!, ring[(i + 1) % n]!);
      continue;
    }
    if (run.length > 0) {
      const width = Math.max(...run.map(([u]) => u)) - Math.min(...run.map(([u]) => u));
      if (width >= MAX_FLAT) {
        throw new Error(`hinged-door faceplate print check: ${name} overhangs more than 45 degrees over ${width.toFixed(2)} mm at ${JSON.stringify(run.map(([u, v]) => [+u.toFixed(2), +v.toFixed(2)]))}`);
      }
      run = [];
    }
  }
}

/** The part of a door's body near its hinge (door-relative), which is all that can reach the plate. */
const hingeZone = (layout: Layout, door: Door): Point2[] => {
  const zone = 3 * (layout.p.plateThickness + layout.hinge.doorKnuckleRadius);
  return clip(toDoorFrame(door.body, door), { point: [zone, 0], normal: [-1, 0] });
};

/**
 * Proves the hinge, door-relative, over each kind of span: the sections print (no overhang
 * past 45 degrees), the closed door keeps the designed gap from the plate, the door swings
 * from closed to the stop without entering the plate, hanging on its cones it touches no
 * other plate face anywhere in the swing, and at the stop angle the door's back face lands
 * on the stop face and blocks any further swing.
 */
function verifyHinge(layout: Layout): void {
  const { p, theta, hinge } = layout;
  const fail = (why: string): never => {
    throw new Error(`hinged-door faceplate hinge check: ${why}`);
  };
  const stopFace = hinge.depth * Math.tan(theta / 2);
  if (stopFace < p.minStopFace - 1e-9) {
    fail(`a ${p.stopAngle} deg stop needs the hinge axis ${hinge.height.toFixed(2)} mm up (${layout.binding.axisHeight}), leaving a ${stopFace.toFixed(2)} mm stop face (minStopFace ${p.minStopFace})`);
  }
  for (const [index, door] of layout.doors.entries()) {
    const name = index === 0 ? 'door A' : 'door B';
    const arm = closingArm(door, centreOfMass(layout, door), theta);
    if (arm < p.minClosingArm - 1e-6) fail(`${name} at its ${p.stopAngle} deg stop has a closing arm of ${arm.toFixed(2)} mm, under minClosingArm ${p.minClosingArm}: gravity would not close it`);
    const zone = hingeZone(layout, door);
    const reach = Math.max(...[...zone, ...hinge.doorKnuckle].map(([u, v]) => Math.hypot(u, v)));
    const steps = Math.ceil((theta * reach) / SWEEP_TOLERANCE);
    const seat = p.ledgeDepth + layerGapOf(p) - hinge.height;
    // A door hangs on its cones by their radial play; bearingMargin more must still clear.
    const ledgeTop = p.ledgeDepth - hinge.height;
    const hang = hinge.cone.clearance * Math.SQRT2 + p.bearingMargin;
    for (const kind of ['stop', 'door', 'plate', 'end'] as const) {
      const { door: doorSection, plate } = spanSections(hinge, zone, kind, seat, ledgeTop);
      const where = kind === 'end' ? `${name} end over its ledge` : `${name} over a ${kind} span`;
      // A door end prints on its ledge, layerGap clear: its flat underside is a seat, not an overhang.
      doorSection.forEach((pts) => verifyOverhangs(where, pts, kind === 'end' ? seat : hinge.bed));
      plate.forEach((pts) => verifyOverhangs(where, pts, hinge.bed));
      const printGap = piecesDistance(doorSection, plate);
      if (printGap < Math.min(p.doorGap, p.hingeClearance, layerGapOf(p)) - BOOLEAN_EPS) fail(`${where}: only ${printGap.toFixed(3)} mm from the plate as printed`);
      for (let k = 1; k <= steps; k += 1) {
        const angle = (theta * k) / steps;
        if (anyOverlap(doorSection.map((pts) => pts.map((pt) => rotate(pt, angle))), plate)) {
          fail(`${where} hits the plate at ${((angle * 180) / Math.PI).toFixed(1)} deg`);
        }
      }
      // Hanging on its cones (dropped by their radial play, about its own axis), the door
      // must clear every other plate face by bearingMargin over the whole swing, so only the
      // cones rub. The end ledge is left out: it is the closed door's seat, which a door end
      // reaches in the last part of closing, where gravity's closing arm is longest.
      const others = kind === 'end' ? spanSections(hinge, zone, 'stop', seat, ledgeTop).plate : plate;
      for (let k = 0; k <= steps; k += 1) {
        const angle = (theta * k) / steps;
        const hanging = doorSection.map((pts) => pts.map((pt): Point2 => {
          const [u, v] = rotate(pt, angle);
          return [u, v - hang];
        }));
        if (anyOverlap(hanging, others)) {
          fail(`${where}, hanging on its cones, comes within bearingMargin (${p.bearingMargin} mm) of the plate at ${((angle * 180) / Math.PI).toFixed(1)} deg: the hinge would rub there`);
        }
      }
      if (kind === 'stop') {
        const atStop = piecesDistance(doorSection.map((pts) => pts.map((pt) => rotate(pt, theta))), plate);
        if (atStop > BOOLEAN_EPS) fail(`${where}: the back face stops ${atStop.toFixed(3)} mm short of the stop face`);
        const past = theta + Math.PI / 180;
        if (!anyOverlap(doorSection.map((pts) => pts.map((pt) => rotate(pt, past))), plate)) fail(`${where}: the stop face does not block past the stop`);
      }
    }
  }
}

/**
 * Proves the doors' swing, failing construction otherwise. From closed to the stop angle,
 * door B must not enter the closed door A, door A (body and knuckle) must clear door B
 * (body and knuckle) held at its stop, and everything above the plate back (both doors over
 * their swing, the plate knuckles) must stay inside the box footprint and the depth limit.
 * A opening under a closed B is not checked: B opens first (see the module note). The
 * door-to-plate swing is verifyHinge's.
 */
function verifySwing(layout: Layout): void {
  const { p, theta, acrossLimit, doors, gang } = layout;
  const T = p.plateThickness;
  const fail = (why: string): never => {
    throw new Error(`hinged-door faceplate swing check: ${why}`);
  };
  // Every point of a section above the plate back (edge crossings included, as the solve
  // measures it) stays inside acrossLimit. The solve samples the same angles, so the slack
  // is for rounding only.
  const inFootprint = (pts: Point2[]): boolean => aboveLevel(pts, T).every(([s]) => Math.abs(s) <= acrossLimit + 1e-6);
  const deg = (angle: number): string => ((angle * 180) / Math.PI).toFixed(1);
  doors.forEach((door) => {
    if (!inFootprint(door.frameKnuckle)) fail('a plate knuckle leaves the box footprint');
    verifyOverhangs('door body', door.body, 0);
  });
  for (const [index, door] of doors.entries()) {
    const name = index === 0 ? 'door A' : 'door B';
    for (const angle of swingAngles(theta)) {
      const pieces = movedPieces(door, angle);
      if (!pieces.every(inFootprint)) fail(`${name} leaves the box footprint at ${deg(angle)} deg`);
      if (pieces.flat().some(([, z]) => z - T > p.maxSwingDepth + 1e-6)) fail(`${name} exceeds the swing depth at ${deg(angle)} deg`);
    }
  }
  const steps = 90;
  for (let k = 1; k <= steps; k += 1) {
    const angle = (theta * k) / steps;
    if (overlaps(movedPieces(doors[1], angle)[0]!, doors[0].body)) fail(`door B hits door A at ${deg(angle)} deg`);
  }
  const hit = aHitsOpenB(layout, theta);
  if (hit !== null) fail(`door A hits door B (B at ${p.stopAngle} deg) at ${((hit * 180) / Math.PI).toFixed(1)} deg`);
  if (gang.screwPositions.length > 0 && !(layout.halfLength > 0)) fail('no opening left between the screw bosses');
}

/**
 * Proves the print-in-place joint fits, failing construction otherwise: the cone root sits
 * inside the plate knuckle, the socket keeps socketWall inside the door knuckle, a door
 * knuckle holds a socket from each end with a wall between them, and the knuckles fit
 * between the stop spans.
 */
function verifyConeJoint(layout: Layout): void {
  const { hinge, p } = layout;
  const { cone } = hinge;
  const fail = (why: string): never => {
    throw new Error(`hinged-door faceplate cone joint: ${why}`);
  };
  if (hinge.plateKnuckleRadius < cone.baseRadius + CONE_ROOT) fail('cone base does not fit the plate knuckle');
  if (hinge.doorKnuckleRadius < cone.mouthRadius + p.socketWall - 1e-9) fail('socket wall thinner than socketWall');
  const spans = knuckleSpans(layout);
  if (!(spans[0]!.length > 0)) fail('no room for the knuckles between the stop spans');
  const socketDepth = cone.length + cone.tipGap - p.knuckleGap;
  if (spans[1]!.length < 2 * socketDepth + p.socketWall) fail('door knuckles too short for a socket at each end');
}

// ---------------------------------------------------------------------------------------
// Summary
// ---------------------------------------------------------------------------------------

/** Measured layout numbers, for previews and reports (mm and degrees). */
export interface FaceplateLayoutSummary {
  readonly openingAcross: number;
  readonly openingAlong: number;
  readonly recessAlong: number;
  readonly doorAWidth: number;
  readonly doorBWidth: number;
  readonly hingeAxisAFromCentre: number;
  readonly hingeAxisBFromCentre: number;
  readonly hingeAxisHeight: number;
  readonly stopAngle: number;
  readonly stopFace: number;
  /** Horizontal offset of each open door's centre of mass from its axis, closing side, at the stop. */
  readonly closingArmA: number;
  readonly closingArmB: number;
  /** Degrees past the stop at which gravity would stop closing each door. */
  readonly closingAngleMarginA: number;
  readonly closingAngleMarginB: number;
  /**
   * Clear passage with both doors at their stops: the widest gap across the seam that a
   * straight line perpendicular to the plate passes through anywhere along the whole
   * opening length, clear of the plate, its knuckles and both doors.
   */
  readonly clearPassage: number;
  /** The clear rectangle through the open plate: clearPassage across by openingAlong along the hinges. */
  readonly clearRectangle: readonly [number, number];
  readonly minBAngleForA: number;
  readonly swingDepthAbovePlateBack: number;
  readonly outboardReach: number;
  readonly doorKnuckleRadius: number;
  readonly plateKnuckleRadius: number;
  readonly coneBaseRadius: number;
  readonly knuckleLength: number;
  readonly layerGap: number;
  readonly binding: Layout['binding'];
}

/** Clear passage (see FaceplateLayoutSummary) from the sections at the stop. */
function clearPassage(layout: Layout): number {
  const [a, b] = layout.doors;
  const extent = (door: Door, pick: (values: number[]) => number): number => pick([
    ...movedPieces(door, layout.theta).flat().map(([s]) => s),
    ...door.frameKnuckle.map(([s]) => s),
    door.axis[0] - door.side * layout.p.doorGap,
  ]);
  return extent(b, (v) => Math.min(...v)) - extent(a, (v) => Math.max(...v));
}

/** Hinge axis height a gang solves to (for test pieces that must match it). */
export function solvedHingeAxisHeight(gang: GangSpec, params: FaceplateParams = {}): number {
  return deriveLayout(gang, resolveParams(params)).hinge.height;
}

export function faceplateLayoutSummary(gang: GangSpec, params: FaceplateParams = {}): FaceplateLayoutSummary {
  const layout = deriveLayout(gang, resolveParams(params));
  const { p, theta, hinge } = layout;
  const [a, b] = layout.doors;
  const width = (pts: Point2[]): number => Math.max(...pts.map(([s]) => s)) - Math.min(...pts.map(([s]) => s));
  const arms = layout.doors.map((door) => {
    const com = centreOfMass(layout, door);
    const arm = closingArm(door, com, theta);
    // Arm is zero where the centre of mass passes over the axis.
    const u = door.side * (com[0] - door.axis[0]);
    const v = com[1] - door.axis[1];
    const critical = Math.PI / 2 - Math.atan2(v, u);
    return { arm, margin: ((critical - theta) * 180) / Math.PI };
  });
  const passage = clearPassage(layout);
  return {
    openingAcross: layout.opening[1] - layout.opening[0],
    openingAlong: 2 * layout.halfLength,
    recessAlong: 2 * layout.halfRecess,
    doorAWidth: width(a.body),
    doorBWidth: width(b.body),
    hingeAxisAFromCentre: a.axis[0],
    hingeAxisBFromCentre: b.axis[0],
    hingeAxisHeight: hinge.height,
    stopAngle: p.stopAngle,
    stopFace: hinge.depth * Math.tan(theta / 2),
    closingArmA: arms[0]!.arm,
    closingArmB: arms[1]!.arm,
    closingAngleMarginA: arms[0]!.margin,
    closingAngleMarginB: arms[1]!.margin,
    clearPassage: passage,
    clearRectangle: [passage, 2 * layout.halfLength],
    minBAngleForA: minBAngleForA(layout),
    swingDepthAbovePlateBack: Math.max(maxSweepZ(a, theta), maxSweepZ(b, theta)) - p.plateThickness,
    outboardReach: layout.outboardReach,
    doorKnuckleRadius: hinge.doorKnuckleRadius,
    plateKnuckleRadius: hinge.plateKnuckleRadius,
    coneBaseRadius: hinge.cone.baseRadius,
    knuckleLength: knuckleSpans(layout)[0]!.length,
    layerGap: layerGapOf(p),
    binding: layout.binding,
  };
}

// ---------------------------------------------------------------------------------------
// 3D geometry
// ---------------------------------------------------------------------------------------

/** Extrude an (s, z) cross-section along a, over [a0, a1]. */
const prism = (section: Geom2, a0: number, a1: number): Geom3 =>
  translate([0, a1, 0], rotateX(Math.PI / 2, extrudeLinear({ height: a1 - a0 }, section)));

interface KnuckleSpan {
  readonly a0: number;
  readonly length: number;
  readonly onFrame: boolean;
}

/** Knuckles alternate plate/door between the two end stop spans, plate knuckles at both ends. */
function knuckleSpans(layout: Layout): KnuckleSpan[] {
  const { knuckleCount: n, knuckleGap: c, doorGap, stopLength } = layout.p;
  const span = 2 * (layout.halfLength - doorGap - stopLength);
  const length = (span - (n - 1) * c) / n;
  return Array.from({ length: n }, (_, i) => ({ a0: -span / 2 + i * (length + c), length, onFrame: i % 2 === 0 }));
}

/** Prisms of a section over the plate or door knuckle spans, each grown by `extra` at both ends. */
function overSpans(layout: Layout, section: Point2[], onFrame: boolean, extra = 0): Geom3[] {
  const geometry = polygon({ points: section });
  return knuckleSpans(layout)
    .filter((k) => k.onFrame === onFrame)
    .map((k) => prism(geometry, k.a0 - extra, k.a0 + k.length + extra));
}

/** Frustum on a hinge axis (local frame) from (a0, radius r0) to (a1, radius r1). */
function frustumOnAxis(axis: Point2, a0: number, r0: number, a1: number, r1: number): Geom3 {
  const height = Math.abs(a1 - a0);
  const frustum = cylinderElliptic({ height, startRadius: [r0, r0], endRadius: [r1, r1], center: [0, 0, height / 2], segments: 48 });
  return translate([axis[0], a0, axis[1]], rotateX(a1 > a0 ? -Math.PI / 2 : Math.PI / 2, frustum));
}

/**
 * Print-in-place joint on one hinge: a cone out of each plate knuckle face that meets a
 * door knuckle, and the matching socket in that door knuckle (socket = cone grown by the
 * clearance normal to its flank and coneTipGap past its tip, starting at the plate knuckle
 * face so it cuts cleanly).
 */
function coneJoint(layout: Layout, axis: Point2): { cones: Geom3[]; sockets: Geom3[] } {
  const { cone } = layout.hinge;
  const kg = layout.p.knuckleGap;
  const grow = cone.clearance * Math.SQRT2;
  // Each door knuckle end; the plate knuckle face is knuckleGap beyond it, the cone points back in.
  const ends = knuckleSpans(layout)
    .filter((k) => !k.onFrame)
    .flatMap((k) => [{ face: k.a0 - kg, dir: 1 }, { face: k.a0 + k.length + kg, dir: -1 }]);
  return {
    cones: ends.map(({ face, dir }) =>
      frustumOnAxis(axis, face - dir * CONE_ROOT, cone.baseRadius + CONE_ROOT, face + dir * cone.length, cone.tipRadius)),
    sockets: ends.map(({ face, dir }) =>
      frustumOnAxis(axis, face, cone.baseRadius + grow, face + dir * (cone.length + cone.tipGap), cone.tipRadius + grow - cone.tipGap)),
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

/**
 * What the plate loses along one hinge (local frame): the stop notch over the whole door
 * length, and round each door knuckle (and knuckleGap past its ends) the knuckle cut too.
 * Built as end-to-end prisms, each of one 2D section that already holds every corner where
 * the notch meets the knuckle cut, so the cut faces meet edge to edge (no T-junctions).
 */
function hingeCut(layout: Layout, door: Door): Geom3[] {
  const kg = layout.p.knuckleGap;
  const notch = polygon({ points: door.notch });
  const withKnuckle = union(notch, polygon({ points: door.knuckleCut }));
  const breaks = knuckleSpans(layout)
    .filter((k) => !k.onFrame)
    .map((k): Point2 => [k.a0 - kg, k.a0 + k.length + kg]);
  const pieces: Geom3[] = [];
  let at = -layout.halfRecess;
  for (const [a0, a1] of breaks) {
    pieces.push(prism(notch, at, a0), prism(withKnuckle, a0, a1));
    at = a1;
  }
  pieces.push(prism(notch, at, layout.halfRecess));
  return pieces;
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
  const e = p.bedChamfer;
  const rim = e > 0
    ? [hull(
        cuboid({ size: [open + 2 * (e + 1), 2 * (layout.halfLength + e + 1), 1e-3], center: [mid, 0, -1] }),
        cuboid({ size: [open, 2 * layout.halfLength, 1e-3], center: [mid, 0, e] }),
      )]
    : [];
  const hingeCuts = layout.doors.flatMap((door) => hingeCut(layout, door));
  const frameKnuckles = layout.doors.flatMap((door) => [...overSpans(layout, door.frameKnuckle, true), ...coneJoint(layout, door.axis).cones]);

  // Triangulated first: the cut leaves faces not quite planar, which can make the union below
  // drop a knuckle face or leave T-junctions too far off their edges to weld.
  const cut = subtract(slab, toWorld(gang, union(opening, recess, ...rim, ...hingeCuts)), ...gang.screwPositions.map((pt) => countersink(p, pt)));
  return weldTJunctions(union(triangulated(cut), toWorld(gang, union(frameKnuckles))));
}

/**
 * Cut that lifts a door end off its ledge (local frame, end `sign`): the door underside
 * sits layerGap above the ledge out to the ledge's inner edge, then rises at 45 degrees.
 */
function ledgeNotch(layout: Layout, sign: 1 | -1, halfDoor: number): Geom3 {
  const { p } = layout;
  const width = 4 * layout.acrossLimit;
  const top = p.plateThickness + 1;
  const seat = p.ledgeDepth + layerGapOf(p);
  const hl = layout.halfLength;
  const az: Point2[] = [[hl - p.doorGap, -1], [halfDoor + 1, -1], [halfDoor + 1, top], [hl + (top - seat), top], [hl, seat], [hl - p.doorGap, seat]];
  const section = polygon({ points: ccw(az.map(([a, z]): Point2 => [sign * a, z])) });
  // Extruded along s: (a, z, e) -> (e, a, z).
  return translate([-width / 2, 0, 0], rotateZ(Math.PI / 2, rotateX(Math.PI / 2, extrudeLinear({ height: width }, section))));
}

/** One door, local frame, closed: body cut round the plate knuckles and over the end ledges, its knuckles and sockets. */
function doorLocal(layout: Layout, door: Door): Geom3 {
  const { p } = layout;
  const halfDoor = layout.halfRecess - p.doorGap;
  const notches = ([-1, 1] as const).map((sign) => ledgeNotch(layout, sign, halfDoor));
  const body = subtract(prism(polygon({ points: door.body }), -halfDoor, halfDoor), ...notches, ...overSpans(layout, door.frameKnuckleCut, true, p.knuckleGap));
  const solid = subtract(union(body, ...overSpans(layout, door.knuckle, false)), ...coneJoint(layout, door.axis).sockets);
  const e = p.bedChamfer;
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

/** Print layout: the plate with both doors closed in it, face down on z = 0, one print of three separate bodies. */
export function faceplatePrintLayout(gang: GangSpec, params: FaceplateParams = {}): Geom3[] {
  const { plate: plateGeom, doors } = parts(gang, params);
  return [plateGeom, ...doors.map((door) => weldTJunctions(toWorld(gang, door)))];
}

/** Installed view (room face at z = 0, box above), doors swung open by `openAngle` degrees (default: to the stop). */
export function faceplateAssembly(gang: GangSpec, params: FaceplateParams = {}, openAngle?: number): Geom3[] {
  const { layout, plate: plateGeom, doors } = parts(gang, params);
  const angle = ((openAngle ?? layout.p.stopAngle) * Math.PI) / 180;
  return [plateGeom, ...doors.map((geom, i) => toWorld(gang, swungOpen(layout.doors[i]!, geom, angle)))];
}

/** A model file's exports for one gang; `fixed` params win over viewer params. */
export function faceplateModel(gang: GangSpec, fixed: FaceplateParams = {}) {
  return {
    getParameterDefinitions: (): ParameterDefinition[] => faceplateParameterDefinitions(),
    assembled: (params: FaceplateParams = {}, openAngle?: number): Geom3[] => faceplateAssembly(gang, { ...params, ...fixed }, openAngle),
    main: (params: FaceplateParams = {}): Geom3[] => faceplatePrintLayout(gang, { ...params, ...fixed }),
  };
}
