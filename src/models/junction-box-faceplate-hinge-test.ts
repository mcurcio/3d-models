/**
 * Model entry: tolerance test for the print-in-place faceplate hinge's give.
 * Three small strips, each the real faceplate geometry (src/faceplate/hinged-door-faceplate.ts)
 * on a box as wide as the 1-gang's across the seam, with the 1-gang's hinge axis height,
 * so the doors, hinges, seam, stop and the clear passage when open are the 1-gang's at
 * that hinge play; only short along the hinges, with no screws: two short doors meeting at
 * the half-lap, resting on the end ledges, each on a plate-door-plate hinge with a stop
 * span at each end.
 *
 * Owner, 2026-11-26: "The angle isn't the important piece to test. It's probably the hinge
 * "give" that needs testing. The angle can be set to something conservative like 80
 * degrees and then we just need gravity to close it effectively". So every strip stops at
 * the faceplate's stop angle (80 deg) and the strips step only the hinge's give, from
 * loosest to tightest: the hinge play, how far a door can move across its axis while it
 * hangs on its cones.
 *
 * Tuned for a Bambu Lab P2S at 0.12 mm layers (layer air gap 0.15 mm). The seam is the
 * faceplate's (door gap 0.20, bed chamfer 0.15), and so are the axial play (cone tip gap
 * 0.15) and the plate thickness (DEFAULT_PLATE_THICKNESS, 5.1 mm). Each strip is labelled on its plate back with its hinge play in hundredths of a mm:
 *
 *   label  hinge play  coneClearance  hingeClearance = knuckleGap
 *   50     0.50        0.354          0.58
 *   40     0.40        0.283          0.48
 *   30     0.30        0.212          0.38    the faceplate defaults
 *
 * (hingeGaps in src/faceplate/hinged-door-faceplate.ts derives each strip's gaps from the
 * play, so the knuckles and stop notch always sit bearingMargin, 0.08, further off than
 * the cones and the door rubs only on the cones.) Each strip's hinge axis sits at the
 * height the 1-gang solves to at its gaps, so its stop face and closing arm are the
 * 1-gang's. Print it as is, face down; check that each door breaks free, swings up to its
 * stop and falls closed by itself from there. The tightest strip whose doors fall closed
 * by themselves from the stop sets the faceplate's hinge play (DEFAULT_HINGE_PLAY).
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { triangulated, weldTJunctions } from '../core/index.js';
import {
  DEFAULT_HINGE_PLAY,
  DEFAULT_PLATE_THICKNESS,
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

/** Hinge play of each strip (mm), loosest to tightest: the last is the faceplate default. */
const HINGE_PLAYS: readonly number[] = [0.5, 0.4, DEFAULT_HINGE_PLAY];
const STRIP_SPACING = 6;
/** Under the faceplate's 1 mm: see main. */
const STRIP_MIN_CLOSING_ARM = 0.9;

/** Seven-segment digits (a top, b top right, c bottom right, d bottom, e bottom left, f top left, g middle). */
const SEGMENTS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg',
  '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg',
};
const DIGIT = { width: 2.4, height: 4, stroke: 0.7, spacing: 0.9 };

/**
 * Raised digits on the plate back (z = plateThickness), centred on (x, y). Built from
 * axis-aligned bars: vector-text strokes leave hairline edges (the 8's crossing worst of
 * all) that break the mesh when fused onto the plate.
 */
function embossedLabel(text: string, x: number, y: number, plateThickness: number): Geom3 {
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
  return translate([x - (minX + maxX) / 2, y - (minY + maxY) / 2, plateThickness - 0.1], extrudeLinear({ height: 0.5 }, outline));
}

export const main = (params: FaceplateParams = {}): Geom3[] =>
  HINGE_PLAYS.flatMap((play, i) => {
    const x = i * (TEST_STRIP.plateWidth + STRIP_SPACING);
    // The faceplate's own plate thickness (the default unless the caller sets one).
    const gangParams: FaceplateParams = { ...params, ...hingeGaps(play) };
    // The 1-gang's own axis height at these gaps, so the strip's hinge and stop are the 1-gang's.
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
    const label = embossedLabel(String(Math.round(play * 100)), x, labelY, params.plateThickness ?? DEFAULT_PLATE_THICKNESS);
    // Triangulated first: the plate's snapped faces are not all quite planar, which can make
    // the union drop the label and tear the plate back.
    return [weldTJunctions(union(triangulated(plate!), label)), ...doors];
  });

export default main;
