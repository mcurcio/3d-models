/**
 * Feature and edge reference types for advanced positioning.
 * 
 * This module provides types for referencing specific geometric features
 * (edges, faces) of 3D objects, enabling positioning relative to arbitrary
 * geometry rather than just standard anchors.
 * 
 * @module geometry
 */

import type { Anchorable, AnchorName } from './anchors.js';
import type { Length, Offset } from '../units/index.js';

/**
 * Reference to a specific edge of a 3D model.
 */
export interface EdgeReference {
  /** Discriminant type for edge references */
  readonly type: 'edge';
  
  /** The model containing this edge */
  readonly model: Anchorable;
  
  /** Index of the edge in the model's edge list */
  readonly edgeIndex: number;
  
  /** Optional semantic name for this edge */
  readonly name?: string;
  
  /** The length of this edge in millimeters */
  readonly length?: number;
  
  /** The start point of the edge in model coordinates */
  readonly startPoint?: readonly [number, number, number];
  
  /** The end point of the edge in model coordinates */
  readonly endPoint?: readonly [number, number, number];
}

/**
 * Reference to a specific face of a 3D model.
 */
export interface FaceReference {
  /** Discriminant type for face references */
  readonly type: 'face';
  
  /** The model containing this face */
  readonly model: Anchorable;
  
  /** Index of the face in the model's face list */
  readonly faceIndex: number;
  
  /** Optional semantic name for this face */
  readonly name?: string;
  
  /** The normal vector of this face (pointing outward) */
  readonly normal: readonly [number, number, number];
  
  /** The area of this face in square millimeters */
  readonly area?: number;
  
  /** The centroid of this face in model coordinates */
  readonly centroid?: readonly [number, number, number];
  
  /** The bounds of this face (axis-aligned bounding box) */
  readonly bounds?: {
    readonly min: readonly [number, number, number];
    readonly max: readonly [number, number, number];
  };
}

/**
 * Union type for all feature references.
 */
export type FeatureReference = EdgeReference | FaceReference;

/**
 * Options for extracting features from a model.
 */
export interface FeatureExtractionOptions {
  /** Minimum edge length to include (filters out very short edges) */
  readonly minEdgeLength?: number;
  
  /** Minimum face area to include (filters out very small faces) */
  readonly minFaceArea?: number;
  
  /** Whether to include only exterior features */
  readonly exteriorOnly?: boolean;
}

/**
 * Result of feature extraction from a model.
 */
export interface ExtractedFeatures {
  /** All edges found in the model */
  readonly edges: readonly EdgeReference[];
  
  /** All faces found in the model */
  readonly faces: readonly FaceReference[];
  
  /** Named features, if semantic analysis was performed */
  readonly namedFeatures?: Record<string, FeatureReference>;
}

/**
 * Interface for objects that can provide feature references.
 */
export interface FeatureProvider {
  /**
   * Extract all features (edges and faces) from this model.
   */
  extractFeatures(options?: FeatureExtractionOptions): ExtractedFeatures;
  
  /**
   * Get a specific edge by index.
   */
  getEdge(index: number): EdgeReference | undefined;
  
  /**
   * Get a specific face by index.
   */
  getFace(index: number): FaceReference | undefined;
  
  /**
   * Find a feature by semantic name.
   */
  findFeature(name: string): FeatureReference | undefined;
}

/**
 * Helper function to create an edge reference.
 */
export function createEdgeReference(
  model: Anchorable,
  edgeIndex: number,
  options?: {
    name?: string;
    length?: number;
    startPoint?: readonly [number, number, number];
    endPoint?: readonly [number, number, number];
  }
): EdgeReference {
  return {
    type: 'edge',
    model,
    edgeIndex,
    name: options?.name,
    length: options?.length,
    startPoint: options?.startPoint,
    endPoint: options?.endPoint
  };
}

/**
 * Helper function to create a face reference.
 */
export function createFaceReference(
  model: Anchorable,
  faceIndex: number,
  normal: readonly [number, number, number],
  options?: {
    name?: string;
    area?: number;
    centroid?: readonly [number, number, number];
    bounds?: { min: readonly [number, number, number]; max: readonly [number, number, number] };
  }
): FaceReference {
  return {
    type: 'face',
    model,
    faceIndex,
    normal,
    name: options?.name,
    area: options?.area,
    centroid: options?.centroid,
    bounds: options?.bounds
  };
}

/**
 * Type guard to check if a feature reference is an edge.
 */
export function isEdgeReference(ref: FeatureReference): ref is EdgeReference {
  return ref.type === 'edge';
}

/**
 * Type guard to check if a feature reference is a face.
 */
export function isFaceReference(ref: FeatureReference): ref is FaceReference {
  return ref.type === 'face';
}

/**
 * Gets the length of a feature for pattern distribution.
 */
export function getFeatureLength(ref: FeatureReference): number {
  if (isEdgeReference(ref)) {
    if (ref.length === undefined) {
      throw new Error(`Edge ${ref.edgeIndex} has no length data`);
    }
    return ref.length;
  }
  
  if (isFaceReference(ref)) {
    if (ref.bounds === undefined) {
      throw new Error(`Face ${ref.faceIndex} has no bounds data`);
    }
    const dx = ref.bounds.max[0] - ref.bounds.min[0];
    const dy = ref.bounds.max[1] - ref.bounds.min[1];
    const dz = ref.bounds.max[2] - ref.bounds.min[2];
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  
  throw new Error('Unknown feature reference type');
}
