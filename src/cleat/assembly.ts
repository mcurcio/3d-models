/**
 * Compose the cleat and the assembly wraps. buildCleat = body + feature adds −
 * (hole tools ∪ feature cuts). previewPair / arrayStrip are the frozen assembly
 * helpers, exercised only when their params fire.
 */

import modeling from '@jscad/modeling';
import type { Geom3 } from '@jscad/modeling/src/geometries/geom3';
import type { FeatureSpec, ResolvedConfig, ResolvedHole } from './params.js';
import { buildCleatBody } from './body.js';
import { buildHoleTool } from './holes.js';
import { buildFeature } from './features.js';

const { union, subtract } = modeling.booleans;
const { rotateZ, translate } = modeling.transforms;

/**
 * body + feature adds − (hole tools ∪ feature cuts). Positive features (endStop /
 * restLip / alignment nub) union onto the body before the holes and grooves are cut.
 */
export function buildCleat(
  geom: ResolvedConfig, holes: ResolvedHole[], features: FeatureSpec[],
): Geom3 {
  let body = buildCleatBody(geom);

  const adds: Geom3[] = [];
  const cuts: Geom3[] = [];
  for (const f of features) {
    const r = buildFeature(geom, f);
    if (r.add) adds.push(r.add);
    if (r.cut) cuts.push(r.cut);
  }
  if (adds.length) body = union([body, ...adds]);

  const subs = holes.map((h) => buildHoleTool(geom, h)).concat(cuts);
  if (subs.length === 0) return body;
  return subtract(body, subs.length > 1 ? union(subs) : subs[0]!);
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
