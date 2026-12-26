/**
 * Doorbell mounting plate — TS port of legacy/jscad/doorbell-bracket.jscad (v1).
 *
 * Coordinates match the v1 original: centered in X/Y, z runs from 0 (back of the
 * plate) up to 6mm (top of the rim). v1 `cube({center:[true,true,false]})` and
 * `cylinder({h})` start at z = 0; v2 `cuboid`/`cylinder` are centered on the
 * origin, so every primitive here goes through `slab`/`hole`, which lift it to
 * start at a given z.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';

const { cylinder, cuboid } = modeling.primitives;
const { union, subtract } = modeling.booleans;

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

const HOLE_THREAD = 3.5 / 2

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

/** Overshoot so hole cutters never share a face with the plate surfaces. */
const EPS = 0.01

/** A box centered in X/Y whose z runs from `z0` to `z0 + depth` (v1 center:[true,true,false]). */
function slab(width: number, height: number, depth: number, z0: number = 0): Geom3 {
  return cuboid({ size: [width, height, depth], center: [0, 0, z0 + depth / 2] })
}

function plate(): Geom3 {
  return union(
    slab(OUTER_WIDTH, OUTER_HEIGHT, OUTER_DEPTH),
    slab(INNER_WIDTH, INNER_HEIGHT, INNER_DEPTH, OUTER_DEPTH)
  )
}

function outerWall(): Geom3 {
  return subtract(
    slab(OUTER_WIDTH, OUTER_HEIGHT, OUTER_WALL_DEPTH, OUTER_DEPTH),
    slab(OUTER_WIDTH - OUTER_WALL, OUTER_HEIGHT - OUTER_WALL, OUTER_WALL_DEPTH, OUTER_DEPTH)
  )
}

/** A vertical hole through the plate + pad (z 0..PLATE_DEPTH, with EPS overshoot). */
function hole(x: number, y: number, r: number = HOLE_THREAD): Geom3 {
  const height = PLATE_DEPTH + 2 * EPS
  return cylinder({ height, radius: r, center: [x, y, height / 2 - EPS] })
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
