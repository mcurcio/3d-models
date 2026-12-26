/**
 * AnchoredModel base class for 3D objects with named attachment points.
 * 
 * This module extends the basic Model3d with anchor-based positioning capabilities.
 * AnchoredModel provides a declarative API for placing objects relative to each other
 * using semantic anchor names (center, corners, edges, faces) rather than raw coordinates.
 * 
 * @example
 * ```typescript
 * class Box extends AnchoredModel {
 *   getAnchors() { return computeBoxAnchors(this.getBounds()); }
 *   getBounds() { return { width: 100, height: 50, depth: 10 }; }
 * }
 * ```
 */

import { Model3d, Composite } from './modeling.js';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { AnchorName, Anchorable, Anchor } from '../geometry/anchors.js';
import type { Bounds } from '../units/types.js';
import type { PositionSpec, Orientation } from '../geometry/positioning.js';
import { resolveOffset3d } from '../units/helpers.js';
import modeling from '@jscad/modeling';

const { translate, rotate } = modeling.transforms;

/**
 * Abstract base class for 3D models that support named anchors.
 * 
 * AnchoredModel extends Model3d with the ability to be positioned relative
 * to other anchored models. Subclasses must implement getAnchors() to define
 * their attachment points and getBounds() to provide dimensional information
 * for percentage-based offset resolution.
 */
export abstract class AnchoredModel extends Model3d implements Anchorable {
  /**
   * Returns a record of all named anchors available on this object.
   * 
   * Each anchor defines a named point and normal vector in local coordinates.
   * The returned record must include at minimum 'center' and the six face anchors.
   */
  abstract getAnchors(): Record<AnchorName, Anchor>;

  /**
   * Returns the 3D bounds of this object.
   * 
   * Used for resolving percentage-based offsets (pct) to absolute millimeters.
   */
  abstract getBounds(): Bounds;

  /**
   * Creates a placement of a child object relative to this parent.
   * 
   * Computes the transform needed to align the child's anchor with this object's
   * specified anchor, applying offsets and orientation as configured.
   * 
   * @param child - The child object to position
   * @param pos - Position specification (anchor, offset, orientation)
   * @returns A Placement model that renders the child at the specified position
   */
  place(child: AnchoredModel, pos: PositionSpec): Placement {
    return new Placement(this, child, pos);
  }

  /**
   * Creates a composite model with this object as base and multiple placed children.
   * 
   * @param children - Array of placements to include alongside this object
   * @returns A Composite containing this object and all placements
   */
  with(children: Placement[]): Composite {
    const composite = new Composite();
    composite.add(this);
    children.forEach(c => composite.add(c));
    return composite;
  }
}

/**
 * A positioned child object relative to a parent.
 * 
 * Placement wraps a child AnchoredModel with a transform that positions it
 * relative to a parent AnchoredModel.
 */
export class Placement extends Model3d {
  /**
   * Creates a new Placement.
   * 
   * @param parent - The parent object providing the reference frame
   * @param child - The child object to position
   * @param position - Position specification
   */
  constructor(
    private parent: AnchoredModel,
    private child: AnchoredModel,
    private position: PositionSpec
  ) { super(); }

  /**
   * Renders the child at its positioned location.
   * 
   * Computes the transform from parent/child anchors and position spec,
   * applies it to the child's rendered geometry.
   * 
   * @returns The child geometry transformed to its positioned location
   * @throws Error if specified anchors don't exist
   */
  render(): Geom3 {
    const parentAnchor = this.parent.getAnchors()[this.position.anchor ?? 'center'];
    const childAnchor = this.child.getAnchors()[this.position.childAnchor ?? 'center'];

    if (!parentAnchor || !childAnchor) {
      throw new Error(`Invalid anchor: parent=${this.position.anchor ?? 'center'}, child=${this.position.childAnchor ?? 'center'}`);
    }

    const offset = this.position.offset
      ? resolveOffset3d(this.position.offset, this.parent.getBounds())
      : [0, 0, 0] as [number, number, number];

    const targetPoint: [number, number, number] = [
      parentAnchor.point[0] + offset[0],
      parentAnchor.point[1] + offset[1],
      parentAnchor.point[2] + offset[2]
    ];

    const translation: [number, number, number] = [
      targetPoint[0] - childAnchor.point[0],
      targetPoint[1] - childAnchor.point[1],
      targetPoint[2] - childAnchor.point[2]
    ];

    let geometry = this.child.render();
    geometry = translate(translation, geometry);

    if (this.position.orient && this.position.orient !== 'normal') {
      const rotation = this.computeOrientationRotation(childAnchor.normal, this.position.orient);
      if (rotation) geometry = rotate(rotation, geometry);
    }

    return geometry;
  }

  private computeOrientationRotation(currentNormal: readonly [number, number, number], orient: Orientation): [number, number, number] | null {
    const targetNormals: Record<Orientation, [number, number, number]> = {
      up: [0, 1, 0], down: [0, -1, 0],
      left: [-1, 0, 0], right: [1, 0, 0],
      front: [0, 0, 1], back: [0, 0, -1],
      normal: [currentNormal[0], currentNormal[1], currentNormal[2]]
    };
    const target = targetNormals[orient]!;
    if (Math.abs(currentNormal[1] - target[1]) < 0.001) return null;
    if (orient === 'up' || orient === 'down') return [Math.PI / 2, 0, 0];
    if (orient === 'front' || orient === 'back') return [0, 0, 0];
    if (orient === 'left' || orient === 'right') return [0, Math.PI / 2, 0];
    return null;
  }
}
