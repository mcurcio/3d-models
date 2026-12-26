import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';

const { cuboid, cylinder, polyhedron, roundedRectangle } = modeling.primitives;
const { subtract, union } = modeling.booleans;
const { mirrorX, mirrorY, mirrorZ, rotate, translate } = modeling.transforms;
const { extrudeLinear } = modeling.extrusions;
const { invert } = modeling.geometries.geom3;

type Vec3 = [number, number, number];
type Axis = 'x' | 'y' | 'z';

interface BlockPlacement {
  readonly offset?: Vec3;
}

interface SlotThroughYOptions {
  readonly centerX: number;
  readonly centerZ: number;
  readonly lengthX: number;
  readonly heightZ: number;
  readonly yMin: number;
  readonly yMax: number;
}

interface RoundHoleThroughZOptions {
  readonly centerX: number;
  readonly centerY: number;
  readonly diameter: number;
  readonly zMin: number;
  readonly zMax: number;
}

export const measuredRackEar = {
  // Original device-side body measured from /assets/Rack_Ear.stl.
  sidePlate: {
    xMin: 4,
    xMax: 60,
    yMin: 0,
    yMax: 3,
    zMin: 0,
    zMax: 42.8,
    cornerRadius: 1.5,
  },

  // Backside pad that secures the device to the printed part.
  // Same measured size as the STL pad, but centered on the side plate.
  deviceRetentionInset: {
    xMin: 15.5,
    xMax: 48.5,
    yMin: -2,
    yMax: 0,
    zMin: 14.9,
    zMax: 27.9,
    cornerRadius: 1.5,
  },

  deviceSlots: {
    centers: [
      [21.75, 21.4],
      [42.25, 21.4],
    ] as const,
    lengthX: 7.5,
    heightZ: 5,
    yMin: -2.6,
    yMax: 3.6,
  },

  // Original rack face was x=0..4, y=0..20, z=0..42.8.
  // It is converted into this horizontal under-desk flange.
  deskFlange: {
    xMin: 10.6,
    xMax: 53.4,
    yMin: 0,
    yMax: 20,
    zMin: 42.8,
    zMax: 46.8,
    cornerRadius: 1.5,
  },

  deskScrewHoles: {
    centers: [
      [14.85, 10],
      [49.15, 10],
    ] as const,
    diameter: 4.5,
    zMin: 42.4,
    zMax: 47.2,
  },

  deskScrewClearance: {
    size: 6.5,
    zMin: 27.4,
    zMax: 43.4,
  },

  rootGusset: {
    xMin: 10.6,
    xMax: 53.4,
    yRoot: 3,
    yOuter: 20,
    zFoot: 28,
    zTop: 42.8,
  },

  sideEdgeWebs: {
    widthX: 5,
    yRoot: 3,
    yOuter: 15,
    zFoot: 18,
    zTop: 42.8,
  },
} as const;

function withPlacement(geometry: Geom3, placement: BlockPlacement = {}): Geom3 {
  return placement.offset ? translate(placement.offset, geometry) : geometry;
}

function centerBetween(min: number, max: number): number {
  return (min + max) / 2;
}

function sizeBetween(min: number, max: number): number {
  return max - min;
}

function roundedProfileBlockThroughY(
  bounds: {
    readonly xMin: number;
    readonly xMax: number;
    readonly yMin: number;
    readonly yMax: number;
    readonly zMin: number;
    readonly zMax: number;
    readonly cornerRadius: number;
  },
  placement?: BlockPlacement,
): Geom3 {
  const profile = roundedRectangle({
    center: [
      centerBetween(bounds.xMin, bounds.xMax),
      centerBetween(bounds.zMin, bounds.zMax),
    ],
    size: [
      sizeBetween(bounds.xMin, bounds.xMax),
      sizeBetween(bounds.zMin, bounds.zMax),
    ],
    roundRadius: bounds.cornerRadius,
    segments: 16,
  });

  const remapped = translate(
    [0, bounds.yMin, 0],
    mirrorZ(rotate(
      [-Math.PI / 2, 0, 0],
      extrudeLinear({ height: sizeBetween(bounds.yMin, bounds.yMax) }, profile),
    )),
  );

  return withPlacement(remapped, placement);
}

function roundedProfileBlockThroughZ(
  bounds: {
    readonly xMin: number;
    readonly xMax: number;
    readonly yMin: number;
    readonly yMax: number;
    readonly zMin: number;
    readonly zMax: number;
    readonly cornerRadius: number;
  },
  placement?: BlockPlacement,
): Geom3 {
  const profile = roundedRectangle({
    center: [
      centerBetween(bounds.xMin, bounds.xMax),
      centerBetween(bounds.yMin, bounds.yMax),
    ],
    size: [
      sizeBetween(bounds.xMin, bounds.xMax),
      sizeBetween(bounds.yMin, bounds.yMax),
    ],
    roundRadius: bounds.cornerRadius,
    segments: 16,
  });

  return withPlacement(
    translate([0, 0, bounds.zMin], extrudeLinear({ height: sizeBetween(bounds.zMin, bounds.zMax) }, profile)),
    placement,
  );
}

function triangularPrismX(xMin: number, xMax: number, yz: readonly [readonly [number, number], readonly [number, number], readonly [number, number]]): Geom3 {
  const points: Vec3[] = [
    [xMin, yz[0][0], yz[0][1]],
    [xMin, yz[1][0], yz[1][1]],
    [xMin, yz[2][0], yz[2][1]],
    [xMax, yz[0][0], yz[0][1]],
    [xMax, yz[1][0], yz[1][1]],
    [xMax, yz[2][0], yz[2][1]],
  ];

  return invert(polyhedron({
    points,
    faces: [
      [0, 2, 1],
      [3, 4, 5],
      [0, 1, 4, 3],
      [1, 2, 5, 4],
      [2, 0, 3, 5],
    ],
  }));
}

function roundedSlotThroughY(options: SlotThroughYOptions): Geom3 {
  const radius = options.heightZ / 2;
  const straightLength = options.lengthX - (2 * radius);
  const yCenter = centerBetween(options.yMin, options.yMax);
  const yDepth = sizeBetween(options.yMin, options.yMax);
  const endOffset = straightLength / 2;
  const centerBlock = cuboid({
    center: [options.centerX, yCenter, options.centerZ],
    size: [Math.max(straightLength, 0.001), yDepth, options.heightZ],
  });
  const endCylinder = (x: number): Geom3 => translate(
    [x, yCenter, options.centerZ],
    rotate([Math.PI / 2, 0, 0], cylinder({ height: yDepth, radius, segments: 32 })),
  );

  return union(
    centerBlock,
    endCylinder(options.centerX - endOffset),
    endCylinder(options.centerX + endOffset),
  );
}

function roundHoleThroughZ(options: RoundHoleThroughZOptions): Geom3 {
  const zCenter = centerBetween(options.zMin, options.zMax);
  const zDepth = sizeBetween(options.zMin, options.zMax);

  return translate(
    [options.centerX, options.centerY, zCenter],
    rotate(
      [0, 0, Math.PI / 40],
      cylinder({ height: zDepth, radius: options.diameter / 2, segments: 40 }),
    ),
  );
}

export function sidePlateBlock(placement?: BlockPlacement): Geom3 {
  return roundedProfileBlockThroughY(measuredRackEar.sidePlate, placement);
}

export function deviceRetentionInsetBlock(placement?: BlockPlacement): Geom3 {
  return roundedProfileBlockThroughY(measuredRackEar.deviceRetentionInset, placement);
}

export function deskFlangeBlock(placement?: BlockPlacement): Geom3 {
  return roundedProfileBlockThroughZ(measuredRackEar.deskFlange, placement);
}

export function rootGussetBlock(placement?: BlockPlacement): Geom3 {
  return withPlacement(union(rootGussetSegmentBlocks()), placement);
}

export function rootGussetSegmentBlock(xMin: number, xMax: number, placement?: BlockPlacement): Geom3 {
  const { rootGusset } = measuredRackEar;

  return withPlacement(
    triangularPrismX(xMin, xMax, [
      [rootGusset.yRoot, rootGusset.zFoot],
      [rootGusset.yRoot, rootGusset.zTop],
      [rootGusset.yOuter, rootGusset.zTop],
    ]),
    placement,
  );
}

export function rootGussetSegmentBlocks(): Geom3[] {
  const { deskScrewClearance, deskScrewHoles, rootGusset } = measuredRackEar;
  const excludedRanges = deskScrewHoles.centers
    .map(([centerX]) => [
      centerX - (deskScrewClearance.size / 2),
      centerX + (deskScrewClearance.size / 2),
    ] as const)
    .sort(([leftA], [leftB]) => leftA - leftB);
  const segments: Array<readonly [number, number]> = [];
  let cursor: number = rootGusset.xMin;

  excludedRanges.forEach(([rangeMin, rangeMax]) => {
    if (rangeMin > cursor) {
      segments.push([cursor, rangeMin]);
    }

    cursor = Math.max(cursor, rangeMax);
  });

  if (cursor < rootGusset.xMax) {
    segments.push([cursor, rootGusset.xMax]);
  }

  return segments
    .filter(([xMin, xMax]) => xMax - xMin > 2)
    .map(([xMin, xMax]) => rootGussetSegmentBlock(xMin, xMax));
}

export function fullRootGussetBlock(placement?: BlockPlacement): Geom3 {
  const { rootGusset } = measuredRackEar;

  return withPlacement(
    triangularPrismX(rootGusset.xMin, rootGusset.xMax, [
      [rootGusset.yRoot, rootGusset.zFoot],
      [rootGusset.yRoot, rootGusset.zTop],
      [rootGusset.yOuter, rootGusset.zTop],
    ]),
    placement,
  );
}

export function leftSideEdgeWebBlock(placement?: BlockPlacement): Geom3 {
  const { deskFlange, sideEdgeWebs } = measuredRackEar;

  return withPlacement(
    triangularPrismX(deskFlange.xMin, deskFlange.xMin + sideEdgeWebs.widthX, [
      [sideEdgeWebs.yRoot, sideEdgeWebs.zFoot],
      [sideEdgeWebs.yRoot, sideEdgeWebs.zTop],
      [sideEdgeWebs.yOuter, sideEdgeWebs.zTop],
    ]),
    placement,
  );
}

export function rightSideEdgeWebBlock(placement?: BlockPlacement): Geom3 {
  const { deskFlange, sideEdgeWebs } = measuredRackEar;

  return withPlacement(
    triangularPrismX(deskFlange.xMax - sideEdgeWebs.widthX, deskFlange.xMax, [
      [sideEdgeWebs.yRoot, sideEdgeWebs.zFoot],
      [sideEdgeWebs.yRoot, sideEdgeWebs.zTop],
      [sideEdgeWebs.yOuter, sideEdgeWebs.zTop],
    ]),
    placement,
  );
}

export function deviceSlotCutters(): Geom3[] {
  const { deviceSlots } = measuredRackEar;

  return deviceSlots.centers.map(([centerX, centerZ]) => roundedSlotThroughY({
    centerX,
    centerZ,
    lengthX: deviceSlots.lengthX,
    heightZ: deviceSlots.heightZ,
    yMin: deviceSlots.yMin,
    yMax: deviceSlots.yMax,
  }));
}

export function deskScrewHoleCutters(): Geom3[] {
  const { deskScrewHoles } = measuredRackEar;

  return deskScrewHoles.centers.map(([centerX, centerY]) => roundHoleThroughZ({
    centerX,
    centerY,
    diameter: deskScrewHoles.diameter,
    zMin: deskScrewHoles.zMin,
    zMax: deskScrewHoles.zMax,
  }));
}

export function deskScrewClearanceCutters(): Geom3[] {
  const { deskScrewClearance, deskScrewHoles } = measuredRackEar;
  const zCenter = centerBetween(deskScrewClearance.zMin, deskScrewClearance.zMax);
  const zDepth = sizeBetween(deskScrewClearance.zMin, deskScrewClearance.zMax);

  return deskScrewHoles.centers.map(([centerX, centerY]) => cuboid({
    center: [centerX, centerY, zCenter],
    size: [deskScrewClearance.size, deskScrewClearance.size, zDepth],
  }));
}

export function deskMountSlotCutters(): Geom3[] {
  return [
    ...deskScrewHoleCutters(),
    ...deskScrewClearanceCutters(),
  ];
}

export function rackEarUnderDeskBlocks(): Record<string, Geom3> {
  return {
    sidePlate: sidePlateBlock(),
    deviceRetentionInset: deviceRetentionInsetBlock(),
    deskFlange: deskFlangeBlock(),
    rootGusset: rootGussetBlock(),
  };
}

export function rackEarUnderDesk(): Geom3 {
  const blocks = rackEarUnderDeskBlocks();
  const body = union(Object.values(blocks));

  return subtract(
    body,
    ...deviceSlotCutters(),
    ...deskScrewHoleCutters(),
  );
}

export function mirroredRackEarUnderDesk(axis: Axis = 'x'): Geom3 {
  const model = rackEarUnderDesk();

  if (axis === 'x') return mirrorX(model);
  if (axis === 'y') return mirrorY(model);
  return mirrorZ(model);
}

export function main(): Geom3 {
  return rackEarUnderDesk();
}

export default main;
