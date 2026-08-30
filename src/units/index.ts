/**
 * Units module exports.
 * 
 * Re-exports all unit types and helper functions.
 * 
 * @example
 * ```typescript
 * import { mm, inches, pct, Length, Bounds, resolveOffset3d } from '../units/index.js';
 * ```
 */

export type { MM, Inches, Percent, Length, Offset, Spacing, Bounds } from './types.js';
export { mm, inches, pct, offset3d, offset2d, resolveOffset, resolveOffset3d, resolveSpacing } from './helpers.js';
