/**
 * Param → resolved config. Pure param math (no CSG): coerce + defaults, resolve
 * the `0 = auto` sentinels (hookRise, plateThickness), derive the Y landmarks and
 * the mateClearance bevel-drop, resolve per-hole screw geometry.
 */

import type {
  FrenchCleatParams, ResolvedConfig, ScrewGeom, ScrewOverride, ScrewSpecName,
} from './params.js';
import { DEFAULTS, SCREW_SPECS } from './params.js';

/**
 * spec !== 'custom' → the SCREW_SPECS preset; else the raw fields (countersinkAngle
 * defaults to 90). `raw` is Partial so unset fields fall back to a preset/global.
 */
export function resolveScrewSpec(spec: ScrewSpecName, raw: Partial<ScrewGeom>): ScrewGeom {
  if (spec !== 'custom') {
    const preset = SCREW_SPECS[spec];
    if (!preset) {
      throw new Error(`resolveScrewSpec: unknown screwSpec '${spec}'`);
    }
    return { ...preset };
  }
  return {
    shankD: raw.shankD ?? DEFAULTS.shankD,
    headD: raw.headD ?? DEFAULTS.headD,
    headDepth: raw.headDepth ?? DEFAULTS.headDepth,
    countersinkAngle: raw.countersinkAngle ?? 90,
  };
}

/**
 * Per-hole screw resolution (v1 errata E8): a per-hole preset reads the table;
 * otherwise the raw fields ride on `geom.screw` (an unset field inherits the
 * global). With no overrides this reproduces `geom.screw` exactly.
 */
export function resolveHoleScrew(geom: ResolvedConfig, rec: ScrewOverride): ScrewGeom {
  const g = geom.screw;
  const raw: Partial<ScrewGeom> = {
    shankD: rec.shankD ?? g.shankD,
    headD: rec.headD ?? g.headD,
    headDepth: rec.headDepth ?? g.headDepth,
    countersinkAngle: rec.countersinkAngle ?? g.countersinkAngle,
  };
  return resolveScrewSpec(rec.screwSpec ?? 'custom', raw);
}

const NON_NEGATIVE: ReadonlyArray<keyof ResolvedConfig> = [
  'length', 'cleatThickness', 'hookRise', 'plateHeight', 'plateThickness',
  'mateClearance', 'holeClearance', 'returnLip', 'hookTipSize', 'plateOverhang',
  'plateFillet',
];

/**
 * Coerce + defaults, resolve `0 = auto` sentinels (hookRise → t·tan(bevel);
 * plateThickness → cleatThickness), derive Y landmarks + the mateClearance
 * bevel-drop. THROWS on any negative resolved dimension or a mateClearance that
 * inverts the body.
 */
export function resolveConfig(params: FrenchCleatParams): ResolvedConfig {
  const p = { ...DEFAULTS, ...params };

  const cleatThickness = Number(p.cleatThickness);
  const bevelAngle = Number(p.bevelAngle);
  // HARD guardrail: the bevel is a right-triangle rise, so the angle must be strictly
  // inside (0, 90). At 90° tan explodes (hookRise → ∞); at ≤0 the hook has no rise.
  // The panel caption advertises 1..89 — enforce the open interval that keeps tan finite.
  if (!(bevelAngle > 0 && bevelAngle < 90)) {
    throw new Error(
      `resolveConfig: bevelAngle ${bevelAngle} is out of range — must be within (0, 90) ` +
      `exclusive (panel range 1..89); bevelAngle 90 makes tan(bevel) explode`,
    );
  }
  const plateHeight = Number(p.plateHeight);
  const length = Number(p.length);
  const fn = Math.max(3, Math.floor(Number(p.fn)) || 48);

  // Sentinel-auto: hookRise 0 → thickness·tan(bevel); plateThickness 0 → cleat.
  const hookRiseRaw = Number(p.hookRise) || 0;
  const hookRise = hookRiseRaw > 0 ? hookRiseRaw : cleatThickness * Math.tan(bevelAngle * Math.PI / 180);
  const plateThicknessRaw = Number(p.plateThickness) || 0;
  const plateThickness = plateThicknessRaw > 0 ? plateThicknessRaw : cleatThickness;

  const mateClearance = Number(p.mateClearance) || 0;
  const holeClearance = Number(p.holeClearance) || 0;
  const returnLip = Number(p.returnLip) || 0;
  const hookTip = p.hookTip ?? 'sharp';
  const hookTipSize = Number(p.hookTipSize) || 0;
  const plateOverhang = Number(p.plateOverhang) || 0;
  const plateFillet = Number(p.plateFillet) || 0;

  const screw = resolveScrewSpec(p.screwSpec ?? 'custom', {
    shankD: Number(p.shankD),
    headD: Number(p.headD),
    headDepth: Number(p.headDepth),
    countersinkAngle: Number(p.countersinkAngle),
  });

  const bevelBaseY = plateHeight;            // back-top corner (bevel start)
  const bevelTopY = plateHeight + hookRise;  // front-top corner (bevel end)

  // mateClearance sets the mating bevel back perpendicular to the 45° face; a
  // perpendicular offset of a line of slope hookRise/t is a vertical drop
  // Δy = c·slope/t. bevelDrop is 0 at the default so the body is unchanged.
  const slope = Math.hypot(cleatThickness, hookRise) || cleatThickness || 1;
  const bevelDrop = (cleatThickness > 0 && mateClearance > 0) ? mateClearance * slope / cleatThickness : 0;
  const backTopY = bevelBaseY - bevelDrop;
  const apexY = bevelTopY - bevelDrop;

  const lipW = returnLip > 0 ? Math.min(returnLip, cleatThickness) : 0;
  const topY = apexY + returnLip;
  const height = Math.max(topY, plateHeight);

  const geom: ResolvedConfig = {
    length, cleatThickness, bevelAngle, hookRise,
    plateHeight, plateThickness, plateOverhang, plateFillet,
    returnLip, hookTip, hookTipSize,
    mateClearance, holeClearance, fn,
    bevelBaseY, bevelTopY, bevelDrop, backTopY, apexY,
    lipW, topY, height,
    screw,
  };

  // HARD guardrail: no negative resolved dimension.
  for (const k of NON_NEGATIVE) {
    const val = geom[k] as number;
    if (!(val >= 0)) {
      throw new Error(`resolveConfig: ${k} resolved to ${val} (must be >= 0)`);
    }
  }
  // mateClearance so large it lowers the bevel below the plate base inverts the body.
  if (backTopY < -1e-9) {
    throw new Error(
      `resolveConfig: mateClearance ${mateClearance} lowers the bevel below the plate base ` +
      `(backTop=${backTopY.toFixed(3)}) — reduce mateClearance`,
    );
  }

  return geom;
}
