import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';

const { cylinder, cuboid } = modeling.primitives;
const { union, subtract } = modeling.booleans;
const { translate } = modeling.transforms;

// Dimensions in millimeters
const OUTER_WIDTH = 67.9
const OUTER_HEIGHT = 133.89
const OUTER_DEPTH = 3
const OUTER_WALL = 4
const OUTER_WALL_DEPTH = 3
const INNER_WIDTH = 60
const INNER_HEIGHT = 125
const INNER_DEPTH = 0.5

const BRACKET_WIDTH = 40
const BRACKET_HEIGHT = 112
const BRACKET_DEPTH = 3
const BRACKET_WALL = 5
const BRACKET_WALL_OFFSET = 2

const HOLE_THREAD = 3.5 / 2
const HOLE_HEAD = 5 / 2
const HOLE_HEAD_DEPTH = 2

const HOLES: readonly [number, number][] = [
  [0, OUTER_HEIGHT / 2 - 13.37],           // top plate
  [0, OUTER_HEIGHT / 2 - 38],              // top plate
  [0, 0 - (OUTER_HEIGHT / 2) + 13.37],     // bottom plate
  [0, 0 - (OUTER_HEIGHT / 2) + 38],        // bottom plate
  [0 - (BRACKET_WIDTH / 2) + 8, BRACKET_HEIGHT / 2 - 15],  // top left bracket
  [BRACKET_WIDTH / 2 - 8, BRACKET_HEIGHT / 2 - 15],          // top right bracket
  [0, 0 - (BRACKET_HEIGHT / 2) + 15],      // bottom bracket
]

const PLATE_DEPTH = OUTER_DEPTH + INNER_DEPTH

function plate(): Geom3 {
  const outer = cuboid({
    size: [OUTER_WIDTH, OUTER_HEIGHT, OUTER_DEPTH],
    center: [0, 0, 0]
  })
  const inner = translate([0, 0, OUTER_DEPTH], cuboid({
    size: [INNER_WIDTH, INNER_HEIGHT, INNER_DEPTH],
    center: [0, 0, 0]
  }))
  return union(outer, inner)
}

function outerWall(): Geom3 {
  const outer = cuboid({
    size: [OUTER_WIDTH, OUTER_HEIGHT, OUTER_WALL_DEPTH],
    center: [0, 0, 0]
  })
  const inner = cuboid({
    size: [OUTER_WIDTH - OUTER_WALL, OUTER_HEIGHT - OUTER_WALL, OUTER_WALL_DEPTH],
    center: [0, 0, 0]
  })
  return translate([0, 0, OUTER_DEPTH], subtract(outer, inner))
}

function bracket(): Geom3 {
  const inner = cuboid({
    size: [BRACKET_WIDTH + BRACKET_WALL_OFFSET, BRACKET_HEIGHT + BRACKET_WALL_OFFSET, PLATE_DEPTH + BRACKET_DEPTH],
    center: [0, 0, 0]
  })

  const outer = cuboid({
    size: [BRACKET_WIDTH + BRACKET_WALL + BRACKET_WALL_OFFSET, BRACKET_HEIGHT + BRACKET_WALL + BRACKET_WALL_OFFSET, PLATE_DEPTH + BRACKET_DEPTH],
    center: [0, 0, 0]
  })

  const bottomHole = translate([0, -BRACKET_WALL], cuboid({
    size: [BRACKET_WIDTH / 2, BRACKET_HEIGHT, PLATE_DEPTH + BRACKET_DEPTH],
    center: [0, 0, 0]
  }))

  return subtract(outer, inner, bottomHole)
}

function hole(x: number, y: number, r: number = HOLE_THREAD, depth: number = OUTER_DEPTH + INNER_DEPTH): Geom3 {
  return translate([x, y, 0], cylinder({ height: depth, radius: r }))
}

function holes(): Geom3 {
  return union(
    HOLES.map(([x, y]) => hole(x, y))
  )
}

export function doorbellBracket(): Geom3 {
  const extraHoles = union(
    hole(0, 0, 15),
    hole(0, BRACKET_HEIGHT / 8, 10),
    hole(0, 0 - (BRACKET_HEIGHT / 8), 10)
  )

  return subtract(
    union(plate(), outerWall()),
    holes(),
    extraHoles
  )
}

export default doorbellBracket;
