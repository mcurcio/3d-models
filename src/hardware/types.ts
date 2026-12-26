/**
 * Hardware types for screws and fasteners.
 * 
 * This module provides type definitions for various hardware components
 * following the `as const` pattern for enum-like values.
 * 
 * @module hardware
 */

import type { I3d } from '../core/index.js';

/**
 * Screw drive types
 */
export const ScrewDriveType = {
  Phillips: 'phillips',
  Torx: 'torx',
  Hex: 'hex',
  Slot: 'slot',
  None: 'none'
} as const;
export type ScrewDriveType = typeof ScrewDriveType[keyof typeof ScrewDriveType];

/**
 * Screw head types
 */
export const ScrewHeadType = {
  Countersunk: 'countersunk',
  Pan: 'pan',
  Round: 'round',
  Flat: 'flat',
  None: 'none'
} as const;
export type ScrewHeadType = typeof ScrewHeadType[keyof typeof ScrewHeadType];

/**
 * Screw tip types
 */
export const ScrewTipType = {
  Sharp: 'sharp',
  Flat: 'flat',
  SelfTapping: 'self-tapping',
  None: 'none'
} as const;
export type ScrewTipType = typeof ScrewTipType[keyof typeof ScrewTipType];

/**
 * Screw drive specification
 */
export interface IScrewDrive {
  readonly type: ScrewDriveType;
  readonly size: string;
}

/**
 * Screw head specification
 */
export interface IScrewHead {
  readonly type: ScrewHeadType;
  readonly diameter: number;
  readonly height: number;
}

/**
 * Screw shank (unthreaded portion)
 */
export interface IScrewShank {
  readonly diameter: number;
  readonly length: number;
}

/**
 * Screw thread specification
 */
export interface IScrewThreads {
  readonly diameter: number;
  readonly pitch?: number;
  readonly length: number;
}

/**
 * Screw tip specification
 */
export interface IScrewTip {
  readonly type: ScrewTipType;
}

/**
 * Complete screw specification with I3d
 */
export interface IScrew extends I3d {
  readonly drive?: IScrewDrive;
  readonly head: IScrewHead;
  readonly shank?: IScrewShank;
  readonly threads: IScrewThreads;
  readonly tip?: IScrewTip;
}

/**
 * 2D position type for mounting hole patterns
 */
export type Position2D = readonly [number, number];
