/**
 * Unit type system for type-safe geometric measurements.
 * 
 * This module provides branded types for length measurements (millimeters, inches)
 * and relative measurements (percentages). All lengths are normalized to millimeters
 * internally, but the branded types provide compile-time safety against mixing units.
 * 
 * @module units
 * @example
 * ```typescript
 * const width = mm(100);
 * const inset = pct(10);
 * const spacing = inches(0.5); // converts to mm internally
 * 
 * // Type-safe: mixing mm and inches is allowed (both are Length)
 * // But mixing Length with raw numbers requires explicit conversion
 * ```
 */

/**
 * Branded type representing a length in millimeters.
 * Use {@link mm} factory function to create values.
 */
export type MM = number & { readonly __brand: 'mm' };

/**
 * Branded type representing a length in inches.
 * Use {@link inches} factory function to create values.
 * Note: Internally normalized to millimeters.
 */
export type Inches = number & { readonly __brand: 'in' };

/**
 * Branded type representing a percentage value (0-100).
 * Use {@link pct} factory function to create values.
 */
export type Percent = number & { readonly __brand: '%' };

/**
 * Union type for absolute length measurements.
 * Either millimeters or inches (internally normalized to mm).
 */
export type Length = MM | Inches;

/**
 * Union type for offset values, which can be absolute (mm, inches)
 * or relative (percent of container dimension).
 */
export type Offset = Length | Percent;

/**
 * Type for spacing constraints, which must be absolute lengths
 * (percentages don't make sense for spacing between items).
 */
export type Spacing = Length;

/**
 * Interface representing the 3D bounds of a geometric object.
 * Used for resolving percentage offsets.
 */
export interface Bounds {
  /** Width of the object in millimeters (X dimension) */
  readonly width: number;
  /** Height of the object in millimeters (Y dimension) */
  readonly height: number;
  /** Depth of the object in millimeters (Z dimension) */
  readonly depth: number;
}
