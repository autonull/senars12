/**
 * Model Rule Application — the LM-backed rule sweep for the RuleProcessor.
 */

import { formatNarseseTruth } from '@senars/terms/truth';
import { stopwatch } from '@senars/util/async';
import { takeFirst } from '@senars/util/collections';
import { toError } from '@senars/util/error';
import { Truth } from '@senars/kernel/truth';
import type { MemoryReader } from '@senars/memory/ports';
import type { ModelRuleSelector } from '@senars/strategies/types';
import type { Term } from '@senars/terms';
import type { DerivationStep } from '@senars/schemas';
import type { ModelRule } from '../types';
import type { RuleInput, RulePromptContext, RuleResult } from '../types';
import { deriveStamp } from './rule-utils';
import type { DerivationRecorder } from './recorder';

/** The processor-owned state the model-rule sweep reads and mutates. */
export interface ModelRuleApplyState {
  readonly modelRules: ModelRule[];
  modelRuleSelector: ModelRuleSelector | null;
  maxModelRulesPerStep: number;
  get rotationIndex(): number;
  set rotationIndex(value: number);
  readonly memory?: MemoryReader;
  readonly recorder: DerivationRecorder;
  rulePromptContext(): RulePromptContext;
  constitutionRefused(term: Term): boolean;
  recordExecution(
    rule: { id: string },
    status: 'fired' | 'skipped' | 'timeout' | 'aborted',
    durationMs: number,
    tasksProduced: number
  ): void;
  emitDerivationAccepted(step: DerivationStep): void;
  handleError(error: unknown, ruleId: string): void;
}

export interface ApplyModelRulesOptions {
  signal?: AbortSignal;
  singlePremise?: boolean;
  context?: RulePromptContext;
}

/** Apply selected model rules over one premise pair. */
export async function* applyModelRules(
  state: ModelRuleApplyState,
  p1: RuleInput,
  p2?: RuleInput,
  opts?: ApplyModelRulesOptions
): AsyncGenerator<RuleResult> {
  const modelRules = state.modelRules;
  if (modelRules.length === 0 || opts?.signal?.aborted) return;

  const isSinglePremise = opts?.singlePremise ?? !p2;
  const effectiveP2 = p2 ?? p1;

  const maxPriority = Math.max(
    state.memory?.getConcept(p1.term)?.priority ?? 0,
    state.memory?.getConcept(effectiveP2.term)?.priority ?? 0
  );

  const selected = state.modelRuleSelector
    ? state.modelRuleSelector.select(modelRules, {
        maxRules: state.maxModelRulesPerStep,
        conceptPriority: maxPriority,
        rotationIndex: state.rotationIndex,
        premiseCount: isSinglePremise ? 1 : 2,
        focusTerm: p1.term,
      })
    : modelRules;

  state.rotationIndex = (state.rotationIndex + 1) % modelRules.length;
  if (selected.length === 0) return;

  const { totalConcepts, memoryPressure, conflictCount, driveState, activeGoals } =
    opts?.context ?? state.rulePromptContext();

  const ruleContext: Record<string, unknown> = {
    priority: maxPriority,
    conceptPriority: maxPriority,
    taskTerm: p1.term.toString(),
    secondaryTerm: effectiveP2.term.toString(),
    totalConcepts,
    memoryPressure,
    driveState,
    conflictCount,
    truth: {
      f: p1.truth?.f ?? 0.5,
      c: p1.truth?.c ?? 0.5,
    },
    secondaryTruth: {
      f: effectiveP2.truth?.f ?? 0.5,
      c: effectiveP2.truth?.c ?? 0.5,
    },
  };

  const relatedConcepts = state.memory?.getRelatedConcepts(p1.term, 5);
  if (relatedConcepts && relatedConcepts.length > 0) {
    ruleContext.relatedBeliefs = relatedConcepts.flatMap((c) =>
      takeFirst(c.getBeliefs(), 2).map((b) => {
        const truth = formatNarseseTruth(b.truth);
        return `${b.term.toString()}${truth}`;
      })
    );
  }

  if (activeGoals.length > 0) ruleContext.activeGoals = activeGoals;

  const results = await Promise.all(
    selected.map(async (modelRule) => {
      if (opts?.signal?.aborted) return [];
      const elapsed = stopwatch();
      try {
        const tasks = isSinglePremise
          ? await modelRule.apply(p1.term, p1.term, ruleContext, opts?.signal)
          : await modelRule.apply(p1.term, effectiveP2.term, ruleContext, opts?.signal);
        const derivedStamp = isSinglePremise ? p1.stamp : deriveStamp(p1, effectiveP2);
        const result = tasks
          .filter((task) => !state.constitutionRefused((task as { term: Term }).term))
          .map((task) => {
            const t = task as { term: Term; truth?: unknown };
            return {
              term: t.term,
              truth: (t.truth ?? Truth.NEUTRAL) as RuleResult['truth'],
              stamp: derivedStamp as RuleResult['stamp'],
              priority: modelRule.priority,
            } as RuleResult;
          });
        // Record model-backed rule derivations
        for (const r of result) {
          const step = state.recorder.record(modelRule.id, p1, effectiveP2, r);
          if (step) state.emitDerivationAccepted(step);
        }
        state.recordExecution(modelRule, result.length > 0 ? 'fired' : 'timeout', elapsed(), result.length);
        return result;
      } catch (error) {
        state.handleError(error, modelRule.id);
        state.recordExecution(modelRule, 'timeout', elapsed(), 0);
        return [];
      }
    })
  );
  yield* results.flat();
}
