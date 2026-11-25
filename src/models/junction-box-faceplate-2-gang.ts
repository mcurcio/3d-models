/**
 * Model entry: ceiling faceplate for a standard US 2-gang: hinges on the horizontal edges, doors split top/bottom.
 * Filament-pin hinge. Default output is the print layout (plate, door A, door B, all face
 * down); `assembled` is the installed view, closed or swung open (e.g. to the stop angle)
 * for previews. Geometry and params live in src/faceplate/hinged-door-faceplate.ts.
 */

import { TWO_GANG, faceplateModel } from '../faceplate/hinged-door-faceplate.js';

export const { getParameterDefinitions, assembled, main } = faceplateModel(TWO_GANG);

export default main;
