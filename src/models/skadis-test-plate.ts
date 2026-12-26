/**
 * SKADIS Test Plate
 *
 * A flat test plate with SKADIS mounting hooks for verifying
 * hook dimensions against a real IKEA SKADIS pegboard.
 *
 * Plate size: 160x120mm with hooks distributed across the back face.
 * This creates a 4x3 grid of hooks (12 total) at 40mm spacing.
 */

import { Skadis, SkadisGrid } from '../hardware/skadis.js';
import { AnchoredModel } from '../core/anchored.js';
import { computeBoxAnchors, type AnchorName, type Anchor } from '../geometry/anchors.js';
import type { Bounds } from '../units/types.js';
import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';

const { cuboid } = modeling.primitives;
const { translate } = modeling.transforms;
const { union } = modeling.booleans;

/**
 * A flat test plate with SKADIS mounting hooks.
 */
export class SkadisTestPlate extends AnchoredModel {
  readonly width: number;
  readonly height: number;
  readonly thickness: number;

  constructor(options: {
    /** Plate width in mm (default: 160) */
    width?: number;
    /** Plate height in mm (default: 120) */
    height?: number;
    /** Plate thickness in mm (default: 3) */
    thickness?: number;
  } = {}) {
    super();
    this.width = options.width ?? 160;
    this.height = options.height ?? 120;
    this.thickness = options.thickness ?? 3;
  }

  getBounds(): Bounds {
    return {
      width: this.width,
      height: this.height,
      depth: this.thickness,
    };
  }

  getAnchors(): Record<AnchorName, Anchor> {
    return computeBoxAnchors(this.getBounds());
  }

  render(): Geom3 {
    // Create the flat plate
    const plate = cuboid({
      size: [this.width, this.thickness, this.height],
    });

    // Create SKADIS mounting system for the back face
    const mount = Skadis.mountForFace(this.width, this.height, {
      hookConfig: {
        depth: 8,
        thickness: 3.5,
        width: 10,
        backingThickness: 2,
      },
      minEdgeDistance: 20, // Slightly larger margin for test plate
    });

    // Position mount on the back of the plate
    const hooks = mount.translate([0, -this.thickness / 2, 0]);

    return union(plate, hooks.render());
  }

  /**
   * Renders just the plate without hooks (for testing fit).
   */
  renderPlateOnly(): Geom3 {
    return cuboid({
      size: [this.width, this.thickness, this.height],
    });
  }

  /**
   * Renders just the hooks without plate (for testing hook dimensions).
   */
  renderHooksOnly(): Geom3 {
    const mount = Skadis.mountForFace(this.width, this.height, {
      hookConfig: {
        depth: 8,
        thickness: 3.5,
        width: 10,
        backingThickness: 2,
      },
      minEdgeDistance: 20,
    });

    return mount.render();
  }
}

/**
 * Default test plate instance (160x120mm with 12 hooks in 4x3 grid).
 */
export const skadisTestPlate = new SkadisTestPlate();

/**
 * Smaller test plate (120x80mm with 6 hooks in 3x2 grid).
 */
export const skadisTestPlateSmall = new SkadisTestPlate({
  width: 120,
  height: 80,
  thickness: 3,
});

// Main export for build pipeline
export function main(): Geom3 {
  return skadisTestPlate.render();
}

// For direct JSCAD use
export default main;
