import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { Model3d, weldTJunctions } from '../core/index.js';
import { ScrewBuilder, ScrewHeadType, type Screw } from '../hardware/index.js';
import { mm, type MM } from '../units/index.js';

const { polygon } = modeling.primitives;
const { subtract, union } = modeling.booleans;
const { extrudeLinear } = modeling.extrusions;
const { rotateX, translate } = modeling.transforms;

type Point2 = [number, number];

/**
 * IKEA TVÄRDRAG wardrobe-light support bracket: a hat channel (opening downward, -Y)
 * with a flat ear on each side, symmetric about its centre line. Base dimensions are
 * measured from ikea-light-support-tvardrag.step (extruded 50 mm), shortened to half
 * that length. The STEP's solid 45° shoulders are replaced by thin triangular gussets
 * at each open end, running from the top of the wall to the ear's outer edge.
 * Triangular braces fill the channel's top inner corners at both open ends, so the
 * box the bracket clamps cannot slide out along the length. Each ear has one screw
 * hole, top face to bottom face.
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
  /** Ear (flange) thickness. */
  readonly flangeThickness: MM;
  /** Ear length, from its outer edge to the side wall's outer face. */
  readonly flangeLength: MM;
  /** Screw-hole centre, measured in from the ear's outer edge. */
  readonly screwHoleInset: MM;
  /** Extrusion length. */
  readonly length: MM;
  /** Leg length of each triangular inner corner brace (along the wall and along the top). */
  readonly cornerBraceLeg: MM;
  /** Thickness, along the length, of every end brace and ear gusset. */
  readonly braceThickness: MM;
}

export const tvardragSupportDimensions: TvardragSupportDimensions = {
  channelWidth: mm(34),
  channelHeight: mm(17),
  wallThickness: mm(2),
  topThickness: mm(4),
  flangeThickness: mm(2),
  flangeLength: mm(18),
  screwHoleInset: mm(4),
  length: mm(25),
  cornerBraceLeg: mm(6),
  braceThickness: mm(2),
};

/** Wood screw through each flange; pan head bears on the flange top (2 mm is too thin to recess a head). */
export const tvardragFlangeScrew: Screw = new ScrewBuilder()
  .withThreads(3.5, 10)
  .withHead(ScrewHeadType.Pan, 7, 2.5)
  .build();

/** X positions of the wall faces and the part's overall extents. */
interface Stations {
  readonly leftWallOuter: number;
  readonly leftWallInner: number;
  readonly rightWallInner: number;
  readonly rightWallOuter: number;
  readonly width: number;
  readonly flangeTop: number;
  readonly top: number;
}

export class TvardragLightSupport extends Model3d {
  constructor(
    private readonly dims: TvardragSupportDimensions = tvardragSupportDimensions,
    private readonly screw: Screw = tvardragFlangeScrew,
  ) {
    super();
  }

  private stations(): Stations {
    const d = this.dims;
    const leftWallOuter = d.flangeLength;
    const leftWallInner = leftWallOuter + d.wallThickness;
    const rightWallInner = leftWallInner + d.channelWidth;
    const rightWallOuter = rightWallInner + d.wallThickness;
    return {
      leftWallOuter,
      leftWallInner,
      rightWallInner,
      rightWallOuter,
      width: rightWallOuter + d.flangeLength,
      flangeTop: d.flangeThickness,
      top: d.channelHeight + d.topThickness,
    };
  }

  /** Closed outline in XY, counter-clockwise from the left ear's bottom corner. */
  profile(): Point2[] {
    const { leftWallOuter, leftWallInner, rightWallInner, rightWallOuter, width, flangeTop, top } =
      this.stations();
    const { channelHeight } = this.dims;

    return [
      [0, 0],
      [leftWallInner, 0],
      [leftWallInner, channelHeight],
      [rightWallInner, channelHeight],
      [rightWallInner, 0],
      [width, 0],
      [width, flangeTop],
      [rightWallOuter, flangeTop],
      [rightWallOuter, top],
      [leftWallOuter, top],
      [leftWallOuter, flangeTop],
      [0, flangeTop],
    ];
  }

  /** Inner channel corner braces and outer ear gussets, counter-clockwise triangles. */
  private braceProfiles(): Point2[][] {
    const { leftWallOuter, leftWallInner, rightWallInner, rightWallOuter, width, flangeTop, top } =
      this.stations();
    const ceiling = this.dims.channelHeight;
    const leg = this.dims.cornerBraceLeg;

    return [
      [[leftWallInner, ceiling - leg], [leftWallInner + leg, ceiling], [leftWallInner, ceiling]],
      [[rightWallInner, ceiling - leg], [rightWallInner, ceiling], [rightWallInner - leg, ceiling]],
      [[0, flangeTop], [leftWallOuter, flangeTop], [leftWallOuter, top]],
      [[width, flangeTop], [rightWallOuter, top], [rightWallOuter, flangeTop]],
    ];
  }

  /** Every brace, flush with each open end. */
  private braces(): Geom3[] {
    const d = this.dims;
    const ends = [0, d.length - d.braceThickness];
    return this.braceProfiles().flatMap((points) => {
      const brace = extrudeLinear({ height: d.braceThickness }, polygon({ points }));
      return ends.map((z) => translate([0, 0, z], brace));
    });
  }

  /** Vertical (Y) through-hole cutters, centred in each ear's thickness and the part's length. */
  private screwHoleCutters(): Geom3[] {
    const d = this.dims;
    const { width } = this.stations();
    const hole = rotateX(Math.PI / 2, this.screw.renderHole());
    return [d.screwHoleInset, width - d.screwHoleInset].map((x) =>
      translate([x, d.flangeThickness / 2, d.length / 2], hole),
    );
  }

  render(): Geom3 {
    const channel = extrudeLinear({ height: this.dims.length }, polygon({ points: this.profile() }));
    const body = union(channel, ...this.braces());
    return weldTJunctions(subtract(body, ...this.screwHoleCutters()));
  }
}

export function main(): Geom3 {
  return new TvardragLightSupport().render();
}

export default main;
