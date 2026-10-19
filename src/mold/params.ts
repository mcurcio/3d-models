/**
 * Split cylinder mold — typed configuration surface.
 *
 * Pure types + `const` data ONLY (zero geometry imports). Dimensions were
 * recovered from the sliced G-code of the source "molds standart 20 mm" Bambu
 * project (the 3mf carried no mesh): every size shares the same wall, flange,
 * ear and height values; only the cavity diameter changes.
 *
 * Frame of reference: Z up from the bed (0 = flange underside), the split plane
 * is Y = 0, a single half occupies Y >= 0, and the cavity axis is the Z axis.
 */

export interface SplitMoldParams {
  /** Cavity (casting) diameter in mm — the size the label names. */
  diameter?: number;
  /** Overall height including the flange (mm). */
  height?: number;
  /** Shell wall thickness around the cavity (mm). */
  wallThickness?: number;
  /** Radial reach of the flange and ears, measured from the cavity surface (mm). */
  flangeReach?: number;
  /** Base flange thickness (mm). */
  flangeThickness?: number;
  /** Thickness of each clamp ear along the split plane (mm). */
  earThickness?: number;
  /** Fillet where the ears meet the shell (mm, 0 = sharp). */
  earFillet?: number;
  /** Height of the raised size label glyphs (mm). */
  labelSize?: number;
  /** How far the label stands proud of the flange (mm, 0 = no label). */
  labelRelief?: number;
  /** Gap between the two halves on the print bed (mm). */
  printGap?: number;
  /** Facets around the cavity. */
  fn?: number;
}

export type ResolvedSplitMoldParams = Required<SplitMoldParams>;

export const DEFAULTS: ResolvedSplitMoldParams = {
  diameter: 75,
  height: 83,
  wallThickness: 3,
  flangeReach: 20,
  flangeThickness: 3,
  earThickness: 2.8,
  earFillet: 2,
  labelSize: 9,
  labelRelief: 1,
  printGap: 5,
  fn: 128,
};

/** Cavity diameters (mm) the source project shipped, in its print order. */
export const SOURCE_SIZES_MM = [
  90, 45, 85, 35, 40, 30, 80, 75, 70, 60, 65, 55,
] as const;
