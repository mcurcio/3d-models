/**
 * Geometry module exports.
 * 
 * Re-exports all geometry-related types and functions for spatial relationships,
 * anchors, features, and positioning.
 * 
 * @example
 * ```typescript
 * import { AnchorName, Anchorable, Position, At, FeatureReference } from '../geometry/index.js';
 * ```
 */

// Anchors
export type { Anchor, Anchorable, AnchorName } from './anchors.js';
export { computeBoxAnchors, isAnchorName, NORMALS } from './anchors.js';

// Features
export type { EdgeReference, FaceReference, FeatureReference, FeatureProvider, ExtractedFeatures, FeatureExtractionOptions } from './features.js';
export { createEdgeReference, createFaceReference, isEdgeReference, isFaceReference, getFeatureLength } from './features.js';

// Positioning
export type { Orientation, PositionSpec } from './positioning.js';
export { Position, At, mergePositionSpecs } from './positioning.js';
