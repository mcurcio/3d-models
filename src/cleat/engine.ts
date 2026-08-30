/**
 * `frenchCleat` — the frozen orchestration order (v1 §3.8):
 *   resolveConfig → buildSchedule → clampHoleTilts → buildFeatureList → assertHard
 *   → warnSoft → buildCleat → assembly wrap.
 *
 * Tracer scope: buildFeatureList (panel endStop synthesis) is a later bead, so the
 * feature list is taken verbatim from params.features (default []); the assembly
 * wrap resolves single / previewPair / arrayStrip.
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { FeatureSpec, FrenchCleatParams } from './params.js';
import { DEFAULTS } from './params.js';
import { resolveConfig } from './config.js';
import { buildSchedule } from './generators.js';
import { clampHoleTilts, assertHard, warnSoft } from './guardrails.js';
import { arrayStrip, buildCleat, previewPair } from './assembly.js';

export function frenchCleat(params: FrenchCleatParams): Geom3 {
  const geom = resolveConfig(params);

  const holes = clampHoleTilts(
    geom,
    buildSchedule(geom, params, { generators: params.generators, holes: params.holes }),
  );

  // buildFeatureList (panel endStop synthesis) is a later bead; take features verbatim.
  const features: FeatureSpec[] = params.features ?? [];

  assertHard(geom, holes, features);
  warnSoft(geom, holes, features);

  const cleat = buildCleat(geom, holes, features);

  if (params.previewPair ?? DEFAULTS.previewPair) {
    return previewPair(cleat, Number(params.interlock ?? DEFAULTS.interlock));
  }
  const arrayCount = Math.max(1, Math.floor(Number(params.arrayCount ?? DEFAULTS.arrayCount)));
  if (arrayCount > 1) {
    const spacing = Number(params.arraySpacing ?? DEFAULTS.arraySpacing) || geom.length;
    return arrayStrip(cleat, arrayCount, spacing);
  }
  return cleat;
}
