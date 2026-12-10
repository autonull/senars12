/**
 * Scenario types + the one validator registry (TODO17 §1.1) — split from
 * scenario-execute.ts (monolith rule, Bench 62). In-process and spawned
 * executors both judge through `evaluateScenario` here.
 */
import { formatDuration } from '@senars/util/format';
import { flooredRatio } from '@senars/util/numeric';
import type { TermTruth } from '@senars/terms/truth';
import type { ScenarioProfile } from './scenario-profiles';

export interface ScenarioInjectEvent {
  type: 'belief_stream' | 'question' | 'resource_pressure' | 'goal';
  pattern?: string;
  interval?: number;
  maxDerivationsPerStep?: number;
  narsese?: string;
  truth?: TermTruth;
  priority?: number;
}

export interface ScenarioSuccessCriteria {
  no_crash?: boolean;
  contradiction_detected_within?: number;
  response_latency_p95?: number;
  min_derivations?: number;
  specific_belief_derived?: string;
  /** Spawned-surface criteria (TODO17 §1.1): judged over captured output. */
  clean_exit?: boolean;
  output_contains?: string[];
  output_not_contains?: string[];
  response_answers?: string[];
  http_status?: number;
  /** Spawned-surface wall budget (TODO17 §1.7/P6): total duration_ms ceiling, set from measurements. */
  duration_ms_max?: number;
}

/** Surface a scenario drives; in-process is the original NAR runner. */
export type ScenarioSurface = 'in-process' | 'bot-repl' | 'serve-http' | 'cli-oneshot' | 'library-snippet';

export interface ScenarioSpec {
  name: string;
  description: string;
  duration_steps: number;
  inject: ScenarioInjectEvent[];
  success_criteria: ScenarioSuccessCriteria;
  metadata: {
    seed: string;
    generated_at: string;
    profile: ScenarioProfile;
  };
  /** TODO17 §1.1: spawned surfaces declare argv/stdin/http instead of inject. */
  surface?: ScenarioSurface;
  command?: string[];
  stdin?: string[];
  httpPath?: string;
  env?: Record<string, string>;
}

export interface ScenarioResult {
  success: boolean;
  scenario_name: string;
  steps_executed: number;
  duration_ms: number;
  criteria_results: Record<string, boolean | number>;
  cognitive_events: number;
  contradictions_detected: number;
  derived_beliefs: string[];
  error?: string;
  /** Spawned-surface evidence (TODO17 §1.1): captured output/exit/status. */
  output?: string;
  exitCode?: number;
  httpStatus?: number;
  /** Step at which the first contradiction was detected, when tracked. */
  firstContradictionStep?: number;
}

export interface ScenarioValidator {
  name: string;
  /** Key in `success_criteria` that activates this validator (may differ from name). */
  criteriaKey: keyof ScenarioSuccessCriteria;

  validate(
    result: ScenarioResult,
    spec: ScenarioSpec
  ): { passed: boolean; score: number; details: string };
}

export const validators: ScenarioValidator[] = [
  {
    name: 'no_crash',
    criteriaKey: 'no_crash',
    validate(result: ScenarioResult, _spec: ScenarioSpec) {
      return {
        passed: result.success,
        score: result.success ? 1.0 : 0.0,
        details: result.success ? 'No crash' : `Crashed: ${result.error}`,
      };
    },
  },
  {
    name: 'contradiction_detected',
    criteriaKey: 'contradiction_detected_within',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      const threshold = spec.success_criteria.contradiction_detected_within ?? 10;
      // Judge the step the contradiction occurred at, not the total run
      // length — a 500-step program could never pass the old comparison.
      const atStep = result.firstContradictionStep ?? result.steps_executed;
      const passed = result.contradictions_detected > 0 && atStep <= threshold;
      return {
        passed,
        score: passed ? 1.0 : 0.5,
        details: passed
          ? `Contradiction detected at step ${atStep}`
          : `No contradiction within ${threshold} steps`,
      };
    },
  },
  {
    name: 'latency_p95',
    criteriaKey: 'response_latency_p95',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      const threshold = spec.success_criteria.response_latency_p95 ?? 100;
      const avgLatency = flooredRatio(result.duration_ms, result.steps_executed);
      const passed = avgLatency <= threshold;
      return {
        passed,
        score: passed ? 1.0 : Math.max(0, 1 - avgLatency / (threshold * 2)),
        details: `Avg latency ${formatDuration(avgLatency)} (threshold: ${threshold}ms)`,
      };
    },
  },
  {
    name: 'min_derivations',
    criteriaKey: 'min_derivations',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      const threshold = spec.success_criteria.min_derivations ?? 1;
      const passed = result.derived_beliefs.length >= threshold;
      return {
        passed,
        score: passed ? 1.0 : result.derived_beliefs.length / threshold,
        details: `${result.derived_beliefs.length}/${threshold} derivations`,
      };
    },
  },
  {
    name: 'specific_belief',
    criteriaKey: 'specific_belief_derived',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      const target = spec.success_criteria.specific_belief_derived;
      if (!target) return { passed: true, score: 1.0, details: 'No specific belief required' };
      const passed = result.derived_beliefs.some((b) => b.includes(target));
      return {
        passed,
        score: passed ? 1.0 : 0.0,
        details: passed ? `Derived ${target}` : `Missing ${target}`,
      };
    },
  },
  {
    name: 'clean_exit',
    criteriaKey: 'clean_exit',
    validate(result: ScenarioResult, _spec: ScenarioSpec) {
      const code = result.exitCode ?? (result.success ? 0 : 1);
      const passed = code === 0;
      return { passed, score: passed ? 1.0 : 0.0, details: `exit code ${code}` };
    },
  },
  {
    name: 'output_contains',
    criteriaKey: 'output_contains',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      const needles = spec.success_criteria.output_contains ?? [];
      const output = result.output ?? '';
      const missing = needles.filter((n) => !output.includes(n));
      const passed = missing.length === 0;
      return {
        passed,
        score: needles.length === 0 ? 1.0 : (needles.length - missing.length) / needles.length,
        details: passed ? `output contains ${needles.length} needle(s)` : `missing: ${missing.join(', ')}`,
      };
    },
  },
  {
    name: 'output_not_contains',
    criteriaKey: 'output_not_contains',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      const needles = spec.success_criteria.output_not_contains ?? [];
      const output = result.output ?? '';
      const found = needles.filter((n) => output.includes(n));
      const passed = found.length === 0;
      return {
        passed,
        score: needles.length === 0 ? 1.0 : (needles.length - found.length) / needles.length,
        details: passed ? 'output free of forbidden strings' : `forbidden present: ${found.join(', ')}`,
      };
    },
  },
  {
    name: 'response_answers',
    criteriaKey: 'response_answers',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      // ANY-of grounded keywords: accepted answer phrasings differ by model
      // ("2 + 2 = 4" vs "two plus two equals four"); a needle must be
      // distinctive enough not to match log noise (a bare "4" matches
      // timestamps — TODO17 P3 finding, criteria now carry phrasings).
      const keywords = spec.success_criteria.response_answers ?? [];
      const output = (result.output ?? '').toLowerCase();
      const passed = keywords.length === 0 || keywords.some((k) => output.includes(k.toLowerCase()));
      return {
        passed,
        score: passed ? 1.0 : 0.0,
        details: passed
          ? `answer contains a grounded phrasing (${keywords.length} accepted)`
          : `no grounded phrasing present (accepted: ${keywords.join(' | ')})`,
      };
    },
  },
  {
    name: 'http_status',
    criteriaKey: 'http_status',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      const expected = spec.success_criteria.http_status;
      const passed = result.httpStatus === expected;
      return {
        passed,
        score: passed ? 1.0 : 0.0,
        details: `http status ${result.httpStatus} (expected ${expected})`,
      };
    },
  },
  {
    name: 'duration_ms_max',
    criteriaKey: 'duration_ms_max',
    validate(result: ScenarioResult, spec: ScenarioSpec) {
      const budget = spec.success_criteria.duration_ms_max ?? Number.POSITIVE_INFINITY;
      const passed = result.duration_ms <= budget;
      return {
        passed,
        score: passed ? 1.0 : Math.max(0, flooredRatio(budget, result.duration_ms)),
        details: `duration ${result.duration_ms}ms (budget: ${budget}ms)`,
      };
    },
  },
];

/**
 * Run every validator whose criterion is declared in the spec — the one
 * dispatch for in-process, spawned, and journey executors (TODO17 §1.1).
 * Keyed by criteriaKey so a name/key divergence cannot silently skip.
 */
export function evaluateScenario(
  result: ScenarioResult,
  spec: ScenarioSpec
): Record<string, boolean | number> {
  const criteriaResults: Record<string, boolean | number> = {};
  for (const validator of validators) {
    if (spec.success_criteria[validator.criteriaKey] === undefined) continue;
    criteriaResults[validator.criteriaKey] = validator.validate(result, spec).passed;
  }
  return criteriaResults;
}

export const scenarioPassed = (criteriaResults: Record<string, boolean | number>): boolean =>
  Object.values(criteriaResults).every((v) => v === true);

