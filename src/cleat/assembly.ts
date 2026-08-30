/**
 * Compose the cleat and the assembly wraps. Tracer scope: buildCleat = body −
 * hole tools (features are a later bead — non-empty features throw). previewPair /
 * arrayStrip are the frozen assembly helpers, exercised only when their params fire.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { FeatureSpec, ResolvedConfig, ResolvedHole } from './params.js';
import { buildCleatBody } from './body.js';
import { buildHoleTool } from './holes.js';

const { union, subtract } = modeling.booleans;
const { rotateZ, translate } = modeling.transforms;

/** body − (hole tools). Positive/negative features are a later bead. */
export function buildCleat(
  geom: ResolvedConfig, holes: ResolvedHole[], features: FeatureSpec[],
): Geom3 {
  if (features.length > 0) {
    throw new Error(`buildCleat: features are not yet implemented (later bead); got ${features.length}`);
  }
  const body = buildCleatBody(geom);
  if (holes.length === 0) return body;
  const tools = holes.map((h) => buildHoleTool(geom, h));
  return subtract(body, tools.length > 1 ? union(tools) : tools[0]!);
}

/** The mating pair: THE SAME part rotated 180° about Z, offset +Y by interlock. */
export function previewPair(cleat: Geom3, interlock: number): Geom3 {
  const mate = translate([0, interlock, 0], rotateZ(Math.PI, cleat));
  return union(cleat, mate);
}

/** Repeat the cleat into a strip of `count` copies at `spacing` pitch along +Z. */
export function arrayStrip(cleat: Geom3, count: number, spacing: number): Geom3 {
  if (count <= 1) return cleat;
  const copies: Geom3[] = [];
  for (let i = 0; i < count; i++) copies.push(translate([0, 0, i * spacing], cleat));
  return union(copies);
}
