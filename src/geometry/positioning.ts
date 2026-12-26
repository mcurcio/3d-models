/**
 * Positioning API for declarative placement of 3D objects.
 * 
 * This module provides a fluent API for specifying positions using
 * anchors, offsets, and orientations. The Position class uses the
 * builder pattern for readable, type-safe positioning declarations.
 * 
 * @module geometry
 */

import type { AnchorName } from './anchors.js';
import type { Offset } from '../units/index.js';
import type { FeatureReference } from './features.js';

/**
 * Direction for orientation of placed objects.
 */
export type Orientation = 'up' | 'down' | 'left' | 'right' | 'front' | 'back' | 'normal';

/**
 * Specification for positioning an object relative to another.
 */
export interface PositionSpec {
  /** The anchor on the parent object where placement occurs */
  readonly anchor?: AnchorName;
  
  /** The anchor on the child object that attaches to the parent */
  readonly childAnchor?: AnchorName;
  
  /** Offset from the anchor point */
  readonly offset?: readonly [Offset, Offset, Offset];
  
  /** Orientation for the placed object */
  readonly orient?: Orientation;
  
  /** Optional feature reference for edge-based positioning */
  readonly along?: FeatureReference;
  
  /** Position along the feature (0 = start, 1 = end) */
  readonly alongPosition?: number;
}

/**
 * Fluent builder for position specifications.
 */
export class Position {
  private spec: PositionSpec = {};
  
  private constructor() {}
  
  static at(anchor: AnchorName): Position {
    const p = new Position();
    p.spec = { anchor };
    return p;
  }
  
  static atOffset(x: Offset, y: Offset, z: Offset): Position {
    const p = new Position();
    p.spec = { anchor: 'center', offset: [x, y, z] };
    return p;
  }
  
  static along(feature: FeatureReference, position: number = 1): Position {
    const p = new Position();
    p.spec = { along: feature, alongPosition: position };
    return p;
  }
  
  static center(): Position {
    return Position.at('center');
  }
  
  anchor(anchor: AnchorName): this {
    this.spec = { ...this.spec, anchor };
    return this;
  }
  
  childAnchor(childAnchor: AnchorName): this {
    this.spec = { ...this.spec, childAnchor };
    return this;
  }
  
  offset(x: Offset, y: Offset, z: Offset): this {
    this.spec = { ...this.spec, offset: [x, y, z] };
    return this;
  }
  
  offset2d(x: Offset, y: Offset): this {
    return this.offset(x, y, 0 as Offset);
  }
  
  orient(orient: Orientation): this {
    this.spec = { ...this.spec, orient };
    return this;
  }
  
  along(feature: FeatureReference): this {
    this.spec = { ...this.spec, along: feature };
    return this;
  }
  
  atPosition(position: number): this {
    this.spec = { ...this.spec, alongPosition: position };
    return this;
  }
  
  build(): PositionSpec {
    return Object.freeze({ ...this.spec });
  }
  
  toSpec(): Required<Pick<PositionSpec, 'anchor' | 'childAnchor'>> & PositionSpec {
    return {
      anchor: 'center',
      childAnchor: 'center',
      ...this.spec
    };
  }
}

/**
 * Namespace for common position presets.
 */
export const At = {
  center: () => Position.at('center'),
  top: () => Position.at('top'),
  bottom: () => Position.at('bottom'),
  left: () => Position.at('left'),
  right: () => Position.at('right'),
  front: () => Position.at('front'),
  back: () => Position.at('back'),
  topLeft: () => Position.at('top-left'),
  topRight: () => Position.at('top-right'),
  bottomLeft: () => Position.at('bottom-left'),
  bottomRight: () => Position.at('bottom-right'),
  topFront: () => Position.at('top-front'),
  topBack: () => Position.at('top-back'),
  along: (feature: FeatureReference, position?: number) => Position.along(feature, position)
} as const;

/**
 * Helper to merge two position specs.
 */
export function mergePositionSpecs(base: PositionSpec, override: PositionSpec): PositionSpec {
  return {
    ...base,
    ...override,
    offset: override.offset ?? base.offset
  };
}
