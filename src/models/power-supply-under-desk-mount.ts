import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';

const { cuboid, cylinder } = modeling.primitives;
const { subtract, union } = modeling.booleans;
const { mirrorX, translate } = modeling.transforms;

type Vec3 = [number, number, number];

interface BlockPlacement {
  readonly offset?: Vec3;
}

interface ThroughZHoleOptions {
  readonly centerX: number;
  readonly centerY: number;
  readonly diameter: number;
  readonly zMin: number;
  readonly zMax: number;
}

export const powerSupplyUnderDeskMountSpec = {
  // Inches from the design notes, encoded here in millimeters.
  minimumInsideBox: {
    widthX: 63.5,
    depthY: 63.5,
    heightZ: 31.75,
  },

  insideBox: {
    widthX: 70,
    depthY: 70,
    heightZ: 31.75,
  },

  wallThickness: 3,
  bottomThickness: 3,
  deskFlangeThickness: 4,
  deskFlangeWidth: 24,
  deskFlangeWallOverlap: 3,
  screwClearanceDiameter: 4.5,
  screwHoleInsetY: 18,
  cableChannel: {
    endMargin: 12,
    topMargin: 12,
    bottomMargin: 10,
  },

  deskContactZ: 0,
  switchSupportDrop: 44.45,
  rearLedgeDepth: 22,
  rearLedgeThickness: 4,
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

function outsideBoxWidth(): number {
  return powerSupplyUnderDeskMountSpec.insideBox.widthX + (2 * powerSupplyUnderDeskMountSpec.wallThickness);
}

function outsideBoxDepth(): number {
  return powerSupplyUnderDeskMountSpec.insideBox.depthY + (2 * powerSupplyUnderDeskMountSpec.wallThickness);
}

function rearSwitchSupportLedgeTopZ(): number {
  return powerSupplyUnderDeskMountSpec.deskContactZ - powerSupplyUnderDeskMountSpec.switchSupportDrop;
}

function rearSwitchSupportLedgeBottomZ(): number {
  return rearSwitchSupportLedgeTopZ() - powerSupplyUnderDeskMountSpec.rearLedgeThickness;
}

function trayTopZ(): number {
  const spec = powerSupplyUnderDeskMountSpec;

  return rearSwitchSupportLedgeBottomZ() + spec.bottomThickness + spec.insideBox.heightZ;
}

function trayInsideBottomZ(): number {
  return trayTopZ() - powerSupplyUnderDeskMountSpec.insideBox.heightZ;
}

function trayBottomZ(): number {
  return trayInsideBottomZ() - powerSupplyUnderDeskMountSpec.bottomThickness;
}

function deskFlangeMinZ(): number {
  return powerSupplyUnderDeskMountSpec.deskContactZ - powerSupplyUnderDeskMountSpec.deskFlangeThickness;
}

function cableChannelMinZ(): number {
  return trayInsideBottomZ() + powerSupplyUnderDeskMountSpec.cableChannel.bottomMargin;
}

function cableChannelMaxZ(): number {
  return powerSupplyUnderDeskMountSpec.deskContactZ - powerSupplyUnderDeskMountSpec.cableChannel.topMargin;
}

function cableChannelHeight(): number {
  return sizeBetween(cableChannelMinZ(), cableChannelMaxZ());
}

function roundHoleThroughZ(options: ThroughZHoleOptions): Geom3 {
  return translate(
    [
      options.centerX,
      options.centerY,
      centerBetween(options.zMin, options.zMax),
    ],
    cylinder({
      height: sizeBetween(options.zMin, options.zMax),
      radius: options.diameter / 2,
      segments: 40,
    }),
  );
}

export function boxFloorBlock(placement?: BlockPlacement): Geom3 {
  const width = outsideBoxWidth();
  const depth = outsideBoxDepth();

  return withPlacement(cuboid({
    center: [0, 0, centerBetween(trayBottomZ(), trayInsideBottomZ())],
    size: [width, depth, powerSupplyUnderDeskMountSpec.bottomThickness],
  }), placement);
}

export function boxSideWallsBlock(placement?: BlockPlacement): Geom3 {
  const spec = powerSupplyUnderDeskMountSpec;
  const outerWidth = outsideBoxWidth();
  const outerDepth = outsideBoxDepth();
  const wallZCenter = centerBetween(trayInsideBottomZ(), spec.deskContactZ);
  const wallHeight = sizeBetween(trayInsideBottomZ(), spec.deskContactZ);

  const leftSide = cuboid({
    center: [
      -(outerWidth / 2) + (spec.wallThickness / 2),
      0,
      wallZCenter,
    ],
    size: [spec.wallThickness, outerDepth, wallHeight],
  });
  const rightSide = mirrorX(leftSide);
  const switchSideWall = cuboid({
    center: [
      0,
      -(outerDepth / 2) + (spec.wallThickness / 2),
      wallZCenter,
    ],
    size: [outerWidth, spec.wallThickness, wallHeight],
  });
  const rearWall = cuboid({
    center: [
      0,
      (outerDepth / 2) - (spec.wallThickness / 2),
      wallZCenter,
    ],
    size: [outerWidth, spec.wallThickness, wallHeight],
  });

  return withPlacement(union(
    leftSide,
    rightSide,
    switchSideWall,
    rearWall,
  ), placement);
}

export function leftDeskFlangeBlock(placement?: BlockPlacement): Geom3 {
  const spec = powerSupplyUnderDeskMountSpec;
  const outerWidth = outsideBoxWidth();
  const outerDepth = outsideBoxDepth();

  return withPlacement(cuboid({
    center: [
      -(outerWidth / 2) - (spec.deskFlangeWidth / 2) + (spec.deskFlangeWallOverlap / 2),
      0,
      centerBetween(deskFlangeMinZ(), spec.deskContactZ),
    ],
    size: [
      spec.deskFlangeWidth + spec.deskFlangeWallOverlap,
      outerDepth,
      spec.deskFlangeThickness,
    ],
  }), placement);
}

export function rightDeskFlangeBlock(placement?: BlockPlacement): Geom3 {
  return withPlacement(mirrorX(leftDeskFlangeBlock()), placement);
}

export function rearSwitchSupportLedgeBlock(placement?: BlockPlacement): Geom3 {
  const spec = powerSupplyUnderDeskMountSpec;
  const outerWidth = outsideBoxWidth();
  const outerDepth = outsideBoxDepth();

  return withPlacement(cuboid({
    center: [
      0,
      -(outerDepth / 2) - (spec.rearLedgeDepth / 2) + (spec.wallThickness / 2),
      centerBetween(rearSwitchSupportLedgeBottomZ(), rearSwitchSupportLedgeTopZ()),
    ],
    size: [
      outerWidth,
      spec.rearLedgeDepth + spec.wallThickness,
      spec.rearLedgeThickness,
    ],
  }), placement);
}

export function screwHoleCutters(): Geom3[] {
  const spec = powerSupplyUnderDeskMountSpec;
  const outerWidth = outsideBoxWidth();
  const outerDepth = outsideBoxDepth();
  const x = -(outerWidth / 2) - (spec.deskFlangeWidth / 2);
  const y = (outerDepth / 2) - spec.screwHoleInsetY;
  const zMin = deskFlangeMinZ() - 0.4;
  const zMax = spec.deskContactZ + 0.4;
  const leftHoles = [
    roundHoleThroughZ({
      centerX: x,
      centerY: -y,
      diameter: spec.screwClearanceDiameter,
      zMin,
      zMax,
    }),
    roundHoleThroughZ({
      centerX: x,
      centerY: y,
      diameter: spec.screwClearanceDiameter,
      zMin,
      zMax,
    }),
  ];

  return [
    ...leftHoles,
    ...leftHoles.map((hole) => mirrorX(hole)),
  ];
}

export function cableChannelCutters(): Geom3[] {
  const spec = powerSupplyUnderDeskMountSpec;
  const outerWidth = outsideBoxWidth();
  const outerDepth = outsideBoxDepth();
  const cutterOverlap = 1;
  const channelCenterZ = centerBetween(cableChannelMinZ(), cableChannelMaxZ());
  const channelHeight = cableChannelHeight();
  const sideChannel = cuboid({
    center: [
      centerBetween(
        -(outerWidth / 2) - cutterOverlap,
        -(outerWidth / 2) + spec.wallThickness + cutterOverlap,
      ),
      0,
      channelCenterZ,
    ],
    size: [
      spec.wallThickness + (2 * cutterOverlap),
      outerDepth - (2 * spec.cableChannel.endMargin),
      channelHeight,
    ],
  });
  const rearChannel = cuboid({
    center: [
      0,
      centerBetween(
        (outerDepth / 2) - spec.wallThickness - cutterOverlap,
        (outerDepth / 2) + cutterOverlap,
      ),
      channelCenterZ,
    ],
    size: [
      outerWidth - (2 * spec.cableChannel.endMargin),
      spec.wallThickness + (2 * cutterOverlap),
      channelHeight,
    ],
  });

  return [
    sideChannel,
    mirrorX(sideChannel),
    rearChannel,
  ];
}

export function powerSupplyUnderDeskMountBlocks(): Record<string, Geom3> {
  return {
    boxFloor: boxFloorBlock(),
    boxSideWalls: boxSideWallsBlock(),
    leftDeskFlange: leftDeskFlangeBlock(),
    rightDeskFlange: rightDeskFlangeBlock(),
    rearSwitchSupportLedge: rearSwitchSupportLedgeBlock(),
  };
}

export function powerSupplyUnderDeskMount(): Geom3 {
  const body = union(Object.values(powerSupplyUnderDeskMountBlocks()));

  return subtract(
    body,
    ...screwHoleCutters(),
    ...cableChannelCutters(),
  );
}

export function main(): Geom3 {
  return powerSupplyUnderDeskMount();
}

export default main;
