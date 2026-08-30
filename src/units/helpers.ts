/**
 * Unit helper functions and factories.
 * 
 * This module provides factory functions for creating branded unit values
 * and utility functions for resolving offsets to absolute millimeters.
 * 
 * @module units
 */

import type { MM, Inches, Percent, Length, Offset, Spacing, Bounds } from './types.js';

/**
 * Factory function to create a millimeter value.
 * 
 * @param n - The length in millimeters
 * @returns A branded MM value
 * 
 * @example
 * ```typescript
 * const width = mm(100);
 * const holeDiameter = mm(3);
 * ```
 */
export function mm(n: number): MM {
  return n as MM;
}

/**
 * Factory function to create an inch value.
 * Internally converts to millimeters (1 inch = 25.4 mm).
 * 
 * @param n - The length in inches
 * @returns A branded Inches value (internally MM)
 * 
 * @example
 * ```typescript
 * const width = inches(4); // 101.6 mm
 * ```
 */
export function inches(n: number): MM {
  return (n * 25.4) as MM;
}

/**
 * Factory function to create a percentage value.
 * Clamps input to valid range [0, 100].
 * 
 * @param n - The percentage (0-100)
 * @returns A branded Percent value
 * 
 * @example
 * ```typescript
 * const inset = pct(10); // 10%
 * const half = pct(50);  // 50%
 * ```
 */
export function pct(n: number): Percent {
  return Math.max(0, Math.min(100, n)) as Percent;
}

/**
 * Resolves an offset value to an absolute millimeter value.
 * 
 * For absolute lengths (MM, Inches), returns the normalized value directly.
 * For percentages, calculates the percentage of the corresponding bound dimension.
 * 
 * @param offset - The offset to resolve (absolute or relative)
 * @param bounds - The container bounds for percentage resolution
 * @param axis - Which axis/dimension to use for percentage calculation
 * @returns The resolved offset in millimeters
 * 
 * @example
 * ```typescript
 * const bounds = { width: 100, height: 50, depth: 10 };
 * resolveOffset(mm(10), bounds, 'x');     // 10
 * resolveOffset(pct(10), bounds, 'x');    // 10 (10% of 100)
 * resolveOffset(pct(20), bounds, 'y');    // 10 (20% of 50)
 * ```
 */
export function resolveOffset(
  offset: Offset,
  bounds: Bounds,
  axis: 'x' | 'y' | 'z'
): number {
  if (isPercent(offset)) {
    const dimension = axis === 'x' ? bounds.width : axis === 'y' ? bounds.height : bounds.depth;
    return (offset / 100) * dimension;
  }
  return offset as number;
}

/**
 * Type guard to check if an offset is a percentage.
 */
function isPercent(offset: Offset): offset is Percent {
  return typeof offset === 'number' && offset >= 0 && offset <= 100 && offset <= 100;
}

/**
 * Resolves a spacing constraint to an absolute millimeter value.
 * Unlike offsets, spacing must always be absolute (no percentages).
 * 
 * @param spacing - The spacing value (must be Length, not Percent)
 * @returns The spacing in millimeters
 * 
 * @example
 * ```typescript
 * resolveSpacing(mm(10));  // 10
 * resolveSpacing(inches(1)); // 25.4
 * ```
 */
export function resolveSpacing(spacing: Spacing): number {
  return spacing as number;
}

/**
 * Creates a 3D offset tuple with type-safe units.
 * 
 * @param x - Offset along X axis (mm, inches, or percent)
 * @param y - Offset along Y axis (mm, inches, or percent)
 * @param z - Offset along Z axis (mm, inches, or percent)
 * @returns A tuple of offsets for use in positioning
 * 
 * @example
 * ```typescript
 * const offset = offset3d(mm(5), mm(5), pct(10));
 * ```
 */
export function offset3d(x: Offset, y: Offset, z: Offset): [Offset, Offset, Offset] {
  return [x, y, z];
}

/**
 * Creates a 2D offset tuple (Z = 0) with type-safe units.
 * 
 * @param x - Offset along X axis (mm, inches, or percent)
 * @param y - Offset along Y axis (mm, inches, or percent)
 * @returns A tuple of offsets for use in positioning
 * 
 * @example
 * ```typescript
 * const inset = offset2d(mm(5), mm(5));
 * ```
 */
export function offset2d(x: Offset, y: Offset): [Offset, Offset, Offset] {
  return [x, y, mm(0)];
}

/**
 * Resolves a 3D offset tuple to absolute millimeter values.
 * 
 * @param offsets - Tuple of [x, y, z] offsets
 * @param bounds - Container bounds for percentage resolution
 * @returns Tuple of resolved offsets in millimeters
 */
export function resolveOffset3d(
  offsets: readonly [Offset, Offset, Offset],
  bounds: Bounds
): [number, number, number] {
  return [
    resolveOffset(offsets[0], bounds, 'x'),
    resolveOffset(offsets[1], bounds, 'y'),
    resolveOffset(offsets[2], bounds, 'z')
  ];
}
