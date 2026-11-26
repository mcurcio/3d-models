/**
 * Model entry: tolerance test for the print-in-place faceplate hinge. Three small strips,
 * each the real faceplate geometry (src/faceplate/hinged-door-faceplate.ts) on a box as
 * wide as the 1-gang's across the seam, so the doors, hinge axes and swing (B first, then
 * A past it) are the 1-gang's at the same clearance, but short along the hinges and with
 * no screws: two short doors meeting at the half-lap, resting on the end ledges, each
 * door on a 3-knuckle hinge (one cone and socket at each end of its door knuckle).
 * The strips differ only in cone clearance, embossed on each plate's back in hundredths
 * of a mm (21 = 0.21 mm). The cone clearance is
 * the door's axial play each way (the knuckle end faces stay at the default knuckleGap and
 * never meet). The first test printed free at 0.25, 0.35 and 0.45, so this one goes tighter,
 * keeping 0.25 as the control; 0.18 is the least whose 45 degree flank gap is still layerGap
 * tall. Print it as is, face down; the strip whose doors swing free with the least play
 * sets `coneClearance` for the full plates.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { triangulated, weldTJunctions } from '../core/index.js';
import {
  ONE_GANG,
  faceplateLayoutSummary,
  faceplatePrintLayout,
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
  plateHeight: 44,
  boxInteriorWidth: ONE_GANG.boxInteriorWidth,
  boxInteriorHeight: 30,
  screwPositions: [],
  hingeAxis: ONE_GANG.hingeAxis,
};

const CLEARANCES = [0.18, 0.21, 0.25];
const STRIP_SPACING = 6;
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
  // 0.1 mm into the plate so the label fuses with it; 0.4 mm (two layers) proud.
  return translate([x - (minX + maxX) / 2, y - (minY + maxY) / 2, PLATE_THICKNESS - 0.1], extrudeLinear({ height: 0.5 }, outline));
}

export const main = (params: FaceplateParams = {}): Geom3[] =>
  CLEARANCES.flatMap((coneClearance, i) => {
    const x = i * (TEST_STRIP.plateWidth + STRIP_SPACING);
    const stripParams: FaceplateParams = { ...params, plateThickness: PLATE_THICKNESS, knuckleCount: 3, hinge: 'print-in-place', coneClearance };
    const [plate, ...doors] = faceplatePrintLayout(TEST_STRIP, stripParams).map((part) => translate([x, 0, 0], part));
    // Label midway between the ledge recess end and the plate edge.
    const labelY = (faceplateLayoutSummary(TEST_STRIP, stripParams).recessAlong! / 2 + TEST_STRIP.plateHeight / 2) / 2;
    const label = embossedLabel(String(Math.round(coneClearance * 100)), x, labelY);
    // Triangulated first: the plate's snapped faces are not all quite planar, which can make
    // the union drop the label and tear the plate back.
    return [weldTJunctions(union(triangulated(plate!), label)), ...doors];
  });

export default main;
