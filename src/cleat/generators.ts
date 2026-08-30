/**
 * Additive hole schedule. Tracer scope: the front-row generator (`row` mode) only,
 * synthesized from the scalar params, plus the verbatim explicit `holes[]` append.
 * grid / fixedSpacing / midpointsOf and the back-row / vertical-holes synthesis are
 * later beads (they throw / are skipped here); the GeneratorSpec union already fixes
 * their shape.
 */

import type {
  FrenchCleatParams, GeneratorSpec, HoleOverride, HoleSpec, HoleType,
  ResolvedConfig, ResolvedHole, Units,
} from './params.js';
import { resolveHoleScrew } from './config.js';
import { faceExtent } from './faces.js';

/** n evenly-spaced fractions (0..1) between the two margins; n<=1 centers at 0.5. */
function autoFracs(n: number, len: number, margin: number): number[] {
  if (n <= 1) return [0.5];
  const span = len - 2 * margin;
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push((margin + i * span / (n - 1)) / len);
  return out;
}

/** Merge a generator's `hole` override onto a concrete (u,v) → a ResolvedHole. */
function makeGenHole(
  geom: ResolvedConfig, face: HoleSpec['face'], ov: HoleOverride, u: number, v: number, units: Units,
): ResolvedHole {
  const type: HoleType = (ov.type as HoleType | undefined) ?? 'counterbore';
  const depth = ov.depth ?? 'through';
  return {
    face,
    u,
    v,
    units,
    depth,
    type,
    tiltU: ov.tiltU ?? 0,
    tiltV: ov.tiltV ?? 0,
    screw: resolveHoleScrew(geom, ov),
    ...(ov.holeClearance != null ? { holeClearance: ov.holeClearance } : {}),
    ...(ov.headFace != null ? { headFace: ov.headFace } : {}),
  };
}

/**
 * Expand a generator into concrete holes. Dispatch on gen.mode; the tracer path
 * only exercises 'row'. THROWS on the not-yet-implemented modes (shape is fixed by
 * the GeneratorSpec union).
 */
export function expandGenerator(
  geom: ResolvedConfig, gen: GeneratorSpec, _expandedByName: Map<string, ResolvedHole[]>,
): ResolvedHole[] {
  const mode = gen.mode ?? 'row';
  if (mode !== 'row') {
    throw new Error(`expandGenerator: mode '${mode}' is not yet implemented (tracer builds 'row' only)`);
  }
  const ext = faceExtent(geom, gen.face);
  const ov = gen.hole ?? {};
  const dir = ('dir' in gen ? gen.dir : undefined) ?? 'u';
  const count = ('count' in gen ? gen.count : undefined) ?? 1;
  const alongLen = dir === 'v' ? ext.vLen : ext.uLen;
  const alongMargin = dir === 'v' ? (gen.marginV ?? 0) : (gen.marginU ?? 0);
  const positions = autoFracs(Math.max(1, count), alongLen, alongMargin);

  // Cross-axis seat: the frozen HoleOverride omits u/v, so a row seats at face
  // center (0.5) on its cross axis — see docs/errata-ts.md TS-1 (no channel for the
  // v1 mid-plate `rowVFrac` seat).
  if (dir === 'v') {
    return positions.map((vf) => makeGenHole(geom, gen.face, ov, 0.5, vf, 'frac'));
  }
  return positions.map((uf) => makeGenHole(geom, gen.face, ov, uf, 0.5, 'frac'));
}

/**
 * Additive schedule (v1 §E/§G): (1) synthesize the front-row generator from scalar
 * params (screwTilt → front-row tiltV, C3); (2) expand in declared order; (3) append
 * structured.holes verbatim. Generators never replace explicit holes.
 *
 * Tracer scope: front-row synth only. back-row / vertical-holes and structured
 * generators are later beads.
 */
export function buildSchedule(
  geom: ResolvedConfig,
  params: FrenchCleatParams,
  structured: { generators?: GeneratorSpec[]; holes?: HoleSpec[] },
): ResolvedHole[] {
  const expandedByName = new Map<string, ResolvedHole[]>();
  const holes: ResolvedHole[] = [];

  const perRail = Math.max(1, Math.floor(Number(params.holesPerRail ?? 3)) || 3);
  const edgeMargin = Number(params.edgeMargin) || 0;
  const screwTilt = Number(params.screwTilt) || 0;

  const frontRow: GeneratorSpec = {
    name: 'front-row',
    face: 'front',
    mode: 'row',
    count: perRail,
    dir: 'u',
    marginU: edgeMargin,
    hole: { type: 'counterbore', tiltV: screwTilt },
  };

  const gens: GeneratorSpec[] = [frontRow];
  for (const gen of gens) {
    const expanded = expandGenerator(geom, gen, expandedByName);
    expandedByName.set(gen.name, expanded);
    for (const h of expanded) holes.push(h);
  }

  // Explicit holes[] append verbatim (defaults merged, screw resolved).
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
