/**
 * Model entry: ceiling faceplate for a standard US 2-gang: hinges on the horizontal edges, doors split top/bottom.
 * Print-in-place hinge: plate and both doors print as one job, face down with the doors
 * closed; cones on the door knuckles run in sockets in the plate knuckles, so no pin is
 * fitted. `assembled` is the installed view, closed or swung open, for previews. Tune the
 * clearances first with junction-box-faceplate-hinge-test.ts.
 * Geometry and params live in src/faceplate/hinged-door-faceplate.ts.
 */

import { TWO_GANG, faceplateModel } from '../faceplate/hinged-door-faceplate.js';

export const { getParameterDefinitions, assembled, main } = faceplateModel(TWO_GANG, { hinge: 'print-in-place' });

export default main;
