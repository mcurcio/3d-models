/**
 * Model entry — auto-discovered by scripts/build.ts (one file = one asset).
 *
 * `main` defaults to a single cleat with one front-row counterbore (the tracer
 * default variant). Pass params to override. The full named-variant surface and
 * getParameterDefinitions() are later beads.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { FrenchCleatParams } from '../cleat/params.js';
import { DEFAULT_VARIANT, frenchCleat } from '../cleat/index.js';

export function main(params: FrenchCleatParams = {}): Geom3 {
  return frenchCleat({ ...DEFAULT_VARIANT, ...params });
}

export default main;
