/**
 * Model entry: ceiling faceplate for a standard US 2-gang: hinges on the horizontal edges, doors split top/bottom.
 * Default output is the print layout (plate, door A, door B, all face down); `assembled`
 * is the installed view, closed or swung open (e.g. to the stop angle) for previews.
 * Geometry and params live in src/faceplate/hinged-door-faceplate.ts.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import {
  TWO_GANG,
  faceplateAssembly,
  faceplateParameterDefinitions,
  faceplatePrintLayout,
  type FaceplateParams,
} from '../faceplate/hinged-door-faceplate.js';

export const getParameterDefinitions = faceplateParameterDefinitions;

export const assembled = (params: FaceplateParams = {}, openAngle = 0): Geom3[] =>
  faceplateAssembly(TWO_GANG, params, openAngle);

export const main = (params: FaceplateParams = {}): Geom3[] => faceplatePrintLayout(TWO_GANG, params);

export default main;
