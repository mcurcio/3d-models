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
export {
  VARIANTS,
  WALL_STANDARD, OBJECT_STANDARD, HEAVY_SHELF, PICTURE_FRAME, WALL_STANDARD_PRINTED,
  BACK_VERTICAL_2IN, FRONT_ANGLED_4IN, SIDE_MOUNT_1IN,
  frenchCleatWallStandard, frenchCleatObjectStandard, frenchCleatHeavyShelf,
  frenchCleatPictureFrame, frenchCleatWallStandardPrinted,
  frenchCleatBackVertical2in, frenchCleatFrontAngled4in, frenchCleatSideMount1in,
} from './variants.js';
