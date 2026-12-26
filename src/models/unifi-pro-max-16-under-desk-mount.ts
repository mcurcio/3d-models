import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';

const { cuboid, cylinder } = modeling.primitives;
const { union, subtract } = modeling.booleans;
const { translate, rotate, mirrorX } = modeling.transforms;
const { measureBoundingBox } = modeling.measurements;

interface ParameterDefinition {
  name: string;
  type: string;
  initial: number;
  caption: string;
}

export interface UnderDeskMountParams {
  deviceWidth?: number;
  deviceDepth?: number;
  deviceHeight?: number;
  sideClearance?: number;
  topClearance?: number;
  flangeWidth?: number;
  bracketThickness?: number;
  shelfWidth?: number;
  lipHeight?: number;
  lipThickness?: number;
  endClearance?: number;
  holeCount?: number;
  screwClearance?: number;
  screwHeadDiameter?: number;
  screwHeadDepth?: number;
  printSpacing?: number;
}

interface ResolvedParams {
  deviceWidth: number;
  deviceDepth: number;
  deviceHeight: number;
  sideClearance: number;
  topClearance: number;
  flangeWidth: number;
  bracketThickness: number;
  shelfWidth: number;
  lipHeight: number;
  lipThickness: number;
  endClearance: number;
  holeCount: number;
  screwClearance: number;
  screwHeadDiameter: number;
  screwHeadDepth: number;
  printSpacing: number;
}

type BoundingBox = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
];

const DEFAULTS: ResolvedParams = {
  // Ubiquiti USW-Pro-Max-16 dimensions from UI tech specs.
  deviceWidth: 325.1,
  deviceDepth: 160,
  deviceHeight: 43.7,
  sideClearance: 1.5,
  topClearance: 3,
  flangeWidth: 24,
  bracketThickness: 5,
  shelfWidth: 18,
  lipHeight: 7,
  lipThickness: 4,
  endClearance: 16,
  holeCount: 4,
  screwClearance: 4.5,
  screwHeadDiameter: 9,
  screwHeadDepth: 2.5,
  printSpacing: 24,
};

export const getParameterDefinitions = (): ParameterDefinition[] => [
  { name: 'deviceWidth', type: 'number', initial: DEFAULTS.deviceWidth, caption: 'Switch width (mm):' },
  { name: 'deviceDepth', type: 'number', initial: DEFAULTS.deviceDepth, caption: 'Switch depth (mm):' },
  { name: 'deviceHeight', type: 'number', initial: DEFAULTS.deviceHeight, caption: 'Switch height (mm):' },
  { name: 'sideClearance', type: 'number', initial: DEFAULTS.sideClearance, caption: 'Side clearance per bracket (mm):' },
  { name: 'topClearance', type: 'number', initial: DEFAULTS.topClearance, caption: 'Desk clearance above switch (mm):' },
  { name: 'shelfWidth', type: 'number', initial: DEFAULTS.shelfWidth, caption: 'Bottom support shelf width (mm):' },
  { name: 'flangeWidth', type: 'number', initial: DEFAULTS.flangeWidth, caption: 'Desk mounting flange width (mm):' },
  { name: 'bracketThickness', type: 'number', initial: DEFAULTS.bracketThickness, caption: 'Bracket wall thickness (mm):' },
];

function resolveParams(params: UnderDeskMountParams = {}): ResolvedParams {
  return {
    deviceWidth: params.deviceWidth ?? DEFAULTS.deviceWidth,
    deviceDepth: params.deviceDepth ?? DEFAULTS.deviceDepth,
    deviceHeight: params.deviceHeight ?? DEFAULTS.deviceHeight,
    sideClearance: params.sideClearance ?? DEFAULTS.sideClearance,
    topClearance: params.topClearance ?? DEFAULTS.topClearance,
    flangeWidth: params.flangeWidth ?? DEFAULTS.flangeWidth,
    bracketThickness: params.bracketThickness ?? DEFAULTS.bracketThickness,
    shelfWidth: params.shelfWidth ?? DEFAULTS.shelfWidth,
    lipHeight: params.lipHeight ?? DEFAULTS.lipHeight,
    lipThickness: params.lipThickness ?? DEFAULTS.lipThickness,
    endClearance: params.endClearance ?? DEFAULTS.endClearance,
    holeCount: Math.max(2, Math.floor(params.holeCount ?? DEFAULTS.holeCount)),
    screwClearance: params.screwClearance ?? DEFAULTS.screwClearance,
    screwHeadDiameter: params.screwHeadDiameter ?? DEFAULTS.screwHeadDiameter,
    screwHeadDepth: params.screwHeadDepth ?? DEFAULTS.screwHeadDepth,
    printSpacing: params.printSpacing ?? DEFAULTS.printSpacing,
  };
}

function bracketLength(params: ResolvedParams): number {
  return params.deviceDepth - (params.endClearance * 2);
}

function holeOffsets(length: number, count: number): number[] {
  if (count === 2) {
    return [-(length / 2) + 18, (length / 2) - 18];
  }

  const usableLength = length - 36;
  const step = usableLength / (count - 1);
  return Array.from({ length: count }, (_, index) => (-(usableLength / 2)) + (step * index));
}

function mountingHole(y: number, params: ResolvedParams): Geom3 {
  const x = -(params.flangeWidth / 2);
  const through = translate(
    [x, y, -0.2],
    cylinder({ height: params.bracketThickness + 0.4, radius: params.screwClearance / 2 })
  );

  const counterbore = translate(
    [x, y, params.bracketThickness - params.screwHeadDepth],
    cylinder({ height: params.screwHeadDepth + 0.2, radius: params.screwHeadDiameter / 2 })
  );

  return union(through, counterbore);
}

function sideBracket(params: ResolvedParams): Geom3 {
  const length = bracketLength(params);
  const verticalDrop = params.deviceHeight + params.topClearance;

  const flange = cuboid({
    size: [params.flangeWidth, length, params.bracketThickness],
    center: [-(params.flangeWidth / 2), 0, params.bracketThickness / 2],
  });

  const wall = cuboid({
    size: [params.bracketThickness, length, verticalDrop + params.bracketThickness],
    center: [-(params.bracketThickness / 2), 0, (params.bracketThickness - verticalDrop) / 2],
  });

  const shelf = cuboid({
    size: [params.shelfWidth, length, params.bracketThickness],
    center: [params.shelfWidth / 2, 0, -verticalDrop - (params.bracketThickness / 2)],
  });

  const lip = cuboid({
    size: [params.lipThickness, length, params.lipHeight],
    center: [
      params.shelfWidth - (params.lipThickness / 2),
      0,
      -verticalDrop + (params.lipHeight / 2),
    ],
  });

  const body = union(flange, wall, shelf, lip);
  const holes = holeOffsets(length, params.holeCount).map((y) => mountingHole(y, params));

  return subtract(body, ...holes);
}

function bounds(geometry: Geom3): BoundingBox {
  return measureBoundingBox(geometry) as BoundingBox;
}

function layFlatForPrinting(geometry: Geom3): Geom3 {
  const rotated = rotate([0, -Math.PI / 2, 0], geometry);
  const [min] = bounds(rotated);
  return translate([-min[0], -min[1], -min[2]], rotated);
}

export function unifiProMax16UnderDeskMountAssembly(params: UnderDeskMountParams = {}): Geom3 {
  const resolved = resolveParams(params);
  const halfGap = (resolved.deviceWidth / 2) + resolved.sideClearance;
  const leftBracket = translate([-halfGap, 0, 0], sideBracket(resolved));
  const rightBracket = translate([halfGap, 0, 0], mirrorX(sideBracket(resolved)));

  return union(leftBracket, rightBracket);
}

export function unifiProMax16UnderDeskMount(params: UnderDeskMountParams = {}): Geom3 {
  const resolved = resolveParams(params);
  const leftBracket = layFlatForPrinting(sideBracket(resolved));
  const rightBracket = layFlatForPrinting(mirrorX(sideBracket(resolved)));
  const [, leftMax] = bounds(leftBracket);

  return union(
    leftBracket,
    translate([leftMax[0] + resolved.printSpacing, 0, 0], rightBracket)
  );
}

export function main(params: UnderDeskMountParams = {}): Geom3 {
  return unifiProMax16UnderDeskMount(params);
}

export default main;
