/**
 * Model entry: ceiling faceplate for a standard US 2-gang: hinges on the horizontal edges, doors split top/bottom.
 * Print-in-place: plate and both doors print as one job, face down with the doors closed.
 * The hinges sit inside the plate thickness (cones on the plate knuckles run in sockets in
 * the door knuckles), and each door swings up to its stop, short of upright so gravity
 * closes it again. `assembled` is the installed view, open to the stop by default, or at
 * any angle, for previews. Tune the gaps first with junction-box-faceplate-hinge-test.ts.
 * Geometry and params live in src/faceplate/hinged-door-faceplate.ts.
 */

import { TWO_GANG, faceplateModel } from '../faceplate/hinged-door-faceplate.js';

export const { getParameterDefinitions, assembled, main } = faceplateModel(TWO_GANG);

export default main;
