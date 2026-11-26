/**
 * Core module exports.
 * 
 * Re-exports all core types and classes for convenient importing.
 * 
 * @example
 * ```typescript
 * import { Model3d, Composite, I3d, Transform3d } from '../core/index.js';
 * ```
 */

export type { I3d, Transform3d } from './types.js';
export { Model3d, TransformedModel, Composite } from './modeling.js';
export { AnchoredModel, Placement } from './anchored.js';
export { triangulated, weldTJunctions } from './mesh.js';
