/**
 * Model entry: tolerance test for the print-in-place faceplate hinge, seam and open passage.
 * Three small strips, each the real faceplate geometry (src/faceplate/hinged-door-faceplate.ts)
 * on a box as wide as the 1-gang's across the seam, with the 1-gang's hinge axis height,
 * so the doors, hinges, seam, stop and the clear passage when open are the 1-gang's at
 * that stop angle; only short along the hinges, with no screws: two short doors meeting at
 * the half-lap, resting on the end ledges, each on a plate-door-plate hinge with a stop
 * span at each end.
 *
 * Tuned for a Bambu Lab P2S at 0.12 mm layers (layer air gap 0.15 mm). The seam is the
 * faceplate's (door gap 0.20, bed chamfer 0.15) and so is the hinge: the faceplate's hinge
 * play (DEFAULT_HINGE_PLAY, 0.30: cone clearance 0.212, knuckle clearance and end gap 0.38,
 * cone tip gap 0.15). The strips step only the stop angle, how far a door opens before its
 * back face lands on the stop: the lower the stop, the further the open door's centre of
 * mass sits on the closing side of its axis, so the harder gravity pulls it closed, but the
 * narrower the clear passage and the smaller the stop face. Each strip is labelled on its
 * plate back with its stop angle in degrees (80, 75, 70; none reuses an earlier strip's
 * label: 10 / 15 / 20 / 18 / 21 / 25 / 24 / 30 / 36):
 *
 *   label  stop angle
 *   80     80 deg
 *   75     75 deg    the faceplate default
 *   70     70 deg
 *
 * Each strip's hinge axis sits at the height the 1-gang solves to at that stop angle, so
 * its stop face and closing arm are the 1-gang's. Owner, 2026-11-26: "The doors shouldn't
 * open to 90 degrees. Cap it lower so the doors still fall under gravity". Print it as is,
 * face down; check that each door breaks free, swings up to its stop and falls closed on
 * its own. The highest stop that still falls closed sets the faceplate's stopAngle.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { triangulated, weldTJunctions } from '../core/index.js';
import {
  DEFAULT_HINGE_PLAY,
  ONE_GANG,
  faceplateLayoutSummary,
  hingeGaps,
  faceplatePrintLayout,
  solvedHingeAxisHeight,
  type FaceplateParams,
  type GangSpec,
} from '../faceplate/hinged-door-faceplate.js';

const { union } = modeling.booleans;
const { extrudeLinear } = modeling.extrusions;
const { measureBoundingBox } = modeling.measurements;
const { rectangle } = modeling.primitives;
const { translate } = modeling.transforms;

/**
 * The 1-gang's across-seam box width (so the 1-gang's doors and hinge axes), 4 mm of plate
 * either side of it, and a short box along the hinges with room for a label past one end.
 */
const TEST_STRIP: GangSpec = {
  plateWidth: ONE_GANG.boxInteriorWidth + 8,
  plateHeight: 50,
  boxInteriorWidth: ONE_GANG.boxInteriorWidth,
  boxInteriorHeight: 36,
  screwPositions: [],
  hingeAxis: ONE_GANG.hingeAxis,
};

/** Stop angle of each strip (degrees): the faceplate default in the middle, 5 either side. */
const STOP_ANGLES: readonly number[] = [80, 75, 70];
const STRIP_SPACING = 6;
/** Under the faceplate's 1 mm: see main. */
const STRIP_MIN_CLOSING_ARM = 0.9;
const PLATE_THICKNESS = 4.5;

/** Seven-segment digits (a top, b top right, c bottom right, d bottom, e bottom left, f top left, g middle). */
const SEGMENTS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg',
  '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg',
};
const DIGIT = { width: 2.4, height: 4, stroke: 0.7, spacing: 0.9 };

/**
 * Raised digits on the plate back (z = PLATE_THICKNESS), centred on (x, y). Built from
 * axis-aligned bars: vector-text strokes leave hairline edges (the 8's crossing worst of
 * all) that break the mesh when fused onto the plate.
 */
function embossedLabel(text: string, x: number, y: number): Geom3 {
  const { width: w, height: h, stroke: t, spacing } = DIGIT;
  const bar = (x0: number, y0: number, x1: number, y1: number) => rectangle({ size: [x1 - x0, y1 - y0], center: [(x0 + x1) / 2, (y0 + y1) / 2] });
  const bars = [...text].flatMap((digit, i) => {
    const left = i * (w + spacing);
    const right = left + w;
    const segments: Record<string, ReturnType<typeof bar>> = {
      a: bar(left, h - t, right, h), g: bar(left, (h - t) / 2, right, (h + t) / 2), d: bar(left, 0, right, t),
      f: bar(left, h / 2, left + t, h), b: bar(right - t, h / 2, right, h),
      e: bar(left, 0, left + t, h / 2), c: bar(right - t, 0, right, h / 2),
    };
    return [...(SEGMENTS[digit] ?? '')].map((name) => segments[name]!);
  });
  const outline = union(bars);
  const [[minX, minY], [maxX, maxY]] = measureBoundingBox(outline);
  // 0.1 mm into the plate so the label fuses with it; 0.4 mm proud.
  return translate([x - (minX + maxX) / 2, y - (minY + maxY) / 2, PLATE_THICKNESS - 0.1], extrudeLinear({ height: 0.5 }, outline));
}

export const main = (params: FaceplateParams = {}): Geom3[] =>
  STOP_ANGLES.flatMap((stopAngle, i) => {
    const x = i * (TEST_STRIP.plateWidth + STRIP_SPACING);
    const gangParams: FaceplateParams = { ...params, ...hingeGaps(DEFAULT_HINGE_PLAY), stopAngle, plateThickness: PLATE_THICKNESS };
    // The 1-gang's own axis height at this stop, so the strip's hinge and stop are the 1-gang's.
    // Its short doors lose more of their face layer over the end ledges, so their centre of
    // mass sits a little higher and the closing arm comes out ~0.06 mm under the 1-gang's:
    // a strip door that falls closed proves the 1-gang's will.
    const stripParams: FaceplateParams = {
      ...gangParams,
      knuckleCount: 3,
      hingeAxisHeight: solvedHingeAxisHeight(ONE_GANG, gangParams),
      minClosingArm: STRIP_MIN_CLOSING_ARM,
    };
    const [plate, ...doors] = faceplatePrintLayout(TEST_STRIP, stripParams).map((part) => translate([x, 0, 0], part));
    // Label midway between the ledge recess end and the plate edge.
    const labelY = (faceplateLayoutSummary(TEST_STRIP, stripParams).recessAlong / 2 + TEST_STRIP.plateHeight / 2) / 2;
    const label = embossedLabel(String(stopAngle), x, labelY);
    // Triangulated first: the plate's snapped faces are not all quite planar, which can make
    // the union drop the label and tear the plate back.
    return [weldTJunctions(union(triangulated(plate!), label)), ...doors];
  });

export default main;
