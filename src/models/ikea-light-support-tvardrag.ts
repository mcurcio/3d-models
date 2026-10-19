import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { Model3d } from '../core/index.js';
import { ScrewBuilder, ScrewHeadType, type Screw } from '../hardware/index.js';
import { mm, type MM } from '../units/index.js';

const { polygon } = modeling.primitives;
const { subtract, union } = modeling.booleans;
const { extrudeLinear } = modeling.extrusions;
const { rotateX, translate } = modeling.transforms;

type Point2 = [number, number];

/**
 * Hat-channel profile of the IKEA TVÄRDRAG wardrobe-light support bracket,
 * measured from ikea-light-support-tvardrag.step (a single 2D profile extruded 50 mm),
 * shortened to half that length. The channel opens downward (-Y); the profile is
 * symmetric about its centre line. Each flange has one screw hole, top to bottom face.
 * Triangular braces fill the channel's top inner corners at both open ends, so the
 * box the bracket clamps cannot slide out along the length.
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
  /** Leg length of each triangular corner brace (along the wall and along the top). */
  readonly cornerBraceLeg: MM;
  /** Brace thickness along the length. */
  readonly cornerBraceThickness: MM;
}

export const tvardragSupportDimensions: TvardragSupportDimensions = {
  channelWidth: mm(34),
  channelHeight: mm(17),
  wallThickness: mm(2),
  topThickness: mm(4),
  flangeThickness: mm(2),
  flangeLength: mm(8),
  shoulderHeight: mm(10),
  length: mm(25),
  cornerBraceLeg: mm(6),
  cornerBraceThickness: mm(2),
};

/** Wood screw through each flange; pan head bears on the flange top (2 mm is too thin to recess a head). */
export const tvardragFlangeScrew: Screw = new ScrewBuilder()
  .withThreads(3.5, 10)
  .withHead(ScrewHeadType.Pan, 7, 2.5)
  .build();

export class TvardragLightSupport extends Model3d {
  constructor(
    private readonly dims: TvardragSupportDimensions = tvardragSupportDimensions,
    private readonly screw: Screw = tvardragFlangeScrew,
  ) {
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

  /** The two top inner corner triangles of the channel, counter-clockwise. */
  private cornerBraceProfiles(): Point2[][] {
    const d = this.dims;
    const leftWallInner = d.flangeLength + d.shoulderHeight + d.wallThickness;
    const rightWallInner = leftWallInner + d.channelWidth;
    const ceiling = d.channelHeight;
    const leg = d.cornerBraceLeg;

    return [
      [[leftWallInner, ceiling - leg], [leftWallInner + leg, ceiling], [leftWallInner, ceiling]],
      [[rightWallInner, ceiling - leg], [rightWallInner, ceiling], [rightWallInner - leg, ceiling]],
    ];
  }

  /** Corner braces flush with each open end. */
  private cornerBraces(): Geom3[] {
    const d = this.dims;
    const ends = [0, d.length - d.cornerBraceThickness];
    return this.cornerBraceProfiles().flatMap((points) => {
      const brace = extrudeLinear({ height: d.cornerBraceThickness }, polygon({ points }));
      return ends.map((z) => translate([0, 0, z], brace));
    });
  }

  /** Hole centres in X: the middle of each flat flange. */
  private screwHoleXs(): [number, number] {
    const d = this.dims;
    const width = 2 * (d.flangeLength + d.shoulderHeight + d.wallThickness) + d.channelWidth;
    return [d.flangeLength / 2, width - d.flangeLength / 2];
  }

  /** Vertical (Y) through-hole cutters, centred in each flange's thickness and the part's length. */
  private screwHoleCutters(): Geom3[] {
    const d = this.dims;
    const hole = rotateX(Math.PI / 2, this.screw.renderHole());
    return this.screwHoleXs().map((x) =>
      translate([x, d.flangeThickness / 2, d.length / 2], hole),
    );
  }

  render(): Geom3 {
    const channel = extrudeLinear({ height: this.dims.length }, polygon({ points: this.profile() }));
    const body = union(channel, ...this.cornerBraces());
    return subtract(body, ...this.screwHoleCutters());
  }
}

export function main(): Geom3 {
  return new TvardragLightSupport().render();
}

export default main;
