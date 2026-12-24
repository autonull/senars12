import { ADMISSION_ORDER_CALL_SITE, EGRESS_VETO_CALL_SITE } from '@senars/decision/call-sites';
import type { EventBus as NarEventBus } from '@senars/events';
import type { GateRegistry } from '@senars/governance/gates/GateRegistry';
import { DECISION_DERIVATIONS_SCOPE } from '@senars/kernel/budget-scopes';
import type { MemoryPorts } from '@senars/memory/ports';
import { askSafely, type DecisionPort } from '@senars/ports/index';
import {
  type RankableDerivation,
  type RankingOptions,
  rankDerivations,
} from '@senars/rules/impls/ranking';
import { classifyTask } from '@senars/task';
import type { Task } from '@senars/types';
import { indexBy, rankBy } from '@senars/util/collections';
import type { NARConfig } from './config';
import { logger } from './nar-execution-logger';

export interface CycleSignals {
  testPassed: boolean;
  testFailed: boolean;
  contradictionDetected: boolean;
}

/** The one path from a cycle's work into memory, and it goes through the gate. */
export function admitDerivedTask(params: {
  task: Task;
  gates: GateRegistry;
  memory: MemoryPorts;
  systemEventBus?: NarEventBus;
  cycleSignals: CycleSignals;
  now: () => number;
}): void {
  const { task, gates, memory, systemEventBus, cycleSignals, now } = params;
  const result = gates
    .getPerceptionGate()
    .admitTask(task.term, task.type, task.truth, 'derivation', task.stamp.id);

  // Unreachable while `decideAdmission` always admits: the gate is an ingress
  // filter, and on the tick's write path it is an event emitter with source
  // calibration. Kept because a future refusal policy (TODO33 P3.9) has exactly
  // one place to land — and a branch that is never taken must say why.
  if (!result.admitted) {
    logger.warn('Perception gate rejected derived task', {
      reason: result.rejectionReason,
      term: task.term.toString(),
    });
    return;
  }

  memory.addTask(task.term, task.type, task.truth, task.budget, task.stamp);
  if (task.type !== 'belief' || !systemEventBus) return;

  systemEventBus.emit('nar:derivation', {
    term: task.term.toString(),
    confidence: task.truth?.c ?? 0,
    timestamp: now(),
  });
  for (const signal of classifyTask(task.term)) {
    switch (signal) {
      case 'test-passed':
        cycleSignals.testPassed = true;
        break;
      case 'test-failed':
        cycleSignals.testFailed = true;
        break;
      case 'contradiction':
        cycleSignals.contradictionDetected = true;
        // Phase C (REFACTOR.todo3 §10a M5): typed event alongside the drive
        // stimulation — SelfMetaGame subscribes for resolution intake.
        systemEventBus.emit('contradiction', {
          source: 'nal',
          term: task.term,
          mettaVote: false,
          nalVote: true,
          at: now(),
        });
        break;
      // Other signals (schema-promoted, capability-added, goal-achieved, goal-failed)
      // are classified but not yet acted upon; they can drive future homeostatic responses.
    }
  }
}

/**
 * The one stage that may consult a decision, and it is consulted for **order,
 * not for admission**. `rankDerivations` truncates to `ranking.maxAdmissions`,
 * so a decision that reorders the candidates changes which of them fit through
 * a truncation the configuration already declared — it does not create an
 * admission the symbolic ranking would have refused.
 *
 * Everything §5.11 requires of a bound port, in the order the code does it:
 * absence, refusal, timeout, breaker-open and out-of-domain all arrive as *no
 * decision* and fall through to the symbolic order, and every task either way
 * still goes through admission — the same gate — so the port cannot bypass
 * admission. It is `epistemic`, so a `Truth` conclusion stays confined to
 * `Truth` through that gate rather than being written here.
 *
 * `SynthesisQuery` is not reachable from here: `position: 'cycle'` is excluded
 * for it in `CycleDecisionRequest`, so `P` cannot be asked from a cycle stage at
 * all. The exclusion is in the type, not in a comment.
 */
export async function rankForAdmission<T extends RankableDerivation>(
  decision: DecisionPort | undefined,
  results: T[],
  ranking: RankingOptions | undefined
): Promise<T[]> {
  const ranked = rankDerivations(results, ranking);
  if (!decision || ranked.length === 0) return ranked;

  const answer = await askSafely(
    decision,
    {
      kind: 'classify',
      instruction: 'Which of these conclusions should be admitted first?',
      space: ranked.map((task) => task.term.toString()),
      axis: 'epistemic',
      budget: DECISION_DERIVATIONS_SCOPE,
      position: 'cycle',
    },
    ADMISSION_ORDER_CALL_SITE.timeoutMs
  );
  if (answer?.kind !== 'classify' || answer.abstained) return ranked;

  // Restricted to the terms the decision was shown and the symbolic ranking
  // already admitted, so an invented option cannot widen the set — only the
  // order of the set that was on offer.
  const weight = indexBy(
    answer.distribution,
    ({ option }) => option,
    ({ p }) => p
  );
  return rankBy(ranked, (task) => weight.get(task.term.toString()) ?? 0);
}

/**
 * TODO32 M2: egress judging — opt-in, bounded, and a **veto**, not an order.
 *
 * Three properties, and each is load-bearing:
 *
 * - **It only ever removes.** The candidates are the same ones
 *   `rankDerivations` is about to select, so a veto can shrink what is
 *   committed and never widen it. TODO30 §7's invariant — optimization may
 *   never change *what counts as* committed state — holds by construction
 *   rather than by review. It runs *before* ranking so that a vetoed
 *   candidate never consumes an admission slot it would not have taken.
 * - **It is not a second admission path.** Survivors go through admission,
 *   the same gate, the same event. There is no other route into memory.
 * - **Absence means no veto, and is recorded.** This is deliberately the
 *   opposite of ingress, which fails *closed*. The baselines differ: ingress
 *   would otherwise let an injection through unjudged, whereas here the
 *   baseline is the symbolic ranking that already ran, so a dead judge costs
 *   the extra safety net and nothing else. Failing closed would halt cognition
 *   on a provider fault — the one thing a bounded runtime may not do — so a
 *   fault, an abstention and a timeout all return the candidate unchanged and
 *   log, because a silently dropped veto is the failure mode worth avoiding.
 */
export async function vetoAtEgress<T extends RankableDerivation>(
  decision: DecisionPort | undefined,
  systemOne: NARConfig['systemOne'],
  candidates: T[]
): Promise<T[]> {
  const egress = systemOne?.egressJudging;
  if (!egress?.enabled || !decision || candidates.length === 0) return candidates;

  // Bounded on purpose: an evaluate head judges one embedding, so this is one
  // embedding per candidate. Unbounded, cognition's cost would track
  // `ranking.maxAdmissions` instead of the configuration that declared it.
  const judged = candidates.slice(0, egress.maxCandidates);
  const scores = await Promise.all(
    judged.map((task) =>
      askSafely(
        decision,
        {
          kind: 'evaluate',
          instruction:
            'Does this conclusion contradict what is already committed? Score 0 for support, 1 for strong conflict.',
          rubric: egress.rubric,
          axis: 'epistemic',
          target: task.term.toString(),
          budget: EGRESS_VETO_CALL_SITE.budget,
          position: EGRESS_VETO_CALL_SITE.position,
        },
        EGRESS_VETO_CALL_SITE.timeoutMs
      )
    )
  );

  const vetoed = new Set<T>();
  for (const [index, task] of judged.entries()) {
    const verdict = scores[index];
    // null, abstained, or a different query kind all read the same way: the
    // judgment did not arrive, so this candidate is not vetoed.
    if (verdict?.kind !== 'evaluate' || verdict.abstained) continue;
    if (verdict.score < egress.vetoThreshold) continue;
    vetoed.add(task);
    logger.warn('Egress judging vetoed a derived conclusion', {
      term: task.term.toString(),
      score: verdict.score,
      threshold: egress.vetoThreshold,
    });
  }

  return vetoed.size === 0 ? candidates : candidates.filter((task) => !vetoed.has(task));
}
