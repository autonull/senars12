import { promises as fs } from 'node:fs';
import { getLogger } from './logger.js';
import type { ObserveProgram } from './programs.js';
import type { CheckResult, Finding, Mark, CheckContext } from './schema.js';
export type { CheckResult } from './schema.js';
import { createCheckId, FindingKind, CheckKind } from './schema.js';
import { readBundle } from './bundle.js';

const logger = getLogger('ObserveChecks');

interface CheckDefinition {
  kind: CheckKind;
  expectationId: string;
  run: (ctx: CheckContext) => { passed: boolean; score: number; details: string };
}

function makeCheck(def: CheckDefinition, ctx: CheckContext): CheckResult {
  const { passed, score, details } = def.run(ctx);
  return { checkId: createCheckId(def.kind, def.expectationId), kind: def.kind, passed, score, details, expectationId: def.expectationId };
}

const checkKindToFindingKind: Record<CheckKind, FindingKind> = {
  validator: 'unmet-expectation',
  literal: 'wrong-output',
  stall: 'stalled',
  ui: 'broken-ui',
  budget: 'wrong-output',
};

function createFindingFromCheck(check: CheckResult, ctx: CheckContext): Finding | null {
  if (check.passed) return null;
  return {
    id: `finding_${Date.now()}`,
    signature: `${checkKindToFindingKind[check.kind]}:${check.checkId}`,
    kind: checkKindToFindingKind[check.kind],
    severity: 'warn',
    claim: check.details,
    evidence: [{ type: 'event', id: check.expectationId ?? 'unknown', timestamp: Date.now(), description: check.details }],
    expectationId: check.expectationId,
  };
}

const validatorChecks: Record<string, (sr: any, value: any) => { passed: boolean; score: number; details: string }> = {
  no_crash: (sr, _) => ({
    passed: sr?.success ?? false,
    score: sr?.success ? 1 : 0,
    details: sr?.success ? 'No crash' : `Crashed: ${sr?.error ?? 'unknown'}`,
  }),
  contradiction_detected_within: (sr, value) => {
    const passed = (sr?.contradictions_detected ?? 0) > 0 && (sr?.steps_executed ?? 0) <= value;
    return { passed, score: passed ? 1 : 0.5, details: passed ? `Contradiction detected at step ${sr?.steps_executed}` : `No contradiction within ${value} steps` };
  },
  response_latency_p95: (sr, value) => {
    const avgLatency = sr?.duration_ms ? sr.duration_ms / (sr.steps_executed || 1) : 0;
    const passed = avgLatency <= value;
    return { passed, score: passed ? 1 : Math.max(0, 1 - avgLatency / (value * 2)), details: `Avg latency ${avgLatency.toFixed(1)}ms (threshold: ${value}ms)` };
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

function getValidatorDefinitions(program: ObserveProgram): CheckDefinition[] {
  return Object.entries(program.success_criteria)
    .filter(([, value]) => value != null)
    .map(([key, value]) => ({
      kind: 'validator' as CheckKind,
      expectationId: key,
      run: (ctx) => {
        const check = validatorChecks[key] ?? (() => ({ passed: true, score: 1, details: `Unknown criterion: ${key}` }));
        return check(ctx.scenarioResult, value);
      },
    }));
}

function getLiteralDefinitions(): CheckDefinition[] {
  const problematicLiterals = ['NaN', 'undefined', '[object Object]'] as const;
  return [{
    kind: 'literal' as CheckKind,
    expectationId: 'problematic_literals',
    run: (ctx) => {
      const found = problematicLiterals.filter((l) => ctx.events.some((e: any) => JSON.stringify(e.event).includes(l)));
      const passed = found.length === 0;
      return { passed, score: passed ? 1 : 0, details: passed ? 'No problematic literals found' : `Found: ${found.join(', ')}` };
    },
  }];
}

function getStallDefinitions(): CheckDefinition[] {
  return [{
    kind: 'stall' as CheckKind,
    expectationId: 'event_gap',
    run: (ctx) => {
      const maxGap = Math.max(0, ...ctx.events.map((e: any, i: number) => i === 0 ? 0 : e.seq - ctx.events[i - 1].seq));
      const stalled = maxGap > 50;
      return { passed: !stalled, score: stalled ? 0 : 1, details: stalled ? `Event gap of ${maxGap} steps (max allowed: 50)` : `Max event gap: ${maxGap} steps` };
    },
  }];
}

function getUIDefinitions(): CheckDefinition[] {
  return [{
    kind: 'ui' as CheckKind,
    expectationId: 'frozen_frames',
    run: (ctx) => {
      if (ctx.frameHashes.length < 6) return { passed: true, score: 1, details: 'Insufficient frames for frozen UI check' };
      let maxIdentical = 1, currentIdentical = 1;
      let lastHash = ctx.frameHashes[0]!.hash;
      for (let i = 1; i < ctx.frameHashes.length; i++) {
        const currentHash = ctx.frameHashes[i]!.hash;
        if (currentHash === lastHash) maxIdentical = Math.max(maxIdentical, ++currentIdentical);
        else { currentIdentical = 1; lastHash = currentHash; }
      }
      const frozen = maxIdentical >= 6;
      return { passed: !frozen, score: frozen ? 0 : 1, details: frozen ? `${maxIdentical} identical consecutive frames (frozen UI)` : `Max identical consecutive frames: ${maxIdentical}` };
    },
  }];
}

function getBudgetDefinitions(): CheckDefinition[] {
  return [{
    kind: 'budget' as CheckKind,
    expectationId: 'budget_storm',
    run: (ctx) => {
      const budgetExhaustedCount = ctx.events.filter((e: any) => e.event?.type === 'BudgetExhaustedEvent').length;
      const storm = budgetExhaustedCount > 3;
      return { passed: !storm, score: storm ? 0 : 1, details: storm ? `${budgetExhaustedCount} BudgetExhaustedEvents (storm threshold: 3)` : `${budgetExhaustedCount} BudgetExhaustedEvents` };
    },
  }];
}

function getAllCheckDefinitions(program: ObserveProgram): CheckDefinition[] {
  return [
    ...getValidatorDefinitions(program),
    ...getLiteralDefinitions(),
    ...getStallDefinitions(),
    ...getUIDefinitions(),
    ...getBudgetDefinitions(),
  ];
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

  const definitions = getAllCheckDefinitions(program);
  const results = definitions.map((def) => makeCheck(def, context));

  logger.info('Checks completed', { bundleDir, passed: results.filter((r) => r.passed).length, total: results.length });
  return results;
}

export function findingFromCheckFailure(check: CheckResult, ctx: CheckContext): Finding | null {
  return createFindingFromCheck(check, ctx);
}