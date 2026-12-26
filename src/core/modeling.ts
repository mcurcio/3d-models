/**
 * Core 3D modeling classes.
 * 
 * This module provides the foundational classes for 3D modeling:
 * - Model3d: Abstract base class with fluent transform API
 * - TransformedModel: Applies transforms to source models
 * - Composite: Groups multiple models into a single renderable
 * 
 * @module core
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { I3d, Transform3d } from './types.js';

const { union } = modeling.booleans;
const { translate: jscadTranslate, rotate: jscadRotate, scale: jscadScale } = modeling.transforms;

/**
 * Abstract base class for 3D objects with transform support.
 * 
 * Model3d provides a fluent API for applying geometric transforms
 * (translate, rotate, scale) that return new TransformedModel instances.
 * This enables chained transformations like:
 * `model.translate([10, 0, 0]).rotate([0, Math.PI/2, 0])`
 * 
 * Subclasses must implement the abstract render() method to produce
 * JSCAD geometry.
 * 
 * @abstract
 * @example
 * ```typescript
 * class Cube extends Model3d {
 *   render(): Geom3 {
 *     return cube({ size: 10 });
 *   }
 * }
 * 
 * const transformed = new Cube()
 *   .translate([10, 0, 0])
 *   .rotate([0, Math.PI/4, 0]);
 * ```
 */
export abstract class Model3d implements I3d {
  /**
   * Renders this model to JSCAD geometry.
   * 
   * @abstract
   * @returns The JSCAD Geom3 representation
   */
  abstract render(): Geom3;

  /**
   * Translates this model by the given offset.
   * 
   * @param offset - Translation vector [x, y, z] in millimeters
   * @returns A new TransformedModel with the translation applied
   * 
   * @example
   * ```typescript
   * model.translate([10, 5, 0])
   * ```
   */
  translate(offset: readonly [number, number, number]): TransformedModel {
    return new TransformedModel(this, { translate: offset });
  }

  /**
   * Rotates this model by the given angles.
   * 
   * @param angles - Rotation [rx, ry, rz] in radians
   * @returns A new TransformedModel with the rotation applied
   * 
   * @example
   * ```typescript
   * model.rotate([0, Math.PI/2, 0]) // 90° around Y axis
   * ```
   */
  rotate(angles: readonly [number, number, number]): TransformedModel {
    return new TransformedModel(this, { rotate: angles });
  }

  /**
   * Scales this model by the given factors.
   * 
   * @param factors - Scale factors [sx, sy, sz]
   * @returns A new TransformedModel with the scaling applied
   * 
   * @example
   * ```typescript
   * model.scale([2, 2, 1]) // Double X and Y, keep Z
   * ```
   */
  scale(factors: readonly [number, number, number]): TransformedModel {
    return new TransformedModel(this, { scale: factors });
  }
}

/**
 * Wrapper that applies transformations to a source model.
 * 
 * TransformedModel stores a source model and a transform specification,
 * applying them during render(). Transforms are applied in the order:
 * scale → rotate → translate (SRT), which is the standard for 3D graphics.
 * 
 * This class is typically not instantiated directly; use Model3d's
 * fluent transform methods instead.
 * 
 * @example
 * ```typescript
 * const transformed = new TransformedModel(cube, {
 *   scale: [2, 2, 2],
 *   rotate: [0, Math.PI/4, 0],
 *   translate: [10, 0, 0]
 * });
 * ```
 */
export class TransformedModel extends Model3d {
  /**
   * Creates a new TransformedModel.
   * 
   * @param source - The source model to transform
   * @param transform - The transform specification (scale, rotate, translate)
   */
  constructor(
    private readonly source: I3d,
    private readonly transform: Transform3d
  ) {
    super();
  }

  /**
   * Renders the source model with transforms applied.
   * 
   * Applies transforms in order: scale, then rotate, then translate.
   * 
   * @returns The transformed JSCAD geometry
   */
  render(): Geom3 {
    let geometry = this.source.render();

    if (this.transform.scale) {
      geometry = jscadScale(this.transform.scale as [number, number, number], geometry);
    }
    if (this.transform.rotate) {
      geometry = jscadRotate(this.transform.rotate as [number, number, number], geometry);
    }
    if (this.transform.translate) {
      geometry = jscadTranslate(this.transform.translate as [number, number, number], geometry);
    }

    return geometry;
  }
}

/**
 * Composite pattern implementation for grouping 3D models.
 * 
 * Composite collects multiple I3d objects and renders them as a union
 * of their geometries. This enables building complex assemblies from
 * simpler parts.
 * 
 * @example
 * ```typescript
 * const assembly = new Composite();
 * assembly.add(part1);
 * assembly.add(part2);
 * assembly.addAll([part3, part4]);
 * 
 * const geometry = assembly.render(); // Union of all parts
 * ```
 */
export class Composite extends Model3d {
  private children: I3d[] = [];

  /**
   * Adds a single child model to this composite.
   * 
   * @param child - The model to add
   * @returns This composite for chaining
   */
  add(child: I3d): this {
    this.children.push(child);
    return this;
  }

  /**
   * Adds multiple child models to this composite.
   * 
   * @param children - Array of models to add
   * @returns This composite for chaining
   */
  addAll(children: readonly I3d[]): this {
    this.children.push(...children);
    return this;
  }

  /**
   * Renders all children as a union.
   * 
   * @returns Union of all child geometries
   * @throws Error if the composite has no children
   */
  render(): Geom3 {
    if (this.children.length === 0) {
      throw new Error('Cannot render empty composite');
    }
    return union(this.children.map(c => c.render()));
  }
}

// Re-export types for convenience
export type { I3d, Transform3d } from './types.js';
