import type { CeilingReputation, SourceQuality } from '@senars/schemas';
import { SOURCE_QUALITY_CONFIDENCE } from '@senars/schemas/truth';
import { computeTrustProfile } from '@senars/kernel/trust';
import { Truth } from '@senars/terms/impls/Truth';
import type { Desire } from './desire';
import type { JudgmentProposition } from './types';

/** Rolling-ECE → calibration authority. Better calibration ⇒ more authority, never above ceiling. */
export function calibrateAuthority(rollingEce: number): number {
  if (rollingEce < 0.05) return 0.6;
  if (rollingEce < 0.1) return 0.55;
  return 0.5;
}

/** Epistemic: seeds belief-side Truth. Ceiling = kernel source-quality table, optionally
 *  lowered by the source's reputation track record (Phase E — trust-not-truth, C2). */
export function seedTruth(
  p: JudgmentProposition,
  sourceQuality: SourceQuality = 'LLM_PRIOR',
  reputation?: CeilingReputation,
  sourceKey?: string
): Truth {
  const base = computeTrustProfile(
    [{ kind: sourceQuality, originId: sourceKey ?? sourceQuality }],
    SOURCE_QUALITY_CONFIDENCE
  ).ceiling;
  const rated = reputation && sourceKey ? reputation.effectiveCeiling(base, sourceKey) : base;
  const ceiling = Math.min(1, Math.max(0, Math.min(calibrateAuthority(p.calibration.ece), rated)));
  const f = p.kind === 'evaluate' ? p.score : p.top.p;
  return Truth.normalize(f, ceiling);
}

/** Teleological: identical math, goal-side storage target. Callers MUST inject as type 'goal'. */
export function seedDesire(
  p: JudgmentProposition,
  sourceQuality: SourceQuality = 'LLM_PRIOR'
): Desire {
  return seedTruth(p, sourceQuality);
}
