import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { Model3d, weldTJunctions } from '../core/index.js';
import { ScrewBuilder, ScrewHeadType, type Screw } from '../hardware/index.js';
import { mm, type MM } from '../units/index.js';

const { cuboid, cylinder, polygon } = modeling.primitives;
const { subtract, union } = modeling.booleans;
const { extrudeLinear } = modeling.extrusions;
const { rotateX, translate } = modeling.transforms;

type Point2 = [number, number];

/**
 * IKEA TVÄRDRAG wardrobe-light support bracket: a hat channel (opening downward, -Y)
 * with a flat ear on each side, symmetric about its centre line. Base dimensions are
 * measured from ikea-light-support-tvardrag.step (extruded 50 mm), at 3/4 of that
 * length. The STEP's solid 45° shoulders are replaced by thin triangular gussets at
 * each end, running from the top of the wall to the ear's outer edge.
 * The box the bracket clamps is held lengthwise by a rear wall closing the channel
 * (with a cable hole near the bottom, slotted open to the bottom edge so a cable
 * slides in from below) and, at the front, by
 * triangular braces in the channel's top inner corners. The rear wall sits at z = 0,
 * so the part prints standing on it. Each ear has one screw hole, top face to bottom face.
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
  /** Extrusion length. */
  readonly length: MM;
  /** Leg length of each triangular inner corner brace (along the wall and along the top). */
  readonly cornerBraceLeg: MM;
  /** Thickness, along the length, of the rear wall, every brace and ear gusset. */
  readonly braceThickness: MM;
  /** Diameter of the hole through the rear wall. */
  readonly rearHoleDiameter: MM;
  /** Height of the rear hole's centre above the bottom (mounting) face; a slot of the
   *  hole's width runs from there down to the bottom edge. */
  readonly rearHoleHeight: MM;
}

export const tvardragSupportDimensions: TvardragSupportDimensions = {
  channelWidth: mm(34),
  channelHeight: mm(17),
  wallThickness: mm(2),
  topThickness: mm(4),
  flangeThickness: mm(2),
  flangeLength: mm(18),
  length: mm(37.5),
  cornerBraceLeg: mm(6),
  braceThickness: mm(2),
  rearHoleDiameter: mm(4),
  rearHoleHeight: mm(4),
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

  /** Outer ear gussets, counter-clockwise triangles from the wall top to the ear edge. */
  private earGussetProfiles(): Point2[][] {
    const { leftWallOuter, rightWallOuter, width, flangeTop, top } = this.stations();
    return [
      [[0, flangeTop], [leftWallOuter, flangeTop], [leftWallOuter, top]],
      [[width, flangeTop], [rightWallOuter, top], [rightWallOuter, flangeTop]],
    ];
  }

  /** Front: triangular braces in the channel's top inner corners, counter-clockwise. */
  private frontBraceProfiles(): Point2[][] {
    const { leftWallInner, rightWallInner } = this.stations();
    const ceiling = this.dims.channelHeight;
    const leg = this.dims.cornerBraceLeg;
    return [
      [[leftWallInner, ceiling - leg], [leftWallInner + leg, ceiling], [leftWallInner, ceiling]],
      [[rightWallInner, ceiling - leg], [rightWallInner, ceiling], [rightWallInner - leg, ceiling]],
    ];
  }

  /** Rear: one wall filling the whole channel opening, counter-clockwise. */
  private rearWallProfile(): Point2[] {
    const { leftWallInner, rightWallInner } = this.stations();
    const ceiling = this.dims.channelHeight;
    return [[leftWallInner, 0], [rightWallInner, 0], [rightWallInner, ceiling], [leftWallInner, ceiling]];
  }

  /** End plates: rear wall and gussets at z = 0, front braces and gussets at the far end. */
  private endPlates(): Geom3[] {
    const d = this.dims;
    const plate = (points: Point2[], z: number): Geom3 =>
      translate([0, 0, z], extrudeLinear({ height: d.braceThickness }, polygon({ points })));
    const rear = [this.rearWallProfile(), ...this.earGussetProfiles()];
    const front = [...this.frontBraceProfiles(), ...this.earGussetProfiles()];
    return [
      ...rear.map((points) => plate(points, 0)),
      ...front.map((points) => plate(points, d.length - d.braceThickness)),
    ];
  }

  /**
   * Cable hole through the rear wall, centred across the channel, plus a slot of the
   * same width from the hole down through the bottom edge.
   */
  private rearHoleCutter(): Geom3 {
    const d = this.dims;
    const { leftWallInner, rightWallInner } = this.stations();
    const centreX = (leftWallInner + rightWallInner) / 2;
    // Cutters run twice the wall thickness and below the bottom face, so every face is cut cleanly.
    const depth = 2 * d.braceThickness;
    const hole = translate(
      [centreX, d.rearHoleHeight, d.braceThickness / 2],
      cylinder({ radius: d.rearHoleDiameter / 2, height: depth, segments: 32 }),
    );
    const slotHeight = d.rearHoleHeight + d.braceThickness;
    const slot = cuboid({
      center: [centreX, d.rearHoleHeight - slotHeight / 2, d.braceThickness / 2],
      size: [d.rearHoleDiameter, slotHeight, depth],
    });
    return union(hole, slot);
  }

  /** Vertical (Y) through-hole cutters, centred on each ear (length, width and thickness). */
  private screwHoleCutters(): Geom3[] {
    const d = this.dims;
    const { width } = this.stations();
    const hole = rotateX(Math.PI / 2, this.screw.renderHole());
    return [d.flangeLength / 2, width - d.flangeLength / 2].map((x) =>
      translate([x, d.flangeThickness / 2, d.length / 2], hole),
    );
  }

  render(): Geom3 {
    const channel = extrudeLinear({ height: this.dims.length }, polygon({ points: this.profile() }));
    const body = union(channel, ...this.endPlates());
    return weldTJunctions(subtract(body, ...this.screwHoleCutters(), this.rearHoleCutter()));
  }
}

export function main(): Geom3 {
  return new TvardragLightSupport().render();
}

export default main;
