/**
 * Screw implementations and factory functions.
 * 
 * @module hardware
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { Model3d } from '../core/index.js';
import {
  ScrewDriveType,
  ScrewHeadType,
  ScrewTipType,
  type IScrew,
  type IScrewDrive,
  type IScrewHead,
  type IScrewShank,
  type IScrewThreads,
  type IScrewTip,
  type Position2D
} from './types.js';

const { cylinder } = modeling.primitives;
const { union } = modeling.booleans;
const { translate: jscadTranslate } = modeling.transforms;

/** Concrete screw head implementation */
export class ScrewHead extends Model3d implements IScrewHead {
  readonly type: ScrewHeadType;
  readonly diameter: number;
  readonly height: number;

  constructor(type: ScrewHeadType, diameter: number, height: number) {
    super();
    this.type = type;
    this.diameter = diameter;
    this.height = height;
  }

  render(): Geom3 {
    return cylinder({ radius: this.diameter / 2, height: this.height });
  }
}

/** Concrete screw shank implementation */
export class ScrewShank extends Model3d implements IScrewShank {
  readonly diameter: number;
  readonly length: number;

  constructor(diameter: number, length: number) {
    super();
    this.diameter = diameter;
    this.length = length;
  }

  render(): Geom3 {
    return cylinder({ radius: this.diameter / 2, height: this.length });
  }
}

/** Concrete screw threads implementation */
export class ScrewThreads extends Model3d implements IScrewThreads {
  readonly diameter: number;
  readonly pitch?: number;
  readonly length: number;

  constructor(diameter: number, length: number, pitch?: number) {
    super();
    this.diameter = diameter;
    this.length = length;
    this.pitch = pitch;
  }

  render(): Geom3 {
    return cylinder({ radius: this.diameter / 2, height: this.length });
  }
}

/** Concrete screw tip implementation */
export class ScrewTip extends Model3d implements IScrewTip {
  readonly type: ScrewTipType;

  constructor(type: ScrewTipType) {
    super();
    this.type = type;
  }

  render(): Geom3 {
    switch (this.type) {
      case ScrewTipType.Sharp:
      case ScrewTipType.SelfTapping:
        return cylinder({ radius: 0.5, height: 1 });
      case ScrewTipType.Flat:
      case ScrewTipType.None:
      default:
        return cylinder({ radius: 0.1, height: 0.1 });
    }
  }
}

/** Concrete screw drive implementation */
export class ScrewDrive implements IScrewDrive {
  readonly type: ScrewDriveType;
  readonly size: string;

  constructor(type: ScrewDriveType, size: string) {
    this.type = type;
    this.size = size;
  }
}

/** Concrete Screw class implementing IScrew */
export class Screw extends Model3d implements IScrew {
  readonly drive?: ScrewDrive;
  readonly head: ScrewHead;
  readonly shank?: ScrewShank;
  readonly threads: ScrewThreads;
  readonly tip?: ScrewTip;

  constructor(config: {
    drive?: ScrewDrive;
    head: ScrewHead;
    shank?: ScrewShank;
    threads: ScrewThreads;
    tip?: ScrewTip;
  }) {
    super();
    this.drive = config.drive;
    this.head = config.head;
    this.shank = config.shank;
    this.threads = config.threads;
    this.tip = config.tip;
  }

  render(): Geom3 {
    let geometry = this.threads.render();
    let currentZ = this.threads.length;

    if (this.shank) {
      geometry = union(geometry, this.shank.translate([0, 0, currentZ]).render());
      currentZ += this.shank.length;
    }

    geometry = union(geometry, this.head.translate([0, 0, currentZ]).render());

    if (this.tip) {
      geometry = union(this.tip.translate([0, 0, -0.5]).render(), geometry);
    }

    return geometry;
  }

  renderHole(clearance: number = 0.2): Geom3 {
    const holeRadius = (this.threads.diameter / 2) + clearance;
    const holeHeight = this.threads.length + (this.shank?.length ?? 0);

    let hole = cylinder({ radius: holeRadius, height: holeHeight });

    if (this.head.type === ScrewHeadType.Countersunk) {
      const headRadius = (this.head.diameter / 2) + clearance;
      const headHeight = this.head.height;
      hole = union(
        hole,
        new ScrewHead(ScrewHeadType.Countersunk, headRadius * 2, headHeight)
          .translate([0, 0, holeHeight])
          .render()
      );
    }

    return hole;
  }
}

/** ScrewBuilder for fluent construction of screws */
export class ScrewBuilder {
  private drive?: ScrewDrive;
  private head?: ScrewHead;
  private shank?: ScrewShank;
  private threads?: ScrewThreads;
  private tip?: ScrewTip;

  withDrive(type: ScrewDriveType, size: string): this {
    this.drive = new ScrewDrive(type, size);
    return this;
  }

  withHead(type: ScrewHeadType, diameter: number, height: number): this {
    this.head = new ScrewHead(type, diameter, height);
    return this;
  }

  withShank(diameter: number, length: number): this {
    this.shank = new ScrewShank(diameter, length);
    return this;
  }

  withThreads(diameter: number, length: number, pitch?: number): this {
    this.threads = new ScrewThreads(diameter, length, pitch);
    return this;
  }

  withTip(type: ScrewTipType): this {
    this.tip = new ScrewTip(type);
    return this;
  }

  build(): Screw {
    if (!this.threads) throw new Error('Threads are required');
    if (!this.head) throw new Error('Head is required');

    return new Screw({
      drive: this.drive,
      head: this.head,
      shank: this.shank,
      threads: this.threads,
      tip: this.tip
    });
  }
}

/** Factory functions for standard screws */
export const Screws = {
  m3Countersunk(length: number = 10): Screw {
    return new ScrewBuilder()
      .withThreads(3, length)
      .withHead(ScrewHeadType.Countersunk, 5, 2)
      .build();
  },

  m3Pan(length: number = 10): Screw {
    return new ScrewBuilder()
      .withThreads(3, length)
      .withHead(ScrewHeadType.Pan, 5.5, 2.5)
      .build();
  },

  m4Countersunk(length: number = 10): Screw {
    return new ScrewBuilder()
      .withThreads(4, length)
      .withHead(ScrewHeadType.Countersunk, 7, 2.5)
      .build();
  },

  m4Pan(length: number = 10): Screw {
    return new ScrewBuilder()
      .withThreads(4, length)
      .withHead(ScrewHeadType.Pan, 7.5, 3)
      .build();
  }
};

/** Create a countersunk screw hole */
export function countersunkScrewHole(
  threadDiameter: number,
  headDiameter: number,
  headDepth: number,
  depth: number
): Geom3 {
  const screw = new ScrewBuilder()
    .withThreads(threadDiameter, depth)
    .withHead(ScrewHeadType.Countersunk, headDiameter, headDepth)
    .build();
  return screw.renderHole();
}

/** Standard M3 countersunk screw hole */
export function m3Countersunk(depth: number = 10): Geom3 {
  return Screws.m3Countersunk(depth).renderHole();
}

/** Standard M3 cylindrical screw hole */
export function m3Screw(depth: number = 10): Geom3 {
  return cylinder({ radius: 1.75, height: depth });
}

/** Create an array of mounting holes at specified positions */
export function mountingHoles(
  positions: readonly Position2D[],
  holeFn: (depth: number) => Geom3,
  depth: number = 10
): Geom3 {
  return union(
    positions.map(([x, y]) => jscadTranslate([x, y, 0], holeFn(depth)))
  );
}

/** Standard mounting hole patterns */
export const holePatterns = {
  fourCorners: (width: number, height: number, inset: number = 5): Position2D[] => [
    [-width / 2 + inset, -height / 2 + inset],
    [width / 2 - inset, -height / 2 + inset],
    [width / 2 - inset, height / 2 - inset],
    [-width / 2 + inset, height / 2 - inset]
  ],

  linearX: (count: number, spacing: number, y: number = 0): Position2D[] =>
    Array.from({ length: count }, (_, i): Position2D => [
      (i - (count - 1) / 2) * spacing,
      y
    ]),

  linearY: (count: number, spacing: number, x: number = 0): Position2D[] =>
    Array.from({ length: count }, (_, i): Position2D => [
      x,
      (i - (count - 1) / 2) * spacing
    ])
};

// Re-export types
export {
  ScrewDriveType,
  ScrewHeadType,
  ScrewTipType,
  type Position2D
};
