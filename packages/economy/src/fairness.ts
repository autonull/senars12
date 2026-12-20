/** Fairness checks over scheduler candidate windows. */
import type { EconomyState, EconomyTask, EconomyTaskBagKind as TaskBagKind } from './types';

/** Fairness check result. */
export interface FairnessCheck {
  /** Passed. */
  passed: boolean;
  /** Violations. */
  violations: FairnessViolation[];
  /** Window stats. */
  windowStats: Map<string, number>;
}

/** Fairness violation. */
export interface FairnessViolation {
  /** Task kind that was starved. */
  kind: TaskBagKind;
  /** Expected minimum picks. */
  expected: number;
  /** Actual picks. */
  actual: number;
  /** Window size. */
  window: number;
}

/** Create initial economy state. */

/** Check fairness across task kinds. */
export function checkFairness(state: EconomyState, candidates: EconomyTask[]): FairnessCheck {
  const violations: FairnessViolation[] = [];
  const windowStats = new Map<string, number>();

  // Count picks per kind in window
  const kindPicks = new Map<TaskBagKind, number>();
  for (const pick of state.pickHistory) {
    kindPicks.set(pick.kind, (kindPicks.get(pick.kind) ?? 0) + 1);
  }

  // Expected picks per kind (proportional to candidate count)
  const kindCounts = new Map<TaskBagKind, number>();
  for (const task of candidates) {
    kindCounts.set(task.kind, (kindCounts.get(task.kind) ?? 0) + 1);
  }

  const totalPicks = state.pickHistory.length;
  const totalCandidates = candidates.length;

  for (const [kind, count] of kindCounts) {
    const expected = totalCandidates > 0 ? (count / totalCandidates) * totalPicks : 0;
    const actual = kindPicks.get(kind) ?? 0;
    windowStats.set(kind, actual);

    // Violation if significantly underrepresented (less than 50% of expected)
    if (expected > 2 && actual < expected * 0.5) {
      violations.push({
        kind,
        expected: Math.round(expected),
        actual,
        window: state.config.fairnessWindow,
      });
    }
  }

  return { passed: violations.length === 0, violations, windowStats };
}
