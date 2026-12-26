/**
 * Additive hole schedule (v1 §E/§G). Two stages:
 *   1. expandGenerator — dispatch on gen.mode over the 4 frozen modes:
 *        'row' (auto count along dir) | 'fixedSpacing' (mm pitch along dir) |
 *        'grid' (countU×countV) | 'midpointsOf' (midpoints of a named earlier
 *        generator's holes — collision-free).
 *   2. buildSchedule — synthesize the panel-scalar generators (front row, optional
 *        back row, vertical holes) from the scalar params, expand ALL generators in
 *        declared order (so a later generator can midpointsOf an earlier one), then
 *        append the explicit holes[] verbatim. Generators never replace explicit holes.
 *        holesPerRail:0 suppresses the synthesized front (and back) row, so a profile
 *        can define its own holes[]/generators[] exclusively.
 *
 * Cross-axis seat (errata TS-1): a row varying along `u` seats at v = gen.seatV
 * (default face center 0.5); the synthesized front/back rows pass seatV = rowVFrac
 * so their head recess sits inside the plate band (the v1 mid-plate look).
 *
 * noUncheckedIndexedAccess: midpointsOf resolves refs via a Map (has/get) and guards
 * every array element as `number | undefined` — no `!` assertions, no forward refs.
 */

import type {
  FrenchCleatParams, GeneratorSpec, HoleOverride, HoleSpec, HoleType,
  ResolvedConfig, ResolvedHole, Units,
} from './params.js';
import { resolveHoleScrew } from './config.js';
import { faceExtent } from './faces.js';
import { autoFracs } from './spacing.js';

/**
 * Fractions placed by mm `pitch` from `margin` up to len-margin (count derived from
 * the pitch). Falls back to centered if the pitch cannot fit a single step.
 */
function fixedFracs(len: number, margin: number, pitch: number): number[] {
  if (!(pitch > 0)) return [0.5];
  const out: number[] = [];
  for (let x = margin; x <= (len - margin) + 1e-9; x += pitch) out.push(x / len);
  if (out.length === 0) out.push(0.5);
  return out;
}

/**
 * Merge a generator's `hole` override onto a concrete (u,v) → a ResolvedHole.
 *
 * The override is SPREAD over the common-field surface (like the explicit-hole path
 * in buildSchedule), so no override field can be silently dropped — a newly-added
 * `HoleCommon` field (e.g. `units`, `headFace`, `holeClearance`) flows through
 * automatically instead of needing a matching line here (errata TS-5). The required
 * frozen fields (face/u/v/units/depth/type/tilt/screw) are then written explicitly so
 * they always resolve, and `ov.units` is honored (falls back to the caller's default).
 *
 * NOTE: the frozen `HoleOverride = Partial<Omit<HoleSpec, 'u'|'v'|'face'>>` collapses
 * over the union (Omit does not distribute) to the COMMON fields only, so a generator
 * override carries type/depth/tilt/screw/units but NO type-specific geometry (bigD,
 * slotLength, …). Generator-produced holes are therefore plain / counterbore /
 * countersink; rich hole types come through the explicit `holes[]` list. This is the
 * frozen contract and matches v1's panel generators (all counterbore).
 */
function makeGenHole(
  geom: ResolvedConfig, face: HoleSpec['face'], ov: HoleOverride, u: number, v: number, units: Units,
): ResolvedHole {
  const type: HoleType = (ov.type as HoleType | undefined) ?? 'counterbore';
  return {
    ...ov,
    face,
    u,
    v,
    units: ov.units ?? units,
    depth: ov.depth ?? 'through',
    type,
    tiltU: ov.tiltU ?? 0,
    tiltV: ov.tiltV ?? 0,
    screw: resolveHoleScrew(geom, ov),
  };
}

/**
 * Expand a generator into concrete holes. Dispatch on gen.mode. midpointsOf reads
 * `expandedByName` (a Map) and THROWS if the ref is unknown / not yet expanded.
 */
export function expandGenerator(
  geom: ResolvedConfig, gen: GeneratorSpec, expandedByName: Map<string, ResolvedHole[]>,
): ResolvedHole[] {
  const ext = faceExtent(geom, gen.face);
  const ov = gen.hole ?? {};
  const seatV = gen.seatV ?? 0.5;

  // midpointsOf:<ref> — place at the midpoints BETWEEN a named earlier generator's
  // holes, in the u-length mm domain, re-expressed as a fraction of THIS face's uLen.
  if (gen.mode === 'midpointsOf') {
    const ref = expandedByName.get(gen.ref);
    if (!ref) {
      throw new Error(
        `expandGenerator: generator '${gen.name}' midpointsOf '${gen.ref}' references an ` +
        `unknown or not-yet-expanded generator — declare '${gen.ref}' earlier in the schedule`,
      );
    }
    const refUmm = ref
      .map((h) => {
        const rext = faceExtent(geom, h.face);
        return h.units === 'frac' ? h.u * rext.uLen : h.u;
      })
      .sort((a, b) => a - b);
    const mids: number[] = [];
    for (let m = 0; m < refUmm.length - 1; m++) {
      const a = refUmm[m];
      const b = refUmm[m + 1];
      if (a == null || b == null) continue;   // noUncheckedIndexedAccess guard
      mids.push((a + b) / 2);
    }
    return mids.map((mMm) => makeGenHole(geom, gen.face, ov, mMm / ext.uLen, seatV, 'frac'));
  }

  // grid: countU × countV, auto-spaced on each axis.
  if (gen.mode === 'grid') {
    const us = autoFracs(Math.max(1, gen.countU), ext.uLen, gen.marginU ?? 0);
    const vs = autoFracs(Math.max(1, gen.countV), ext.vLen, gen.marginV ?? 0);
    const grid: ResolvedHole[] = [];
    for (const uf of us) {
      for (const vf of vs) grid.push(makeGenHole(geom, gen.face, ov, uf, vf, 'frac'));
    }
    return grid;
  }

  // row (auto count) | fixedSpacing (mm pitch) — a line along `dir`.
  const dir = gen.dir ?? 'u';
  const alongLen = dir === 'v' ? ext.vLen : ext.uLen;
  const alongMargin = dir === 'v' ? (gen.marginV ?? 0) : (gen.marginU ?? 0);
  let positions: number[];
  if (gen.mode === 'fixedSpacing') {
    positions = fixedFracs(alongLen, alongMargin, gen.spacing);
  } else {
    const count = gen.count ?? 1;
    positions = autoFracs(Math.max(1, count), alongLen, alongMargin);
  }

  // Cross-axis seat: a row along +v seats at u = 0.5 (no seatU in scope); a row along
  // +u seats at v = seatV (errata TS-1 — the mid-plate front/back rows use it).
  if (dir === 'v') {
    return positions.map((vf) => makeGenHole(geom, gen.face, ov, 0.5, vf, 'frac'));
  }
  return positions.map((uf) => makeGenHole(geom, gen.face, ov, uf, seatV, 'frac'));
}

/**
 * Additive schedule (v1 §E/§G): (1) synthesize the panel-scalar generators from the
 * scalar params — front row (holesPerRail+edgeMargin), optional back row (backRow),
 * and vertical holes (verticalHoles/verticalCount) on the BOTTOM plate; screwTilt is
 * injected as the front/back rows' tiltV (C3). (2) append structured.generators;
 * expand ALL in declared order. (3) append structured.holes verbatim (defaults
 * merged, screw resolved). Generators never replace explicit holes.
 *
 * holesPerRail:0 suppresses the synthesized front (and back) row, letting a profile
 * define its own holes[]/generators[] exclusively (NaN still falls back to 3). Note
 * that verticalHoles with verticalCount:0 midpointsOf the 'front-row' generator, so
 * enabling it while the front row is suppressed will throw a clear ref error.
 */
export function buildSchedule(
  geom: ResolvedConfig,
  params: FrenchCleatParams,
  structured: { generators?: GeneratorSpec[]; holes?: HoleSpec[] },
): ResolvedHole[] {
  const expandedByName = new Map<string, ResolvedHole[]>();
  const holes: ResolvedHole[] = [];

  const perRailRaw = Math.floor(Number(params.holesPerRail ?? 3));
  const perRail = Number.isFinite(perRailRaw) ? Math.max(0, perRailRaw) : 3;
  const edgeMargin = Number(params.edgeMargin) || 0;
  const screwTilt = Number(params.screwTilt) || 0;
  const verticalCount = Math.max(0, Math.floor(Number(params.verticalCount)) || 0);
  // Seat the front/back row mid-plate so it is visible and its head recess sits in
  // the plate band (errata TS-1). height > 0 whenever a body exists.
  const rowVFrac = geom.height > 0 ? (geom.plateHeight * 0.5) / geom.height : 0.5;

  const gens: GeneratorSpec[] = [];
  // holesPerRail:0 suppresses the synthesized front (and back) row entirely, so a
  // profile can define its own holes/generators exclusively (see the docblock).
  if (perRail >= 1) {
    gens.push({
      name: 'front-row', face: 'front', mode: 'row', count: perRail, dir: 'u',
      marginU: edgeMargin, seatV: rowVFrac,
      hole: { type: 'counterbore', tiltV: screwTilt },
    });
  }
  if (params.backRow && perRail >= 1) {
    gens.push({
      name: 'back-row', face: 'back', mode: 'row', count: perRail, dir: 'u',
      marginU: edgeMargin, seatV: rowVFrac,
      hole: { type: 'counterbore', tiltV: screwTilt },
    });
  }
  if (params.verticalHoles) {
    // Vertical top-down mounting holes go on the BOTTOM plate (NOT the degenerate
    // bevel apex 'top'), so they land on real stock and reproduce the object-rail
    // holes after the 180° mate rotation. verticalCount>0 → that many auto-spaced;
    // 0 → midpointsOf the front row (collision-free, needs a front row with ≥2 holes).
    if (verticalCount > 0) {
      gens.push({
        name: 'vertical-holes', face: 'bottom', mode: 'row', count: verticalCount, dir: 'u',
        marginU: edgeMargin, seatV: 0.5, hole: { type: 'counterbore' },
      });
    } else {
      gens.push({
        name: 'vertical-holes', face: 'bottom', mode: 'midpointsOf', ref: 'front-row',
        seatV: 0.5, hole: { type: 'counterbore' },
      });
    }
  }

  for (const gen of gens.concat(structured.generators ?? [])) {
    const expanded = expandGenerator(geom, gen, expandedByName);
    expandedByName.set(gen.name, expanded);
    for (const h of expanded) holes.push(h);
  }

  // Explicit holes[] append verbatim (defaults merged, screw + type-specific fields
  // pass through unchanged).
  for (const h of structured.holes ?? []) {
    holes.push({
      ...h,
      units: h.units ?? 'frac',
      depth: h.depth ?? 'through',
      type: (h.type as HoleType | undefined) ?? 'counterbore',
      tiltU: h.tiltU ?? 0,
      tiltV: h.tiltV ?? 0,
      screw: resolveHoleScrew(geom, h),
    });
  }

  return holes;
}
