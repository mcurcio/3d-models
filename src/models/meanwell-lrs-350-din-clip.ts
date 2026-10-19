import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import { Model3d, weldTJunctions } from '../core/index.js';
import { mm, type MM } from '../units/index.js';

const { cylinder, polygon } = modeling.primitives;
const { subtract, union } = modeling.booleans;
const { extrudeLinear } = modeling.extrusions;
const { rotateX, translate } = modeling.transforms;

type Point2 = [number, number];

/**
 * TS35 (35 x 7.5 mm) DIN-rail clip for one side-face M4 hole of a Mean Well LRS-350
 * (LRS-350-SPEC, case 207A: 215 x 115 x 30 mm; each long side face has 2 x M4, 150 mm
 * apart, 12.5 mm above the case bottom, screw penetration 5 mm max). Print two; one
 * screws into each side-face hole, so the supply runs along the rail with that side
 * face against the clips.
 *
 * Profile frame (u, v): u runs across the rail (+u = the fixed top hook, which
 * carries the weight on a horizontal rail), v points away from the panel, v = 0 is the
 * rail's flange face. The profile is extruded along z (along the rail), so the part
 * prints lying on its side and the spring arm flexes within each layer.
 *
 * Bottom latch: a spring arm hangs from a crossbar on a rib beside the plate and
 * carries a 45° ramped lip, so the clip snaps on by hooking the top flange and pressing
 * the bottom home. Pull the tab outward with a screwdriver to release it.
 *
 * Assembly: screw each clip to the supply first (pan-head M4 x 6, head in the counterbore
 * on the rail side), then hook the pair onto the rail.
 */
export interface LrsDinClipDimensions {
  /** TS35 rail width, flange edge to flange edge. */
  readonly railWidth: MM;
  /** Rail flange (sheet) thickness. */
  readonly railFlangeThickness: MM;
  /** How far each lip reaches in under a flange, from its edge. */
  readonly lipReach: MM;
  /** Clearance between the clip and the rail. */
  readonly railClearance: MM;
  /** Lip thickness, measured from the underside of the flange toward the panel. */
  readonly lipThickness: MM;
  /** Fixed top hook wall thickness (across the rail). */
  readonly hookWallThickness: MM;
  /** Mounting plate thickness; the supply's side face bears on its front. */
  readonly plateThickness: MM;
  /** Clip length along the rail (the extrusion). */
  readonly length: MM;
  /** Spring arm thickness (across the rail). */
  readonly springThickness: MM;
  /** Gap between the spring arm and the rib it hangs from. */
  readonly springGap: MM;
  /** Rib (across the rail) and crossbar (away from the panel) thickness. */
  readonly ribThickness: MM;
  /** Height of the crossbar's top above the flange face; sets the spring arm length. */
  readonly springTop: MM;
  /** Release tab length beyond the spring arm. */
  readonly tabLength: MM;
  /** M4 clearance hole diameter. */
  readonly holeDiameter: MM;
  /** Counterbore for the M4 pan head, on the rail side. */
  readonly counterboreDiameter: MM;
  readonly counterboreDepth: MM;
  /** Supply side-face hole centre to the case bottom edge (LRS-350: 12.5 mm). */
  readonly psuHoleToBottomEdge: MM;
  /** Least gap between the rib and the case bottom edge (the drawing's tolerance is ±1). */
  readonly psuEdgeClearance: MM;
}

export const lrsDinClipDimensions: LrsDinClipDimensions = {
  railWidth: mm(35),
  railFlangeThickness: mm(1),
  lipReach: mm(2),
  railClearance: mm(0.3),
  lipThickness: mm(2),
  hookWallThickness: mm(3),
  plateThickness: mm(6),
  length: mm(14),
  springThickness: mm(1.8),
  springGap: mm(1.8),
  ribThickness: mm(2),
  springTop: mm(16),
  tabLength: mm(4.4),
  holeDiameter: mm(4.5),
  counterboreDiameter: mm(8.4),
  counterboreDepth: mm(3.4),
  psuHoleToBottomEdge: mm(12.5),
  psuEdgeClearance: mm(1),
};

/** u and v positions of the profile's faces. */
interface Stations {
  readonly hookOuter: number;
  readonly hookInner: number;
  readonly topLipTip: number;
  readonly lipTop: number;
  readonly lipBottom: number;
  readonly ribInner: number;
  readonly ribOuter: number;
  readonly springInner: number;
  readonly springOuter: number;
  readonly bottomLipTip: number;
  readonly rampBottom: number;
  readonly tabOuter: number;
  readonly crossbarUnderside: number;
}

export class LrsDinClip extends Model3d {
  constructor(private readonly dims: LrsDinClipDimensions = lrsDinClipDimensions) {
    super();
    const { ribInner } = this.stations();
    const psuBottomEdge = -(dims.psuHoleToBottomEdge + dims.psuEdgeClearance);
    if (ribInner > psuBottomEdge) {
      throw new Error(`Latch rib (u = ${ribInner}) would hit the supply's bottom edge (u = ${psuBottomEdge})`);
    }
  }

  private stations(): Stations {
    const d = this.dims;
    const flangeEdge = d.railWidth / 2;
    const hookInner = flangeEdge + d.railClearance;
    const lipTop = -(d.railFlangeThickness + d.railClearance);
    const springInner = -hookInner;
    const ribOuter = springInner + d.springGap;
    const bottomLipTip = -(flangeEdge - d.lipReach);
    const rampBottom = lipTop - (bottomLipTip - springInner);
    const springOuter = springInner - d.springThickness;
    return {
      hookOuter: hookInner + d.hookWallThickness,
      hookInner,
      topLipTip: flangeEdge - d.lipReach,
      lipTop,
      lipBottom: lipTop - d.lipThickness,
      ribInner: ribOuter + d.ribThickness,
      ribOuter,
      springInner,
      springOuter,
      bottomLipTip,
      rampBottom,
      tabOuter: springOuter - d.tabLength,
      crossbarUnderside: d.springTop - d.ribThickness,
    };
  }

  /** Closed outline in (u, v), counter-clockwise from the top hook's lower outer corner. */
  profile(): Point2[] {
    const s = this.stations();
    const { plateThickness, springTop, lipThickness } = this.dims;
    return [
      [s.hookOuter, s.lipBottom],
      [s.hookOuter, plateThickness],
      [s.ribInner, plateThickness],
      [s.ribInner, springTop],
      [s.springOuter, springTop],
      [s.springOuter, s.rampBottom + lipThickness],
      [s.tabOuter, s.rampBottom + lipThickness],
      [s.tabOuter, s.rampBottom],
      [s.springInner, s.rampBottom],
      [s.bottomLipTip, s.lipTop],
      [s.springInner, s.lipTop],
      [s.springInner, s.crossbarUnderside],
      [s.ribOuter, s.crossbarUnderside],
      [s.ribOuter, 0],
      [s.hookInner, 0],
      [s.hookInner, s.lipTop],
      [s.topLipTip, s.lipTop],
      [s.topLipTip, s.lipBottom],
    ];
  }

  /** Through-hole along v at u = 0, mid-length, counterbored from the rail side (v = 0). */
  private screwHoleCutter(): Geom3 {
    const d = this.dims;
    // Cutters overrun both faces so every face is cut cleanly.
    const overrun = 1;
    const along = (radius: number, from: number, to: number): Geom3 =>
      translate(
        [0, (from + to) / 2, d.length / 2],
        rotateX(-Math.PI / 2, cylinder({ radius, height: to - from, segments: 40 })),
      );
    return union(
      along(d.holeDiameter / 2, -overrun, d.plateThickness + overrun),
      along(d.counterboreDiameter / 2, -overrun, d.counterboreDepth),
    );
  }

  render(): Geom3 {
    const body = extrudeLinear({ height: this.dims.length }, polygon({ points: this.profile() }));
    return weldTJunctions(subtract(body, this.screwHoleCutter()));
  }
}

export function main(): Geom3 {
  return new LrsDinClip().render();
}

export default main;
