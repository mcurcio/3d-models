/**
 * Shared hole/feature spacing math.
 *
 * Sits BELOW generators/features in the frozen DAG (errata TS-4): pure numeric,
 * zero imports, imported DOWNWARD — no sibling cycle. Single home for `autoFracs`,
 * which was a byte-identical copy in generators.ts and features.ts.
 */

/** n evenly-spaced fractions (0..1) between the two margins; n<=1 centers at 0.5. */
export function autoFracs(n: number, len: number, margin: number): number[] {
  if (n <= 1) return [0.5];
  const span = len - 2 * margin;
  const out: number[] = [];
  for (let i = 0; i < n; i++) out.push((margin + i * span / (n - 1)) / len);
  return out;
}
