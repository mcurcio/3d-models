/**
 * Parameters of the gothic wand holder: a pointed-arch wall panel with raised gold
 * detail and lettering, carrying wands level in removable cradles.
 *
 * Frame: X = across, centred; Y = up, 0 = panel bottom; Z = out from the wall, 0 = back.
 * Parts print in this pose, back face down.
 */

import { gothicArchHalfWidthAt, type GothicArch } from '../ornament/index.js';

export interface WandHolderParams {
  /** Wands, one per row. */
  readonly wandCount?: number;
  /** Distance between rows. */
  readonly rowPitch?: number;
  /** Height of the lowest wand's centre. */
  readonly firstRowY?: number;
  /** Thickest handle that must clear its neighbours and the panel. */
  readonly maxHandleDiameter?: number;
  /** Centre-to-centre distance between the two cradles of a row. */
  readonly cradleSpacing?: number;
  /** Diameter of the cradle's round seat; thinner wands rest at its bottom. */
  readonly seatDiameter?: number;
  /** Panel front face to seat centre. */
  readonly standoff?: number;
  readonly panelWidth?: number;
  readonly panelThickness?: number;
  /** Height the gold detail stands above the panel. */
  readonly reliefHeight?: number;
  /** Lettering across the arch. */
  readonly title?: string;
  readonly titleWidth?: number;
}

export const WAND_HOLDER_DEFAULTS = {
  wandCount: 4,
  rowPitch: 42,
  firstRowY: 34,
  maxHandleDiameter: 32,
  cradleSpacing: 164,
  seatDiameter: 19,
  standoff: 20,
  panelWidth: 230,
  panelThickness: 6,
  reliefHeight: 1,
  title: 'Ollivanders',
  titleWidth: 172,
} as const satisfies Required<WandHolderParams>;

/** Fixed construction dimensions. */
export const CONSTRUCTION = {
  /** Gold border: distance in from the edge, and line width. */
  border: { inset: 7, width: 1.8 },
  /** Seam above the top wand's centre, and the gold lines either side of it. */
  seam: { aboveTopRow: 18, trimOffset: 2.2, trimWidth: 1.6 },
  /** Cradle section: wall round the seat, part width, and the flange that traps it behind the panel. */
  cradle: { wall: 4, width: 14, lipAbove: 2, flangeThickness: 2.2, flangeOverlap: 4 },
  /** Gap per side between a cradle or key and its opening. */
  fit: 0.15,
  /** Cradle flanges sit this far below the back face, so the panel still lies flat. */
  flangeSink: 0.3,
  /** Bow-tie keys glued across the back of the seam. */
  key: { xs: [-50, 0, 50], halfLength: 13, endWidth: 14, waist: 8, depth: 3 },
  /** Keyholes for a #8 pan-head screw. */
  keyhole: { xs: [-60, 60], aboveSeam: 30, headD: 9.5, shankD: 4.8, skin: 1.8, headDepth: 3, travel: 9 },
} as const;

export interface ResolvedWandHolder extends Required<WandHolderParams> {
  readonly arch: GothicArch;
  /** Wand centre heights, bottom to top. */
  readonly rowYs: readonly number[];
  readonly seamY: number;
  readonly titleBaselineY: number;
}

/** Defaults, derived landmarks and the checks that make a set of params buildable. */
export function resolveWandHolder(params: WandHolderParams = {}): ResolvedWandHolder {
  const p = { ...WAND_HOLDER_DEFAULTS, ...params };
  const rowYs = Array.from({ length: p.wandCount }, (_, i) => p.firstRowY + i * p.rowPitch);
  const seamY = p.firstRowY + (p.wandCount - 1) * p.rowPitch + CONSTRUCTION.seam.aboveTopRow;
  const springY = seamY + 17;
  const arch: GothicArch = {
    centreX: 0, halfWidth: p.panelWidth / 2, baseY: 0, springY, apexY: springY + p.panelWidth * 0.72,
  };
  const resolved = { ...p, arch, rowYs, seamY, titleBaselineY: seamY + 30 };

  const { border, cradle, fit, keyhole } = CONSTRUCTION;
  const fail = (message: string): never => { throw new Error(`wand holder: ${message}`); };
  if (!Number.isInteger(p.wandCount) || p.wandCount < 1) fail(`wandCount ${p.wandCount} must be a whole number of at least 1`);
  if (p.rowPitch < p.maxHandleDiameter + 4) fail(`rowPitch ${p.rowPitch} leaves under 4 mm between ${p.maxHandleDiameter} mm handles`);
  if (p.standoff < p.maxHandleDiameter / 2 + 2) fail(`standoff ${p.standoff} lets a ${p.maxHandleDiameter} mm handle touch the panel`);
  if (p.standoff < p.seatDiameter / 2 + cradle.wall) fail(`standoff ${p.standoff} is too short for a ${p.seatDiameter} mm seat`);
  if (p.firstRowY < p.seatDiameter / 2 + cradle.wall + cradle.flangeOverlap + border.inset) fail(`firstRowY ${p.firstRowY} runs the cradle off the panel`);
  const cradleEdge = p.cradleSpacing / 2 + cradle.width / 2 + fit;
  if (cradleEdge > p.panelWidth / 2 - border.inset - border.width - 2) fail(`cradleSpacing ${p.cradleSpacing} runs into the gold border`);
  if (p.panelThickness < keyhole.skin + keyhole.headDepth + 1) fail(`panelThickness ${p.panelThickness} is too thin for the screw keyholes`);
  const titleRoom = gothicArchHalfWidthAt(arch, resolved.titleBaselineY + 0.12 * p.titleWidth, border.inset + border.width) * 2;
  if (p.titleWidth > titleRoom - 6) fail(`titleWidth ${p.titleWidth} does not fit the ${titleRoom.toFixed(0)} mm inside the border`);
  return resolved;
}
