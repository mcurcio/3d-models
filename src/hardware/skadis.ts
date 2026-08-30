/**
 * IKEA SKADIS pegboard hook system.
 *
 * This module provides SKADIS-compatible hooks and mounting patterns
 * for attaching objects to IKEA SKADIS pegboards.
 *
 * SKADIS Specifications:
 * - Hole pattern: 40x40mm grid with staggered secondary pattern (20mm offset)
 * - Hole dimensions: 5x15mm rounded rectangle (2.5mm radius, 1mm fillet)
 * - Mounting: Hooks insert into holes and lock via gravity
 *
 * @module hardware
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { Model3d, Composite } from '../core/index.js';
import { AnchoredModel } from '../core/anchored.js';
import { computeBoxAnchors, type AnchorName, type Anchor } from '../geometry/anchors.js';
import type { Bounds } from '../units/types.js';
import type { Position2D } from './types.js';
import { mm } from '../units/index.js';
import { pattern } from '../patterns/patterns.js';

const { roundedCuboid, cuboid, cylinder } = modeling.primitives;
const { union, subtract } = modeling.booleans;
const { translate, rotateX } = modeling.transforms;

/**
 * SKADIS grid spacing constants
 */
export const SkadisGrid = {
  /** Primary grid spacing in millimeters */
  Spacing: 40,
  /** Secondary pattern offset in millimeters */
  StaggerOffset: 20,
  /** Hole width (shorter dimension) in millimeters */
  HoleWidth: 5,
  /** Hole length (longer dimension) in millimeters */
  HoleLength: 15,
  /** Hole corner radius in millimeters */
  HoleRadius: 2.5,
  /** Recommended hook thickness (with clearance) */
  HookThickness: 3.5,
  /** Minimum recommended hook depth */
  HookDepth: 8,
} as const;

/**
 * Configuration for SKADIS hook generation
 */
export interface SkadisHookConfig {
  /** Thickness of the hook material (default: 3.5mm) */
  readonly thickness?: number;
  /** Depth of the hook engagement (default: 8mm) */
  readonly depth?: number;
  /** Width of the hook (default: 10mm) */
  readonly width?: number;
  /** Height of the backing plate (default: 15mm) */
  readonly backingHeight?: number;
  /** Thickness of the backing plate (default: 2mm) */
  readonly backingThickness?: number;
}

/**
 * A single SKADIS hook compatible with 5x15mm pegboard holes.
 *
 * The hook consists of:
 * - A vertical backing plate (mounts to your object)
 * - A horizontal tab that inserts into the pegboard hole
 * - A slight downward angle for gravity locking
 */
export class SkadisHook extends AnchoredModel {
  readonly thickness: number;
  readonly depth: number;
  readonly width: number;
  readonly backingHeight: number;
  readonly backingThickness: number;

  constructor(config: SkadisHookConfig = {}) {
    super();
    this.thickness = config.thickness ?? SkadisGrid.HookThickness;
    this.depth = config.depth ?? SkadisGrid.HookDepth;
    this.width = config.width ?? 10;
    this.backingHeight = config.backingHeight ?? 15;
    this.backingThickness = config.backingThickness ?? 2;
  }

  getBounds(): Bounds {
    return {
      width: this.width,
      height: this.backingHeight,
      depth: this.depth + this.backingThickness,
    };
  }

  getAnchors(): Record<AnchorName, Anchor> {
    return computeBoxAnchors(this.getBounds());
  }

  render(): Geom3 {
    // Hook tab - inserts into pegboard hole
    // Slight downward angle (5 degrees) for gravity locking
    const hookTab = rotateX(
      -5 * (Math.PI / 180),
      translate(
        [0, this.thickness / 2, this.depth / 2],
        cuboid({
          size: [this.width, this.thickness, this.depth],
        })
      )
    );

    // Backing plate - mounts to the object
    const backingPlate = translate(
      [0, -this.backingThickness / 2, this.backingHeight / 2],
      cuboid({
        size: [this.width, this.backingThickness, this.backingHeight],
      })
    );

    // Transition piece - connects hook to backing
    const transitionHeight = 5;
    const transition = translate(
      [0, 0, this.backingHeight - transitionHeight / 2],
      cuboid({
        size: [this.width, this.thickness + 2, transitionHeight],
      })
    );

    return union(hookTab, backingPlate, transition);
  }

  /**
   * Renders the cutout/hole needed for this hook to mount flush.
   * This can be subtracted from the parent object.
   */
  renderMountingCutout(): Geom3 {
    // Clearance hole for the hook tab
    const clearance = 0.5;
    return translate(
      [0, 0, this.depth / 2],
      cuboid({
        size: [this.width + clearance, this.thickness + clearance, this.depth],
      })
    );
  }
}

/**
 * Generates positions for SKADIS mounting points distributed along a face.
 *
 * Distributes hooks across the face at 40mm intervals (the SKADIS grid),
 * centering them relative to the face's center of mass.
 *
 * @param width - Width of the face to mount on
 * @param height - Height of the face to mount on
 * @param options - Distribution options
 * @returns Array of [x, y] positions centered on the face
 */
export function distributeSkadisHooks(
  width: number,
  height: number,
  options: {
    /** Minimum distance from edge (default: 15mm) */
    readonly minEdgeDistance?: number;
  } = {}
): Position2D[] {
  const { minEdgeDistance = 15 } = options;
  const spacing = SkadisGrid.Spacing; // Fixed at 40mm for SKADIS

  // Determine how many hooks fit in each dimension
  const effectiveWidth = width - 2 * minEdgeDistance;
  const effectiveHeight = height - 2 * minEdgeDistance;

  // Calculate how many hooks fit at 40mm spacing
  const countX = Math.max(1, Math.floor(effectiveWidth / spacing) + 1);
  const countY = Math.max(1, Math.floor(effectiveHeight / spacing) + 1);

  const positions: Position2D[] = [];

  // Center the pattern on the face
  for (let ix = 0; ix < countX; ix++) {
    for (let iy = 0; iy < countY; iy++) {
      const x = countX > 1
        ? (ix - (countX - 1) / 2) * spacing
        : 0;
      const y = countY > 1
        ? (iy - (countY - 1) / 2) * spacing
        : 0;
      positions.push([x, y] as Position2D);
    }
  }

  return positions;
}

/**
 * @deprecated Use distributeSkadisHooks instead
 */
export function skadisPositions(
  width: number,
  height: number,
  options: {
    readonly edgeInset?: number;
    readonly staggered?: boolean;
  } = {}
): Position2D[] {
  return distributeSkadisHooks(width, height, {
    minEdgeDistance: options.edgeInset,
  });
}

/**
 * @deprecated Use distributeSkadisHooks instead
 */
export function skadisTwoHookPositions(
  spacing: number = SkadisGrid.Spacing
): Position2D[] {
  return [
    [-spacing / 2, 0],
    [spacing / 2, 0],
  ];
}

/**
 * A complete SKADIS mounting system with hooks and optional backing plate.
 */
export class SkadisMount extends AnchoredModel {
  readonly positions: readonly Position2D[];
  readonly hookConfig: SkadisHookConfig;
  readonly includeBackingPlate: boolean;
  readonly backingWidth: number;
  readonly backingHeight: number;

  constructor(config: {
    /** Positions for hooks (relative to center) */
    readonly positions: readonly Position2D[];
    /** Hook configuration */
    readonly hookConfig?: SkadisHookConfig;
    /** Include a connecting backing plate */
    readonly includeBackingPlate?: boolean;
    /** Backing plate dimensions (auto-calculated if not specified) */
    readonly backingWidth?: number;
    readonly backingHeight?: number;
  }) {
    super();
    this.positions = config.positions;
    this.hookConfig = config.hookConfig ?? {};
    this.includeBackingPlate = config.includeBackingPlate ?? false;

    // Calculate backing plate dimensions from hook positions
    const xs = this.positions.map((p) => p[0]);
    const ys = this.positions.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);

    this.backingWidth = config.backingWidth ?? maxX - minX + 20;
    this.backingHeight = config.backingHeight ?? maxY - minY + 20;
  }

  getBounds(): Bounds {
    const hook = new SkadisHook(this.hookConfig);
    const hookBounds = hook.getBounds();
    return {
      width: this.backingWidth,
      height: this.backingHeight,
      depth: hookBounds.depth,
    };
  }

  getAnchors(): Record<AnchorName, Anchor> {
    return computeBoxAnchors(this.getBounds());
  }

  render(): Geom3 {
    const geometries: Geom3[] = [];
    const hook = new SkadisHook(this.hookConfig);

    // Place hooks at all positions
    for (const [x, y] of this.positions) {
      geometries.push(translate([x, y, 0], hook.render()));
    }

    // Add backing plate if requested
    if (this.includeBackingPlate) {
      const plateThickness = this.hookConfig.backingThickness ?? 2;
      const plate = translate(
        [0, -plateThickness / 2, this.backingHeight / 2],
        cuboid({
          size: [this.backingWidth, plateThickness, this.backingHeight],
        })
      );
      geometries.push(plate);
    }

    return union(geometries);
  }

  /**
   * Renders cutouts for mounting this system flush to a surface.
   */
  renderMountingCutouts(): Geom3 {
    const hook = new SkadisHook(this.hookConfig);
    const cutouts: Geom3[] = [];

    for (const [x, y] of this.positions) {
      cutouts.push(translate([x, y, 0], hook.renderMountingCutout()));
    }

    return union(cutouts);
  }
}

/**
 * Factory functions for common SKADIS configurations.
 */
export const Skadis = {
  /**
   * Creates a standard single SKADIS hook.
   */
  hook(config?: SkadisHookConfig): SkadisHook {
    return new SkadisHook(config);
  },

  /**
   * Creates a mounting system with hooks distributed across a face.
   *
   * Hooks are automatically positioned at 40mm intervals (SKADIS grid),
   * centered relative to the face's center of mass.
   */
  mountForFace(width: number, height: number, config?: {
    hookConfig?: SkadisHookConfig;
    minEdgeDistance?: number;
  }): SkadisMount {
    const positions = distributeSkadisHooks(width, height, {
      minEdgeDistance: config?.minEdgeDistance,
    });

    return new SkadisMount({
      positions,
      hookConfig: config?.hookConfig,
      includeBackingPlate: true,
      backingWidth: width,
      backingHeight: height,
    });
  },

  /**
   * Distributes hooks along a face dimension, centering relative to mass.
   */
  distribute: distributeSkadisHooks,

  /**
   * @deprecated Use mountForFace instead
   */
  twoHookMount(config?: Omit<SkadisHookConfig, 'width'> & { hookWidth?: number }): SkadisMount {
    const hookWidth = config?.hookWidth ?? 10;
    return new SkadisMount({
      positions: skadisTwoHookPositions(),
      hookConfig: { ...config, width: hookWidth },
    });
  },

  /**
   * @deprecated Use mountForFace instead
   */
  distributedMount(width: number, height: number, config?: SkadisHookConfig): SkadisMount {
    return this.mountForFace(width, height, { hookConfig: config });
  },

  /**
   * @deprecated Use distribute instead
   */
  positions: skadisPositions,

  /**
   * @deprecated Use distribute instead
   */
  twoHookPositions: skadisTwoHookPositions,
} as const;

/**
 * Mixin to add SKADIS mounting capability to any AnchoredModel.
 *
 * Automatically distributes hooks along the specified face, centering them
 * relative to the face's center of mass for balanced mounting.
 */
export function withSkadisMounting<T extends AnchoredModel>(
  model: T,
  config: {
    /** Face to attach hooks to (default: 'back') */
    readonly face?: 'back' | 'front' | 'left' | 'right' | 'top' | 'bottom';
    /** Hook configuration */
    readonly hookConfig?: SkadisHookConfig;
    /** Minimum distance from edge (default: 15mm) */
    readonly minEdgeDistance?: number;
  } = {}
): Composite {
  const face = config.face ?? 'back';
  const hookConfig = config.hookConfig ?? {};

  const bounds = model.getBounds();

  // Determine face dimensions based on which face we're mounting to
  let faceWidth: number;
  let faceHeight: number;
  let offsetZ: number;

  switch (face) {
    case 'back':
    case 'front':
      faceWidth = bounds.width;
      faceHeight = bounds.height;
      offsetZ = face === 'back' ? -bounds.depth / 2 : bounds.depth / 2;
      break;
    case 'left':
    case 'right':
      faceWidth = bounds.depth;
      faceHeight = bounds.height;
      offsetZ = face === 'left' ? -bounds.width / 2 : bounds.width / 2;
      break;
    case 'top':
    case 'bottom':
      faceWidth = bounds.width;
      faceHeight = bounds.depth;
      offsetZ = face === 'bottom' ? -bounds.height / 2 : bounds.height / 2;
      break;
  }

  const mount = Skadis.mountForFace(faceWidth, faceHeight, {
    hookConfig,
    minEdgeDistance: config.minEdgeDistance,
  });

  const composite = new Composite();
  composite.add(model);

  // Place hooks on the specified face
  const hooks = mount.translate([0, 0, offsetZ]);
  composite.add(hooks);

  return composite;
}
