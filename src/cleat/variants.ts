/**
 * Named variant presets. Tracer scope: the single default variant only — one cleat
 * with one front-row counterbore (holesPerRail: 1), the smallest recognizable
 * asset. The full VARIANTS table (wall-standard / object-standard / heavy-shelf /
 * picture-frame / wall-standard-printed) + their builder fns are a later bead.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { FrenchCleatParams } from './params.js';
import { frenchCleat } from './engine.js';

/** The tracer default: a single cleat with one front-row counterbore. */
export const DEFAULT_VARIANT: Partial<FrenchCleatParams> = { holesPerRail: 1 };

export function defaultVariant(overrides?: Partial<FrenchCleatParams>): Geom3 {
  return frenchCleat({ ...DEFAULT_VARIANT, ...overrides });
}
