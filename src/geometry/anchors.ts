/**
 * Anchor system for relative positioning of 3D objects.
 * 
 * Anchors define named attachment points on geometric objects (center, corners, edges, faces),
 * enabling declarative positioning like "place screw at top-right corner, inset by 5mm".
 * 
 * The anchor system is inspired by BOSL2 (Belfry OpenSCAD Library v2) and provides
 * a robust foundation for assembling 3D models without hardcoding coordinates.
 * 
 * @module geometry
 */

import type { Bounds } from '../units/index.js';

/**
 * Named anchor points available on 3D objects.
 * 
 * The naming convention follows compass directions in 3D space:
 * - Cardinal directions: top/bottom (Y axis), left/right (X axis), front/back (Z axis)
 * - Corners: Combine three directions (e.g., 'top-right-front')
 * - Edges: Combine two directions (e.g., 'top-left')
 * - Center: The centroid of the object
 * 
 * Coordinate system convention:
 * - X: left (-) to right (+)
 * - Y: bottom (-) to top (+)
 * - Z: back (-) to front (+)
 */
export type AnchorName =
  // Center
  | 'center'
  // Faces (6)
  | 'top' | 'bottom'
  | 'left' | 'right'
  | 'front' | 'back'
  // Corners (8) - specify with 3 directions
  | 'top-left-front' | 'top-right-front' | 'bottom-left-front' | 'bottom-right-front'
  | 'top-left-back' | 'top-right-back' | 'bottom-left-back' | 'bottom-right-back'
  // Edges (12) - specify with 2 directions
  | 'top-left' | 'top-right' | 'top-front' | 'top-back'
  | 'bottom-left' | 'bottom-right' | 'bottom-front' | 'bottom-back'
  | 'left-front' | 'left-back' | 'right-front' | 'right-back';

/**
 * Represents a named anchor point on a 3D object.
 * 
 * An anchor defines:
 * - The point in local coordinates where attachment occurs
 * - The normal vector indicating the attachment orientation
 * 
 * When two objects are anchored together, their anchor points are aligned,
 * and optionally their normals are aligned based on orientation settings.
 */
export interface Anchor {
  /** The name of this anchor (e.g., 'top-right', 'center') */
  readonly name: AnchorName;
  
  /** 
   * The anchor point in local object coordinates (millimeters).
   * This is the point where the object attaches to other objects.
   */
  readonly point: readonly [number, number, number];
  
  /** 
   * The normal vector at this anchor point.
   * Indicates the "outward" direction for orientation purposes.
   */
  readonly normal: readonly [number, number, number];
}

/**
 * Interface for objects that can provide named anchors.
 * 
 * Implement this interface to make your 3D models "anchorable,"
 * enabling them to be positioned relative to each other using
 * semantic names instead of coordinates.
 */
export interface Anchorable {
  /**
   * Returns a record of all named anchors available on this object.
   * 
   * @returns A record mapping anchor names to their definitions
   */
  getAnchors(): Record<AnchorName, Anchor>;
  
  /**
   * Returns the 3D bounds of this object.
   * Used for resolving percentage-based offsets.
   * 
   * @returns The width, height, and depth in millimeters
   */
  getBounds(): Bounds;
}

/**
 * Standard normal vectors for face directions.
 * Used when computing anchor normals.
 */
export const NORMALS = {
  top: [0, 1, 0] as const,
  bottom: [0, -1, 0] as const,
  left: [-1, 0, 0] as const,
  right: [1, 0, 0] as const,
  front: [0, 0, 1] as const,
  back: [0, 0, -1] as const,
  center: [0, 0, 1] as const,
} as const;

/**
 * Computes the standard set of anchors for a rectangular prism (box-shaped) object.
 * 
 * This is the most common case - objects with rectangular bounds that have
 * standard faces, corners, and edges.
 * 
 * @param bounds - The width, height, and depth of the object
 * @param center - The center point in local coordinates (defaults to origin)
 * @returns A complete record of all 27 standard anchors
 */
export function computeBoxAnchors(
  bounds: Bounds,
  center: readonly [number, number, number] = [0, 0, 0]
): Record<AnchorName, Anchor> {
  const { width, height, depth } = bounds;
  const [cx, cy, cz] = center;
  
  const hw = width / 2;
  const hh = height / 2;
  const hd = depth / 2;
  
  const anchors: Partial<Record<AnchorName, Anchor>> = {};
  
  // Center
  anchors['center'] = {
    name: 'center',
    point: [cx, cy, cz],
    normal: NORMALS.center
  };
  
  // Faces (6)
  anchors['top'] = { name: 'top', point: [cx, cy + hh, cz], normal: NORMALS.top };
  anchors['bottom'] = { name: 'bottom', point: [cx, cy - hh, cz], normal: NORMALS.bottom };
  anchors['left'] = { name: 'left', point: [cx - hw, cy, cz], normal: NORMALS.left };
  anchors['right'] = { name: 'right', point: [cx + hw, cy, cz], normal: NORMALS.right };
  anchors['front'] = { name: 'front', point: [cx, cy, cz + hd], normal: NORMALS.front };
  anchors['back'] = { name: 'back', point: [cx, cy, cz - hd], normal: NORMALS.back };
  
  // Corners (8)
  const corners: Array<[string, string, string, readonly [number, number, number]]> = [
    ['top', 'left', 'front', [cx - hw, cy + hh, cz + hd]],
    ['top', 'right', 'front', [cx + hw, cy + hh, cz + hd]],
    ['bottom', 'left', 'front', [cx - hw, cy - hh, cz + hd]],
    ['bottom', 'right', 'front', [cx + hw, cy - hh, cz + hd]],
    ['top', 'left', 'back', [cx - hw, cy + hh, cz - hd]],
    ['top', 'right', 'back', [cx + hw, cy + hh, cz - hd]],
    ['bottom', 'left', 'back', [cx - hw, cy - hh, cz - hd]],
    ['bottom', 'right', 'back', [cx + hw, cy - hh, cz - hd]],
  ];
  
  for (const [v, h, d, point] of corners) {
    const name = `${v}-${h}-${d}` as AnchorName;
    const vNorm = v === 'top' ? NORMALS.top : NORMALS.bottom;
    const hNorm = h === 'left' ? NORMALS.left : NORMALS.right;
    const dNorm = d === 'front' ? NORMALS.front : NORMALS.back;
    const normal: [number, number, number] = [
      (vNorm[0] + hNorm[0] + dNorm[0]) / 3,
      (vNorm[1] + hNorm[1] + dNorm[1]) / 3,
      (vNorm[2] + hNorm[2] + dNorm[2]) / 3
    ];
    anchors[name] = { name, point, normal };
  }
  
  // Edges (12)
  const edges: Array<[string, string, readonly [number, number, number], readonly [number, number, number]]> = [
    ['top', 'left', [cx - hw, cy + hh, cz], NORMALS.left],
    ['top', 'right', [cx + hw, cy + hh, cz], NORMALS.right],
    ['top', 'front', [cx, cy + hh, cz + hd], NORMALS.front],
    ['top', 'back', [cx, cy + hh, cz - hd], NORMALS.back],
    ['bottom', 'left', [cx - hw, cy - hh, cz], NORMALS.left],
    ['bottom', 'right', [cx + hw, cy - hh, cz], NORMALS.right],
    ['bottom', 'front', [cx, cy - hh, cz + hd], NORMALS.front],
    ['bottom', 'back', [cx, cy - hh, cz - hd], NORMALS.back],
    ['left', 'front', [cx - hw, cy, cz + hd], [(-1 + 0) / 2, 0, (1 + 0) / 2]],
    ['left', 'back', [cx - hw, cy, cz - hd], [(-1 + 0) / 2, 0, (-1 + 0) / 2]],
    ['right', 'front', [cx + hw, cy, cz + hd], [(1 + 0) / 2, 0, (1 + 0) / 2]],
    ['right', 'back', [cx + hw, cy, cz - hd], [(1 + 0) / 2, 0, (-1 + 0) / 2]],
  ];
  
  for (const [dir1, dir2, point, normal] of edges) {
    const name = `${dir1}-${dir2}` as AnchorName;
    anchors[name] = { name, point, normal };
  }
  
  return anchors as Record<AnchorName, Anchor>;
}

/**
 * Type guard to check if a string is a valid AnchorName.
 * 
 * @param name - The string to check
 * @returns True if the string is a valid anchor name
 */
export function isAnchorName(name: string): name is AnchorName {
  const validAnchors: readonly string[] = [
    'center',
    'top', 'bottom', 'left', 'right', 'front', 'back',
    'top-left-front', 'top-right-front', 'bottom-left-front', 'bottom-right-front',
    'top-left-back', 'top-right-back', 'bottom-left-back', 'bottom-right-back',
    'top-left', 'top-right', 'top-front', 'top-back',
    'bottom-left', 'bottom-right', 'bottom-front', 'bottom-back',
    'left-front', 'left-back', 'right-front', 'right-back'
  ];
  return validAnchors.includes(name);
}
