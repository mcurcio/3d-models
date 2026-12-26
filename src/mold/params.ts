/**
 * Split cylinder mold — typed configuration surface.
 *
 * Pure types + `const` data ONLY (zero geometry imports). Dimensions were
 * recovered from the sliced G-code of the source "molds standart 20 mm" Bambu
 * project (the 3mf carried no mesh): every size shares the same wall, flange,
 * ear and height values; only the cavity diameter changes.
 *
 * The assembly adds a base plate (not in the source, whose bottom was open):
 * a tongue ring on the plate seats in a groove under the shell flange, sealing
 * the floor against thin resins and centring the two halves. The plate sits on
 * a separate open riser (ring + spokes) that lifts it to `baseHeight`, leaving
 * room under its rim for binder-clip legs; pins on the riser locate the plate's
 * flat underside. Both print without supports.
 *
 * Frame of reference: Z up from the bed (0 = flange underside), the split plane
 * is Y = 0, a single half occupies Y >= 0, and the cavity axis is the Z axis.
 */

/** Which seam of the closed mold: the +X ear pair ('right') or the -X pair ('left'). */
export type MoldSide = 'left' | 'right';

/**
 * A round pass-through for a cable, centred on a seam so each half carries a half-round
 * notch in the wall and the halves close around the cable. Beyond the wall the ears are
 * relieved under a roof that slopes up at 45° from the hole's top to the ear tip, so the
 * ear above the opening prints without support.
 */
export interface CableGap {
  side: MoldSide;
  /** Height of the hole centre above the casting floor (the flange underside), mm. */
  z: number;
  /** Hole diameter (mm) — cable diameter plus whatever room the sealant needs. */
  diameter: number;
}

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
  /** Base plate thickness under the cavity (mm). */
  baseThickness?: number;
  /**
   * Total base height, plate plus riser (mm) — the casting floor's height. The riser
   * lifts the plate so binder clips on its edge hang clear of the table.
   */
  baseHeight?: number;
  /** How far the riser's outer wall sits in from the plate's edge — the clips' reach (mm). */
  riserInset?: number;
  /** Riser outer ring wall thickness (mm). */
  riserWall?: number;
  /** Number of spokes from the riser's hub to its ring; they carry the plate. */
  riserSpokes?: number;
  /** Spoke thickness (mm). */
  spokeThickness?: number;
  /** Locating pins on the riser's top that drop into holes under the plate (0 = none). */
  riserPins?: number;
  /** Pin diameter (mm). */
  pinDiameter?: number;
  /** Pin height above the riser's top (mm). */
  pinHeight?: number;
  /** Room per side between a pin and its hole, which is also this much deeper (mm). */
  pinClearance?: number;
  /** Width of the seal tongue standing on the base plate (mm). */
  tongueWidth?: number;
  /** Height of the seal tongue; the flange groove takes it from below (mm). */
  tongueHeight?: number;
  /** Radial distance from the shell's outer wall to the tongue centreline (mm). */
  sealOffset?: number;
  /** Extra room per side in the groove, for a bead of sealant (mm). */
  sealClearance?: number;
  /** Cable pass-throughs on the seams, any number per side (code-only; not a viewer knob). */
  cableGaps?: readonly CableGap[];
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
  baseThickness: 3,
  baseHeight: 20,
  riserInset: 15,
  riserWall: 2.4,
  riserSpokes: 6,
  spokeThickness: 2,
  riserPins: 3,
  pinDiameter: 3,
  pinHeight: 1.5,
  pinClearance: 0.2,
  tongueWidth: 2,
  tongueHeight: 1.5,
  sealOffset: 3,
  sealClearance: 0.2,
  cableGaps: [],
  fn: 128,
};

/** Cavity diameters (mm) the source project shipped, in its print order. */
export const SOURCE_SIZES_MM = [
  90, 45, 85, 35, 40, 30, 80, 75, 70, 60, 65, 55,
] as const;
