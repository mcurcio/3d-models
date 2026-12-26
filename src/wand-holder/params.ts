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

export interface WandHolderParams {
  /** Wands, one per row. */
  readonly wandCount?: number;
  /** Distance between rows. */
  readonly rowPitch?: number;
  /** Height of the lowest wand's centre. */
  readonly firstRowY?: number;
  /** Widest part of any handle, beside the cradle; it must clear its neighbours and the panel. */
  readonly maxHandleDiameter?: number;
  /**
   * Centre-to-centre distance between a row's two cradles, shaft on the left and handle on
   * the right. A wand resting on the middle of its handle cannot tip: the shaft's weight
   * keeps the balance point between the two.
   */
  readonly cradleSpacing?: number;
  /** Inside diameter of every cradle's round seat; thinner wands rest at its bottom. */
  readonly seatDiameter?: number;
  /**
   * Typical wand diameters where the two cradles hold it. The shaft's cradle sits higher by
   * half the difference, so a tapered wand lies level.
   */
  readonly shaftDiameter?: number;
  readonly gripDiameter?: number;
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
  // The widest measured handle is an irregular snake, about 40 x 25 mm.
  maxHandleDiameter: 40,
  cradleSpacing: 190,
  seatDiameter: 20,
  shaftDiameter: 8,
  gripDiameter: 16,
  standoff: 22,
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
  /** Seat centres of every cradle, two per row. */
  readonly cradleSites: readonly (readonly [x: number, y: number])[];
  readonly seamY: number;
  readonly titleBaselineY: number;
  /** Title glyphs, baseline at y = 0. */
  readonly titleGlyphs: readonly Geom2[];
  /** The three windows above the title: centre, left, right. */
  readonly windows: readonly GothicArch[];
}

/** Bottom and top of the part of a cradle that passes through the panel, from its seat centre. */
export function cradleSpan(seatDiameter: number): { bottom: number; top: number } {
  return { bottom: -(seatDiameter / 2 + CONSTRUCTION.cradle.wall), top: CONSTRUCTION.cradle.lipAbove };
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
  // Seat centre above the row line that puts a wand of the given diameter exactly on it.
  const seatRise = (wandDiameter: number): number => (p.seatDiameter - wandDiameter) / 2;
  const cradleSites = rowYs.flatMap((y): [number, number][] => [
    [-p.cradleSpacing / 2, y + seatRise(p.shaftDiameter)],
    [p.cradleSpacing / 2, y + seatRise(p.gripDiameter)],
  ]);
  const resolved = { ...p, arch, rowYs, cradleSites, seamY, titleBaselineY, titleGlyphs, windows };

  const { border, cradle, fit, key, keyhole, tracery } = CONSTRUCTION;
  const fail = (message: string): never => { throw new Error(`wand holder: ${message}`); };
  if (!Number.isInteger(p.wandCount) || p.wandCount < 1) fail(`wandCount ${p.wandCount} must be a whole number of at least 1`);
  for (const [name, d] of Object.entries({ shaftDiameter: p.shaftDiameter, gripDiameter: p.gripDiameter })) {
    if (!(d > 0 && d <= p.seatDiameter)) fail(`${name} ${d} must be above 0 and at most seatDiameter ${p.seatDiameter}`);
  }
  // Openings behind the panel reach this far from a seat centre.
  const { bottom, top } = cradleSpan(p.seatDiameter);
  const opening = { bottom: bottom - cradle.flangeOverlap - fit, top: top + cradle.flangeOverlap + fit };
  const siteYs = cradleSites.map(([, y]) => y);
  const cradlePitch = opening.top - opening.bottom + 4;
  if (p.rowPitch < cradlePitch) fail(`rowPitch ${p.rowPitch} must be at least ${cradlePitch.toFixed(1)} to leave 4 mm of panel between cradles`);
  if (p.rowPitch < p.maxHandleDiameter + 2) fail(`rowPitch ${p.rowPitch} leaves under 2 mm between ${p.maxHandleDiameter} mm handles`);
  if (Math.min(...siteYs) + opening.bottom < border.inset) fail(`firstRowY ${p.firstRowY} runs a cradle off the panel`);
  if (Math.max(...siteYs) + opening.top > seamY - 1) fail('the top cradles run into the panel seam');
  if (p.standoff < p.maxHandleDiameter / 2 + 2) fail(`standoff ${p.standoff} lets a ${p.maxHandleDiameter} mm handle touch the panel`);
  if (p.standoff < p.seatDiameter / 2 + cradle.wall) fail(`standoff ${p.standoff} is too short for a ${p.seatDiameter} mm seat`);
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
