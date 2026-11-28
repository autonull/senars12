import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';
import type { ObserveProgram } from './programs.js';
import type { CheckResult, Finding, EvidenceRef, Mark } from './schema.js';
export type { CheckResult } from './schema.js';
import { createCheckId, FindingKind, FindingSeverity } from './schema.js';
import { readBundle } from './bundle.js';

const logger = getLogger('ObserveChecks');

export interface CheckContext {
  bundleDir: string;
  program: ObserveProgram;
  events: any[];
  marks: Mark[];
  frameHashes: any[];
  scenarioResult: any;
}

function makeCheck(kind: CheckResult['kind'], expectationId: string, passed: boolean, score: number, details: string): CheckResult {
  return { checkId: createCheckId(kind, expectationId), kind, passed, score, details, expectationId };
}

export async function runChecks(bundleDir: string, program: ObserveProgram): Promise<CheckResult[]> {
  const data = await readBundle(bundleDir);
  const context: CheckContext = {
    bundleDir,
    program,
    events: data.events,
    marks: data.marks,
    frameHashes: data.frames,
    scenarioResult: data.manifest?.scenarioResult,
  };

  const results: CheckResult[] = [
    ...runValidatorChecks(context),
    ...runLiteralChecks(context),
    ...runStallChecks(context),
    ...runUIChecks(context),
    ...runBudgetChecks(context),
  ];

  logger.info('Checks completed', { bundleDir, passed: results.filter((r) => r.passed).length, total: results.length });
  return results;
}

const validatorChecks: Record<string, (sr: any, value: any) => { passed: boolean; score: number; details: string }> = {
  no_crash: (sr, _) => ({
    passed: sr?.success ?? false,
    score: sr?.success ? 1 : 0,
    details: sr?.success ? 'No crash' : `Crashed: ${sr?.error ?? 'unknown'}`,
  }),
  contradiction_detected_within: (sr, value) => {
    const passed = (sr?.contradictions_detected ?? 0) > 0 && (sr?.steps_executed ?? 0) <= value;
    return {
      passed,
      score: passed ? 1 : 0.5,
      details: passed ? `Contradiction detected at step ${sr?.steps_executed}` : `No contradiction within ${value} steps`,
    };
  },
  response_latency_p95: (sr, value) => {
    const avgLatency = sr?.duration_ms ? sr.duration_ms / (sr.steps_executed || 1) : 0;
    const passed = avgLatency <= value;
    return {
      passed,
      score: passed ? 1 : Math.max(0, 1 - avgLatency / (value * 2)),
      details: `Avg latency ${avgLatency.toFixed(1)}ms (threshold: ${value}ms)`,
    };
  },
  min_derivations: (sr, value) => {
    const count = sr?.derived_beliefs?.length ?? 0;
    const passed = count >= value;
    return { passed, score: passed ? 1 : count / value, details: `${count}/${value} derivations` };
  },
  specific_belief_derived: (sr, value) => {
    const passed = (sr?.derived_beliefs ?? []).some((b: string) => b.includes(value));
    return { passed, score: passed ? 1 : 0, details: passed ? `Derived ${value}` : `Missing ${value}` };
  },
};

function runValidatorChecks(context: CheckContext): CheckResult[] {
  const { program, scenarioResult } = context;
  return Object.entries(program.success_criteria)
    .filter(([, value]) => value != null)
    .map(([key, value]) => {
      const check = validatorChecks[key] ?? (() => ({ passed: true, score: 1, details: `Unknown criterion: ${key}` }));
      const { passed, score, details } = check(scenarioResult, value);
      return makeCheck('validator', key, passed, score, details);
    });
}

function runLiteralChecks(context: CheckContext): CheckResult[] {
  const problematicLiterals = ['NaN', 'undefined', '[object Object]'] as const;
  const found = problematicLiterals.some((l) => context.events.some((e) => JSON.stringify(e.event).includes(l)));
  const details = found
    ? problematicLiterals.filter((l) => context.events.some((e) => JSON.stringify(e.event).includes(l))).join(', ')
    : 'No problematic literals found';
  return [makeCheck('literal', 'problematic_literals', !found, found ? 0 : 1, details)];
}

function runStallChecks(context: CheckContext): CheckResult[] {
  const { events } = context;
  const maxGap = Math.max(0, ...events.map((e, i) => i === 0 ? 0 : e.seq - events[i - 1].seq));
  const stalled = maxGap > 50;
  return [makeCheck('stall', 'event_gap', !stalled, stalled ? 0 : 1,
    stalled ? `Event gap of ${maxGap} steps (max allowed: 50)` : `Max event gap: ${maxGap} steps`)];
}

function runUIChecks(context: CheckContext): CheckResult[] {
  const { frameHashes } = context;
  if (frameHashes.length < 6) return [makeCheck('ui', 'frozen_frames', true, 1, 'Insufficient frames for frozen UI check')];

  let maxIdentical = 1, currentIdentical = 1, lastHash = frameHashes[0]?.hash;
  for (let i = 1; i < frameHashes.length; i++) {
    if (frameHashes[i].hash === lastHash) maxIdentical = Math.max(maxIdentical, ++currentIdentical);
    else { currentIdentical = 1; lastHash = frameHashes[i].hash; }
  }
  const frozen = maxIdentical >= 6;
  return [makeCheck('ui', 'frozen_frames', !frozen, frozen ? 0 : 1,
    frozen ? `${maxIdentical} identical consecutive frames (frozen UI)` : `Max identical consecutive frames: ${maxIdentical}`)];
}

function runBudgetChecks(context: CheckContext): CheckResult[] {
  const budgetExhaustedCount = context.events.filter((e) => e.event?.type === 'BudgetExhaustedEvent').length;
  const storm = budgetExhaustedCount > 3;
  return [makeCheck('budget', 'budget_storm', !storm, storm ? 0 : 1,
    storm ? `${budgetExhaustedCount} BudgetExhaustedEvents (storm threshold: 3)` : `${budgetExhaustedCount} BudgetExhaustedEvents`)];
}

export function findingFromCheckFailure(check: CheckResult, _context: CheckContext): Finding | null {
  if (check.passed) return null;

  const kindMap: Record<CheckResult['kind'], FindingKind> = {
    validator: 'unmet-expectation', literal: 'wrong-output', stall: 'stalled', ui: 'broken-ui', budget: 'wrong-output',
  };

  return {
    id: `finding_${Date.now()}`,
    signature: `${kindMap[check.kind]}:${check.checkId}`,
    kind: kindMap[check.kind],
    severity: 'warn',
    claim: check.details,
    evidence: [{ type: 'event', id: check.expectationId ?? 'unknown', timestamp: Date.now(), description: check.details }],
    expectationId: check.expectationId,
  };
}