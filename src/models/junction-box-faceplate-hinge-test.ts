/**
 * Model entry: tolerance test for the print-in-place faceplate hinge, seam and open passage.
 * Three small strips, each the real faceplate geometry (src/faceplate/hinged-door-faceplate.ts)
 * on a box as wide as the 1-gang's across the seam, with the 1-gang's hinge axis height,
 * so the doors, hinges, seam, stop and the clear passage when open are the 1-gang's at
 * that tolerance; only short along the hinges, with no screws: two short doors meeting at
 * the half-lap, resting on the end ledges, each on a plate-door-plate hinge with a stop
 * span at each end.
 *
 * Tuned for a Bambu Lab P2S at 0.12 mm layers (layer air gap 0.15 mm). The strips step
 * every gap together, labelled on each plate's back with the door gap in hundredths of a mm:
 *
 *   label  doorGap  knuckleGap  hingeClearance  coneClearance  bedChamfer
 *   10     0.10     0.12        0.11            0.11           0.05   tight
 *   15     0.15     0.15        0.12            0.12           0.10   recommended (the faceplate defaults)
 *   20     0.20     0.20        0.15            0.15           0.15   looser
 *
 * None of these is proven yet (the earlier 0.2 mm-layer prints proved cone clearance 0.18,
 * knuckle end gap 0.3, layer gap 0.25 and bed chamfer 0.3). Print it as is, face down;
 * check that each door breaks free, swings up to stand upright on its stop and falls closed
 * on its own, and how the seams look from the room side. The tightest strip that does all
 * of that sets the faceplate's gaps.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { triangulated, weldTJunctions } from '../core/index.js';
import {
  ONE_GANG,
  faceplateLayoutSummary,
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

const VARIANTS: readonly FaceplateParams[] = [
  { doorGap: 0.1, knuckleGap: 0.12, hingeClearance: 0.11, coneClearance: 0.11, bedChamfer: 0.05 },
  { doorGap: 0.15, knuckleGap: 0.15, hingeClearance: 0.12, coneClearance: 0.12, bedChamfer: 0.1 },
  { doorGap: 0.2, knuckleGap: 0.2, hingeClearance: 0.15, coneClearance: 0.15, bedChamfer: 0.15 },
];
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
  VARIANTS.flatMap((variant, i) => {
    const x = i * (TEST_STRIP.plateWidth + STRIP_SPACING);
    const gangParams: FaceplateParams = { ...params, ...variant, plateThickness: PLATE_THICKNESS };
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
    const label = embossedLabel(String(Math.round(variant.doorGap! * 100)), x, labelY);
    // Triangulated first: the plate's snapped faces are not all quite planar, which can make
    // the union drop the label and tear the plate back.
    return [weldTJunctions(union(triangulated(plate!), label)), ...doors];
  });

export default main;
