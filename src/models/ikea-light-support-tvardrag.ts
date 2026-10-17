import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { Model3d } from '../core/index.js';
import { mm, type MM } from '../units/index.js';

const { polygon } = modeling.primitives;
const { extrudeLinear } = modeling.extrusions;

type Point2 = [number, number];

/**
 * Hat-channel profile of the IKEA TVÄRDRAG wardrobe-light support bracket,
 * measured from ikea-light-support-tvardrag.step (a single 2D profile extruded 50 mm).
 * The channel opens downward (-Y); the profile is symmetric about its centre line.
 */
export interface TvardragSupportDimensions {
  /** Inner channel width, between the side walls. */
  readonly channelWidth: MM;
  /** Inner channel height, from the bed to the underside of the top. */
  readonly channelHeight: MM;
  /** Side-wall thickness. */
  readonly wallThickness: MM;
  /** Top (web) thickness above the channel. */
  readonly topThickness: MM;
  /** Flange thickness. */
  readonly flangeThickness: MM;
  /** Flat flange length outboard of the 45° shoulder. */
  readonly flangeLength: MM;
  /** Height of the 45° shoulder above the flange top. */
  readonly shoulderHeight: MM;
  /** Extrusion length. */
  readonly length: MM;
}

export const tvardragSupportDimensions: TvardragSupportDimensions = {
  channelWidth: mm(34),
  channelHeight: mm(17),
  wallThickness: mm(2),
  topThickness: mm(4),
  flangeThickness: mm(2),
  flangeLength: mm(8),
  shoulderHeight: mm(10),
  length: mm(50),
};

export class TvardragLightSupport extends Model3d {
  constructor(private readonly dims: TvardragSupportDimensions = tvardragSupportDimensions) {
    super();
  }

  /** Closed outline in XY, counter-clockwise from the left flange's bottom corner. */
  profile(): Point2[] {
    const d = this.dims;
    const flangeTop = d.flangeThickness;
    const shoulderTop = flangeTop + d.shoulderHeight;
    const top = d.channelHeight + d.topThickness;
    const leftWallOuter = d.flangeLength + d.shoulderHeight;
    const leftWallInner = leftWallOuter + d.wallThickness;
    const rightWallInner = leftWallInner + d.channelWidth;
    const rightWallOuter = rightWallInner + d.wallThickness;
    const width = rightWallOuter + d.shoulderHeight + d.flangeLength;

    return [
      [0, 0],
      [leftWallInner, 0],
      [leftWallInner, d.channelHeight],
      [rightWallInner, d.channelHeight],
      [rightWallInner, 0],
      [width, 0],
      [width, flangeTop],
      [width - d.flangeLength, flangeTop],
      [rightWallOuter, shoulderTop],
      [rightWallOuter, top],
      [leftWallOuter, top],
      [leftWallOuter, shoulderTop],
      [d.flangeLength, flangeTop],
      [0, flangeTop],
    ];
  }

  render(): Geom3 {
    return extrudeLinear({ height: this.dims.length }, polygon({ points: this.profile() }));
  }
}

export function main(): Geom3 {
  return new TvardragLightSupport().render();
}

export default main;
