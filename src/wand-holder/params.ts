/**
 * Parameters of the gothic wand holder: a pointed-arch wall panel with raised gold
 * detail and lettering, carrying wands level in removable cradles.
 *
 * Frame: X = across, centred; Y = up, 0 = panel bottom; Z = out from the wall, 0 = back.
 * Parts print in this pose, back face down.
 */

import modeling from '@jscad/modeling';
import type { Geom2 } from '@jscad/modeling/src/geometries/geom2';
import { gothicArchHalfWidthAt, gothicArchPoints, type GothicArch } from '../ornament/index.js';
import { outlinedText } from '../text/index.js';

const { measureAggregateBoundingBox } = modeling.measurements;

/** A cradle's round seat. */
export interface CradleSeat {
  /** Inside diameter: the thickest wand it takes. Thinner ones rest at its bottom. */
  readonly diameter: number;
  /** Typical wand diameter here; one of this size lies exactly on the row's centre line. */
  readonly wandDiameter: number;
}

export interface WandHolderParams {
  /** Wands, one per row. */
  readonly wandCount?: number;
  /** Distance between rows. */
  readonly rowPitch?: number;
  /** Height of the lowest wand's centre. */
  readonly firstRowY?: number;
  /** Widest handle, across its widest direction, that must clear its neighbours and the panel. */
  readonly maxHandleDiameter?: number;
  /**
   * Centre-to-centre distance between a row's two cradles: a narrow one for the shaft on the
   * left and a wide one for the handle on the right. A wand whose handle rests on its middle
   * in the wide cradle cannot tip: the shaft's weight keeps the balance point between the two.
   */
  readonly cradleSpacing?: number;
  /** The narrow and wide cradles' seats. */
  readonly shaftSeat?: CradleSeat;
  readonly handleSeat?: CradleSeat;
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
  rowPitch: 48,
  firstRowY: 34,
  // The widest measured handle is an irregular snake, about 40 x 25 mm.
  maxHandleDiameter: 40,
  cradleSpacing: 190,
  shaftSeat: { diameter: 14, wandDiameter: 8 },
  handleSeat: { diameter: 44, wandDiameter: 24 },
  standoff: 27,
  panelWidth: 230,
  panelThickness: 6,
  reliefHeight: 1,
  title: 'Ollivanders',
  titleWidth: 172,
} as const satisfies Required<WandHolderParams>;

/** Fixed construction dimensions. */
export const CONSTRUCTION = {
  /** Widest the loose parts may spread on one print plate. */
  plateWidth: 240,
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
  /** Window sills above the title's baseline, and the least gap around the title and windows. */
  tracery: { aboveTitle: 33, clearance: 2 },
  /** Keyholes for a #8 pan-head screw. */
  keyhole: { xs: [-60, 60], aboveSeam: 30, headD: 9.5, shankD: 4.8, skin: 1.8, headDepth: 3, travel: 9 },
} as const;

export interface ResolvedWandHolder extends Required<WandHolderParams> {
  readonly arch: GothicArch;
  /** Wand centre heights, bottom to top. */
  readonly rowYs: readonly number[];
  readonly seamY: number;
  readonly titleBaselineY: number;
  /** Title glyphs, baseline at y = 0. */
  readonly titleGlyphs: readonly Geom2[];
  /** The three windows above the title: centre, left, right. */
  readonly windows: readonly GothicArch[];
}

/** Heights of a cradle's parts relative to the row's centre line. */
export function cradleHeights(seat: CradleSeat): { seatCentre: number; bottom: number; top: number } {
  const seatCentre = (seat.diameter - seat.wandDiameter) / 2;
  return {
    seatCentre,
    bottom: -(seat.wandDiameter / 2 + CONSTRUCTION.cradle.wall),
    top: seatCentre + CONSTRUCTION.cradle.lipAbove,
  };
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
  const titleBaselineY = seamY + 30;
  const sill = titleBaselineY + CONSTRUCTION.tracery.aboveTitle;
  const windows: GothicArch[] = [
    { centreX: 0, halfWidth: 24, baseY: sill, springY: sill + 27, apexY: sill + 72 },
    ...[-51, 51].map((centreX) => ({ centreX, halfWidth: 21, baseY: sill, springY: sill + 16, apexY: sill + 50 })),
  ];
  const titleGlyphs = outlinedText({ text: p.title, font: 'imFellEnglishSC', width: p.titleWidth });
  const resolved = { ...p, arch, rowYs, seamY, titleBaselineY, titleGlyphs, windows };

  const { border, cradle, fit, key, keyhole, tracery } = CONSTRUCTION;
  const fail = (message: string): never => { throw new Error(`wand holder: ${message}`); };
  if (!Number.isInteger(p.wandCount) || p.wandCount < 1) fail(`wandCount ${p.wandCount} must be a whole number of at least 1`);
  for (const [name, seat] of Object.entries({ shaftSeat: p.shaftSeat, handleSeat: p.handleSeat })) {
    if (!(seat.wandDiameter > 0 && seat.wandDiameter <= seat.diameter)) fail(`${name} wandDiameter ${seat.wandDiameter} must be above 0 and at most its diameter ${seat.diameter}`);
    const { bottom, top } = cradleHeights(seat);
    // A cradle's opening behind the panel, plus 4 mm of panel left between rows.
    const pitch = top - bottom + 2 * (cradle.flangeOverlap + fit) + 4;
    if (p.rowPitch < pitch) fail(`rowPitch ${p.rowPitch} must be at least ${pitch.toFixed(1)} for the ${name}`);
    if (p.standoff < seat.diameter / 2 + cradle.wall) fail(`standoff ${p.standoff} is too short for the ${name}`);
    if (p.firstRowY + bottom - cradle.flangeOverlap < border.inset) fail(`firstRowY ${p.firstRowY} runs the ${name} off the panel`);
    if (top + cradle.flangeOverlap + fit > CONSTRUCTION.seam.aboveTopRow - 1) fail(`the ${name} runs into the panel seam`);
  }
  if (p.maxHandleDiameter > p.handleSeat.diameter) fail(`handleSeat ${p.handleSeat.diameter} is narrower than a ${p.maxHandleDiameter} mm handle`);
  // A handle resting at the seat's bottom, under the cradle of the row above.
  const handlePitch = p.maxHandleDiameter + cradle.wall + 4;
  if (p.rowPitch < handlePitch) fail(`rowPitch ${p.rowPitch} leaves under 4 mm above a ${p.maxHandleDiameter} mm handle; use at least ${handlePitch}`);
  const cradleEdge = p.cradleSpacing / 2 + cradle.width / 2 + fit;
  if (cradleEdge > p.panelWidth / 2 - border.inset - border.width - 2) fail(`cradleSpacing ${p.cradleSpacing} runs into the gold border`);
  const minSpacing = 2 * (Math.max(...key.xs) + key.endWidth / 2 + cradle.width / 2 + 2 * fit + 2);
  if (p.cradleSpacing < minSpacing) fail(`cradleSpacing ${p.cradleSpacing} must be at least ${minSpacing.toFixed(1)} to clear the seam keys`);
  if (p.panelThickness < keyhole.skin + keyhole.headDepth + 1) fail(`panelThickness ${p.panelThickness} is too thin for the screw keyholes`);
  const inside = border.inset + border.width + tracery.clearance;
  const [[, titleBottom], [, titleTop]] = measureAggregateBoundingBox([...titleGlyphs]);
  if (titleTop > tracery.aboveTitle - tracery.clearance) fail(`title '${p.title}' is ${titleTop.toFixed(0)} mm tall at width ${p.titleWidth} and runs into the windows; reduce titleWidth`);
  const titleRoom = 2 * Math.min(...[titleBottom, titleTop].map((y) => gothicArchHalfWidthAt(arch, titleBaselineY + y, inside)));
  if (p.titleWidth > titleRoom) fail(`titleWidth ${p.titleWidth} does not fit the ${titleRoom.toFixed(0)} mm inside the border`);
  const windowsFit = windows.every((w) => gothicArchPoints(w).every(([x, y]) => Math.abs(x) <= gothicArchHalfWidthAt(arch, y, inside)));
  if (!windowsFit) fail(`panelWidth ${p.panelWidth} is too narrow for the windows`);
  return resolved;
}
