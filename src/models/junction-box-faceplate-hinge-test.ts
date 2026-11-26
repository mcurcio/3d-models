/**
 * Model entry: tolerance test for the print-in-place faceplate hinge. Three small strips,
 * each the real faceplate geometry (src/faceplate/hinged-door-faceplate.ts) on a box as
 * wide as the 1-gang's across the seam, so the doors, hinge axes and swing (B first, then
 * A past it) are the 1-gang's at the same clearance, but short along the hinges and with
 * no screws: two short doors meeting at the half-lap, resting on the end ledges, each
 * door on a 3-knuckle hinge (one cone and socket at each end of its door knuckle).
 * The strips differ only in cone clearance, embossed on each plate's back in hundredths
 * of a mm (35 = 0.35 mm; a decimal point leaves a degenerate mesh). Print it as is, face
 * down; the strip whose doors swing free with the least play sets `coneClearance` for the
 * full plates.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { weldTJunctions } from '../core/index.js';
import {
  ONE_GANG,
  faceplateLayoutSummary,
  faceplatePrintLayout,
  type FaceplateParams,
  type GangSpec,
} from '../faceplate/hinged-door-faceplate.js';

const { path2 } = modeling.geometries;
const { union } = modeling.booleans;
const { expand } = modeling.expansions;
const { extrudeLinear } = modeling.extrusions;
const { measureBoundingBox } = modeling.measurements;
const { translate } = modeling.transforms;
const { vectorText } = modeling.text;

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

const CLEARANCES = [0.25, 0.35, 0.45];
const STRIP_SPACING = 6;
const PLATE_THICKNESS = 4.5;

/** Raised text on the plate back (z = PLATE_THICKNESS), centred on (x, y). */
function embossedLabel(text: string, x: number, y: number): Geom3 {
  const strokes = vectorText({ height: 4 }, text)
    // Square stroke ends: round ones leave slivers that break the mesh when unioned.
    .filter((line) => line.length > 1)
    .map((line) => expand({ delta: 0.4, corners: 'edge' }, path2.fromPoints({}, line)));
  const outline = union(strokes);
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
    return [weldTJunctions(union(plate!, label)), ...doors];
  });

export default main;
