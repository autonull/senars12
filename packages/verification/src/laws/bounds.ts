/** Shared truth-bound checks for derivation law verification. */

import type { DerivationRecord } from '../record';

export interface BoundsCheck {
  holds: boolean;
  counterexample?: unknown;
}

/** Check confidence and frequency bounds for steps of the given rules. */
export function checkTruthBounds(
  records: DerivationRecord[],
  ruleIds: readonly string[]
): BoundsCheck {
  for (const record of records) {
    for (const step of record.steps) {
      if (!ruleIds.includes(step.ruleId)) continue;

      const premiseConfidences = step.premises.map((p) => p.truth.c);
      if (step.truth.c > Math.min(...premiseConfidences) + 1e-10) {
        return {
          holds: false,
          counterexample: {
            step: step.id,
            rule: step.ruleId,
            premiseConfidences,
            conclusionConfidence: step.truth.c,
          },
        };
      }

      const premiseFrequencies = step.premises.map((p) => p.truth.f);
      if (
        step.truth.f < Math.min(...premiseFrequencies) - 1e-10 ||
        step.truth.f > Math.max(...premiseFrequencies) + 1e-10
      ) {
        return {
          holds: false,
          counterexample: {
            step: step.id,
            rule: step.ruleId,
            premiseFrequencies,
            conclusionFrequency: step.truth.f,
          },
        };
      }
    }
  }
  return { holds: true };
}
