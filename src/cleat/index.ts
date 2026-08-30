/** Barrel re-export of the cleat engine public surface. */

export * from './params.js';
export { resolveConfig, resolveScrewSpec, resolveHoleScrew } from './config.js';
export {
  faceExtent, resolveFacePlacement, faceThroughSpan, bevelYAt, pointOnStock, orientTool,
} from './faces.js';
export { buildCleatBody } from './body.js';
export { buildHoleTool } from './holes.js';
export { expandGenerator, buildSchedule } from './generators.js';
export { assertHard, warnSoft, clampHoleTilts, faceTiltBounds } from './guardrails.js';
export { buildFeature, buildFeatureList } from './features.js';
export { buildCleat, previewPair, arrayStrip } from './assembly.js';
export { frenchCleat } from './engine.js';
export { DEFAULT_VARIANT, defaultVariant } from './variants.js';
