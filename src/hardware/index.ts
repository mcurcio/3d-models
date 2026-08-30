/**
 * Hardware module exports.
 * 
 * Re-exports all hardware-related types and classes.
 * 
 * @example
 * ```typescript
 * import { Screw, Screws, ScrewBuilder, ScrewHeadType } from '../hardware/index.js';
 * ```
 */

export type { IScrew, IScrewDrive, IScrewHead, IScrewShank, IScrewThreads, IScrewTip, Position2D } from './types.js';
export { ScrewDriveType, ScrewHeadType, ScrewTipType } from './types.js';
export {
  Screw,
  ScrewHead,
  ScrewShank,
  ScrewThreads,
  ScrewTip,
  ScrewDrive,
  ScrewBuilder,
  Screws,
  countersunkScrewHole,
  m3Countersunk,
  m3Screw,
  mountingHoles,
  holePatterns
} from './screws.js';
export type { SkadisHookConfig } from './skadis.js';
export {
  SkadisGrid,
  SkadisHook,
  SkadisMount,
  distributeSkadisHooks,
  skadisPositions,
  skadisTwoHookPositions,
  Skadis,
  withSkadisMounting
} from './skadis.js';
