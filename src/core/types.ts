/**
 * Core 3D modeling types and interfaces.
 * 
 * This module provides the foundational types for all 3D modeling
 * operations in the system. These types are dependency-free except
 * for JSCAD geometry types.
 * 
 * @module core
 */

import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';

/**
 * Core 3D interface - all renderable concrete objects implement this.
 * 
 * Implementing I3d means the object can produce JSCAD geometry via
 * its render() method. This is the primary abstraction that all
 * model classes must satisfy.
 * 
 * @example
 * ```typescript
 * class MyModel implements I3d {
 *   render(): Geom3 {
 *     return cube({ size: 10 });
 *   }
 * }
 * ```
 */
export interface I3d {
  /**
   * Renders this object to JSCAD geometry.
   * 
   * @returns The JSCAD Geom3 representation of this object
   */
  render(): Geom3;
}

/**
 * 3D transform specification for TransformedModel.
 * 
 * Defines a sequence of transformations to apply to a source model.
 * Transformations are applied in order: scale, then rotate, then translate.
 * 
 * @example
 * ```typescript
 * const transform: Transform3d = {
 *   scale: [2, 2, 2],
 *   rotate: [0, Math.PI/4, 0],
 *   translate: [10, 0, 0]
 * };
 * ```
 */
export interface Transform3d {
  /**
   * Translation vector [x, y, z] in millimeters.
   * Applied last in the transform sequence.
   */
  readonly translate?: readonly [number, number, number];
  
  /**
   * Rotation angles [rx, ry, rz] in radians.
   * Applied after scaling, before translation.
   */
  readonly rotate?: readonly [number, number, number];
  
  /**
   * Scale factors [sx, sy, sz].
   * Applied first in the transform sequence.
   */
  readonly scale?: readonly [number, number, number];
}
