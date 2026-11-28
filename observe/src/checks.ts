import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { getLogger } from './logger.js';
import type { ObserveProgram } from './programs.js';
import type { CheckResult, Finding, EvidenceRef, Mark } from './schema.js';
export type { CheckResult } from './schema.js';
import { createCheckId, FindingKind, FindingSeverity } from './schema.js';

export interface CheckContext {
  bundleDir: string;
  program: ObserveProgram;
  events: any[];
  marks: Mark[];
  frameHashes: any[];
  scenarioResult: any;
}

import { readBundle } from './bundle.js';

const logger = getLogger('ObserveChecks');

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

  const results: CheckResult[] = [];
  results.push(...runValidatorChecks(context));
  results.push(...runLiteralChecks(context));
  results.push(...runStallChecks(context));
  results.push(...runUIChecks(context));
  results.push(...runBudgetChecks(context));

  logger.info('Checks completed', { bundleDir, passed: results.filter((r) => r.passed).length, total: results.length });
  return results;
}

function runValidatorChecks(context: CheckContext): CheckResult[] {
  const { program, scenarioResult } = context;
  const results: CheckResult[] = [];

  for (const [key, value] of Object.entries(program.success_criteria)) {
    if (value == null) continue;

    let passed = false;
    let score = 0;
    let details = '';

    switch (key) {
      case 'no_crash': {
        passed = scenarioResult?.success ?? false;
        score = passed ? 1 : 0;
        details = passed ? 'No crash' : `Crashed: ${scenarioResult?.error ?? 'unknown'}`;
        break;
      }
      case 'contradiction_detected_within': {
        passed = (scenarioResult?.contradictions_detected ?? 0) > 0 &&
          (scenarioResult?.steps_executed ?? 0) <= (value as number);
        score = passed ? 1 : 0.5;
        details = passed
          ? `Contradiction detected at step ${scenarioResult?.steps_executed}`
          : `No contradiction within ${value} steps`;
        break;
      }
      case 'response_latency_p95': {
        const avgLatency = scenarioResult?.duration_ms ? scenarioResult.duration_ms / (scenarioResult.steps_executed || 1) : 0;
        passed = avgLatency <= (value as number);
        score = passed ? 1 : Math.max(0, 1 - avgLatency / ((value as number) * 2));
        details = `Avg latency ${avgLatency.toFixed(1)}ms (threshold: ${value}ms)`;
        break;
      }
      case 'min_derivations': {
        passed = (scenarioResult?.derived_beliefs?.length ?? 0) >= (value as number);
        score = passed ? 1 : (scenarioResult?.derived_beliefs?.length ?? 0) / (value as number);
        details = `${scenarioResult?.derived_beliefs?.length ?? 0}/${value} derivations`;
        break;
      }
      case 'specific_belief_derived': {
        const target = value as string;
        passed = (scenarioResult?.derived_beliefs ?? []).some((b: string) => b.includes(target));
        score = passed ? 1 : 0;
        details = passed ? `Derived ${target}` : `Missing ${target}`;
        break;
      }
      default: {
        passed = true;
        score = 1;
        details = `Unknown criterion: ${key}`;
      }
    }

    results.push(makeCheck('validator', key, passed, score, details));
  }

  return results;
}

function runLiteralChecks(context: CheckContext): CheckResult[] {
  const { events } = context;
  const problematicLiterals = ['NaN', 'undefined', '[object Object]'] as const;
  const found = problematicLiterals.some((literal) =>
    events.some((entry) => JSON.stringify(entry.event).includes(literal))
  );
  const details = found
    ? problematicLiterals.filter((l) => events.some((e) => JSON.stringify(e.event).includes(l))).join(', ')
    : 'No problematic literals found';

  return [makeCheck('literal', 'problematic_literals', !found, found ? 0 : 1, details)];
}

function runStallChecks(context: CheckContext): CheckResult[] {
  const { events } = context;
  const maxSilentSteps = 50;
  const maxGap = Math.max(0, ...events.map((e, i) => i === 0 ? 0 : e.seq - events[i - 1].seq));
  const stalled = maxGap > maxSilentSteps;

  return [makeCheck('stall', 'event_gap', !stalled, stalled ? 0 : 1,
    stalled ? `Event gap of ${maxGap} steps (max allowed: ${maxSilentSteps})` : `Max event gap: ${maxGap} steps`)];
}

function runUIChecks(context: CheckContext): CheckResult[] {
  const { frameHashes } = context;

  if (frameHashes.length < 6) {
    return [makeCheck('ui', 'frozen_frames', true, 1, 'Insufficient frames for frozen UI check')];
  }

  let maxIdentical = 1;
  let currentIdentical = 1;
  let lastHash = frameHashes[0]?.hash;

  for (let i = 1; i < frameHashes.length; i++) {
    if (frameHashes[i].hash === lastHash) {
      currentIdentical++;
      maxIdentical = Math.max(maxIdentical, currentIdentical);
    } else {
      currentIdentical = 1;
      lastHash = frameHashes[i].hash;
    }
  }

  const frozen = maxIdentical >= 6;

  return [makeCheck('ui', 'frozen_frames', !frozen, frozen ? 0 : 1,
    frozen ? `${maxIdentical} identical consecutive frames (frozen UI)` : `Max identical consecutive frames: ${maxIdentical}`)];
}

function runBudgetChecks(context: CheckContext): CheckResult[] {
  const { events } = context;
  const budgetExhaustedCount = events.filter((e) => e.event?.type === 'BudgetExhaustedEvent').length;
  const storm = budgetExhaustedCount > 3;

  return [makeCheck('budget', 'budget_storm', !storm, storm ? 0 : 1,
    storm ? `${budgetExhaustedCount} BudgetExhaustedEvents (storm threshold: 3)` : `${budgetExhaustedCount} BudgetExhaustedEvents`)];
}

export function findingFromCheckFailure(check: CheckResult, context: CheckContext): Finding | null {
  if (check.passed) return null;

  const evidence: EvidenceRef[] = [
    { type: 'event', id: check.expectationId ?? 'unknown', timestamp: Date.now(), description: check.details },
  ];

  const kindMap: Record<CheckResult['kind'], FindingKind> = {
    validator: 'unmet-expectation',
    literal: 'wrong-output',
    stall: 'stalled',
    ui: 'broken-ui',
    budget: 'wrong-output',
  };

  return {
    id: `finding_${Date.now()}`,
    signature: `${kindMap[check.kind]}:${check.checkId}`,
    kind: kindMap[check.kind],
    severity: 'warn',
    claim: check.details,
    evidence,
    expectationId: check.expectationId,
  };
}