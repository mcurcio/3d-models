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
 * with a flat ear on each side, symmetric about its centre line. The cross-section is
 * measured from ikea-light-support-tvardrag.step; the length is the 30 mm depth limit.
 * The STEP's solid 45° shoulders are replaced by thin triangular gussets at each end,
 * running from the top of the wall to the ear's outer edge.
 * The box the bracket clamps is held lengthwise by a wall at each end of the channel.
 * Each wall has an opening that is slotted to the bottom edge, so the bracket lowers over
 * the installed light: the cable leaves through the rear, the lamp stem through the front.
 * Each ear has one screw hole, top face to bottom face.
 *
 * Model frame: X across, Y up from the mounting face, Z from the rear (0) to the front.
 * `main` turns the part upside down for printing, so both end walls print upright.
 */

/** Opening through an end wall: a round hole with a slot of the same width below it. */
export interface EndOpening {
  /** Hole diameter and slot width. */
  readonly width: MM;
  /** Height of the hole's centre above the bottom (mounting) face. */
  readonly centreHeight: MM;
}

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
  /** Overall depth, rear face to front face. */
  readonly length: MM;
  /** Thickness, along the length, of each end wall and ear gusset. */
  readonly endThickness: MM;
  /** Cable opening in the rear wall. */
  readonly rearOpening: EndOpening;
  /** Lamp-stem opening in the front wall. */
  readonly frontOpening: EndOpening;
}

export const tvardragSupportDimensions: TvardragSupportDimensions = {
  channelWidth: mm(34),
  channelHeight: mm(17),
  wallThickness: mm(2),
  topThickness: mm(4),
  flangeThickness: mm(2),
  flangeLength: mm(18),
  length: mm(30),
  endThickness: mm(2),
  rearOpening: { width: mm(4), centreHeight: mm(4) },
  // Estimate, not measured: a stem of about 10 mm plus clearance, leaving at mid-height.
  // The slot clears a stem at any lower height too.
  frontOpening: { width: mm(12), centreHeight: mm(8.5) },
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

  /** End wall filling the whole channel opening, counter-clockwise. */
  private endWallProfile(): Point2[] {
    const { leftWallInner, rightWallInner } = this.stations();
    const ceiling = this.dims.channelHeight;
    return [[leftWallInner, 0], [rightWallInner, 0], [rightWallInner, ceiling], [leftWallInner, ceiling]];
  }

  /** Identical end plates, rear (z = 0) and front: a channel wall and two ear gussets. */
  private endPlates(): Geom3[] {
    const d = this.dims;
    const profiles = [this.endWallProfile(), ...this.earGussetProfiles()];
    return [0, d.length - d.endThickness].flatMap((z) =>
      profiles.map((points) =>
        translate([0, 0, z], extrudeLinear({ height: d.endThickness }, polygon({ points }))),
      ),
    );
  }

  /** Cutter for an opening, centred across the channel, in the end wall starting at `wallZ`. */
  private openingCutter(opening: EndOpening, wallZ: number): Geom3 {
    const { endThickness } = this.dims;
    const { width } = this.stations();
    // Runs twice the wall thickness and below the bottom face, so every face is cut cleanly.
    const depth = 2 * endThickness;
    const centreZ = wallZ + endThickness / 2;
    const hole = translate(
      [width / 2, opening.centreHeight, centreZ],
      cylinder({ radius: opening.width / 2, height: depth, segments: 32 }),
    );
    const slotHeight = opening.centreHeight + endThickness;
    const slot = cuboid({
      center: [width / 2, opening.centreHeight - slotHeight / 2, centreZ],
      size: [opening.width, slotHeight, depth],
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
    const d = this.dims;
    const channel = extrudeLinear({ height: d.length }, polygon({ points: this.profile() }));
    const body = union(channel, ...this.endPlates());
    return weldTJunctions(
      subtract(
        body,
        ...this.screwHoleCutters(),
        this.openingCutter(d.rearOpening, 0),
        this.openingCutter(d.frontOpening, d.length - d.endThickness),
      ),
    );
  }

  /** Print pose: top face on the bed, channel open upwards, in the positive octant. */
  renderForPrint(): Geom3 {
    const { top } = this.stations();
    return translate([0, 0, top], rotateX(-Math.PI / 2, this.render()));
  }
}

export function main(): Geom3 {
  return new TvardragLightSupport().renderForPrint();
}

export default main;
