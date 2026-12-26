import {
  getParameterDefinitions as unifiMountParameterDefinitions,
  unifiProMax16UnderDeskMount,
} from './models/unifi-pro-max-16-under-desk-mount.js';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';

// Re-export domain modules for convenient access
export * from './core/index.js';
export * from './units/index.js';
export * from './geometry/index.js';
export * from './patterns/index.js';
export * from './hardware/index.js';

interface ParameterDefinition {
  name: string;
  type: string;
  initial: number;
  caption: string;
}

interface Params {
  [key: string]: number;
}

/**
 * Main entry point for JSCAD
 * 
 * The main() function returns the geometry to render.
 * For parametric models, define getParameterDefinitions() to expose
 * adjustable parameters in compatible viewers (including MakerLab).
 */

export const getParameterDefinitions = (): ParameterDefinition[] => {
  return unifiMountParameterDefinitions()
}

export const main = (params: Params = {}): Geom3 => {
  return unifiProMax16UnderDeskMount(params)
}
