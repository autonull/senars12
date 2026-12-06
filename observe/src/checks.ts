import { getLogger } from './logger.js';
import type { ObserveProgram } from './programs.js';
import type { CheckContext, CheckKind, CheckResult, Finding, FindingKind } from './schema.js';
import { createCheckId } from './schema.js';

export type { CheckResult } from './schema.js';

import { readBundle } from './bundle.js';

const logger = getLogger('ObserveChecks');

const checkKindToFindingKind: Record<CheckKind, FindingKind> = {
  validator: 'unmet-expectation',
  literal: 'wrong-output',
  stall: 'stalled',
  ui: 'broken-ui',
  budget: 'wrong-output',
};

type CheckRunner = (ctx: CheckContext) => { passed: boolean; score: number; details: string };
type ValidatorCheck = (sr: any, value: any) => { passed: boolean; score: number; details: string };

const validatorChecks: Record<string, ValidatorCheck> = {
  no_crash: (sr, _) => ({
    passed: sr?.success ?? false,
    score: sr?.success ? 1 : 0,
    details: sr?.success ? 'No crash' : `Crashed: ${sr?.error ?? 'unknown'}`,
  }),
  contradiction_detected_within: (sr, v) => {
    const passed = (sr?.contradictions_detected ?? 0) > 0 && (sr?.steps_executed ?? 0) <= v;
    return {
      passed,
      score: passed ? 1 : 0.5,
      details: passed
        ? `Contradiction at step ${sr?.steps_executed}`
        : `No contradiction within ${v} steps`,
    };
  },
  response_latency_p95: (sr, v) => {
    const avg = sr?.duration_ms ? sr.duration_ms / (sr.steps_executed || 1) : 0;
    const passed = avg <= v;
    return {
      passed,
      score: passed ? 1 : Math.max(0, 1 - avg / (v * 2)),
      details: `Avg latency ${avg.toFixed(1)}ms (threshold: ${v}ms)`,
    };
  },
  min_derivations: (sr, v) => {
    const count = sr?.derived_beliefs?.length ?? 0;
    const passed = count >= v;
    return { passed, score: passed ? 1 : count / v, details: `${count}/${v} derivations` };
  },
  specific_belief_derived: (sr, v) => {
    const passed = (sr?.derived_beliefs ?? []).some((b: string) => b.includes(v));
    return { passed, score: passed ? 1 : 0, details: passed ? `Derived ${v}` : `Missing ${v}` };
  },
};

function makeCheck(
  kind: CheckKind,
  expectationId: string,
  run: CheckRunner,
  ctx: CheckContext
): CheckResult {
  const { passed, score, details } = run(ctx);
  return {
    checkId: createCheckId(kind, expectationId),
    kind,
    passed,
    score,
    details,
    expectationId,
  };
}

function createFindingFromCheck(check: CheckResult): Finding | null {
  if (check.passed) return null;
  return {
    id: `finding_${Date.now()}`,
    signature: `${checkKindToFindingKind[check.kind]}:${check.checkId}`,
    kind: checkKindToFindingKind[check.kind],
    severity: 'warn',
    claim: check.details,
    evidence: [
      {
        type: 'event',
        id: check.expectationId ?? 'unknown',
        timestamp: Date.now(),
        description: check.details,
      },
    ],
    expectationId: check.expectationId,
  };
}

const literalCheck: CheckRunner = (ctx) => {
  const found = ['NaN', 'undefined', '[object Object]'].filter((l) =>
    ctx.events.some((e: any) => JSON.stringify(e.event).includes(l))
  );
  return {
    passed: found.length === 0,
    score: found.length === 0 ? 1 : 0,
    details: found.length === 0 ? 'No problematic literals found' : `Found: ${found.join(', ')}`,
  };
};

const stallCheck: CheckRunner = (ctx) => {
  const maxGap = Math.max(
    0,
    ...ctx.events.map((e: any, i: number) => (i === 0 ? 0 : e.seq - ctx.events[i - 1].seq))
  );
  const stalled = maxGap > 50;
  return {
    passed: !stalled,
    score: stalled ? 0 : 1,
    details: stalled ? `Event gap of ${maxGap} steps (max: 50)` : `Max event gap: ${maxGap} steps`,
  };
};

const uiCheck: CheckRunner = (ctx) => {
  if (ctx.frameHashes.length < 6)
    return { passed: true, score: 1, details: 'Insufficient frames for frozen UI check' };
  let maxIdentical = 1,
    currentIdentical = 1,
    lastHash = ctx.frameHashes[0]!.hash;
  for (let i = 1; i < ctx.frameHashes.length; i++) {
    const currentHash = ctx.frameHashes[i]!.hash;
    if (currentHash === lastHash) maxIdentical = Math.max(maxIdentical, ++currentIdentical);
    else {
      currentIdentical = 1;
      lastHash = currentHash;
    }
  }
  const frozen = maxIdentical >= 6;
  return {
    passed: !frozen,
    score: frozen ? 0 : 1,
    details: frozen
      ? `${maxIdentical} identical consecutive frames (frozen UI)`
      : `Max identical consecutive frames: ${maxIdentical}`,
  };
};

const budgetCheck: CheckRunner = (ctx) => {
  const count = ctx.events.filter((e: any) => e.event?.type === 'BudgetExhaustedEvent').length;
  const storm = count > 3;
  return {
    passed: !storm,
    score: storm ? 0 : 1,
    details: storm
      ? `${count} BudgetExhaustedEvents (storm threshold: 3)`
      : `${count} BudgetExhaustedEvents`,
  };
};

function getValidatorDefinitions(program: ObserveProgram): CheckRunner[] {
  return Object.entries(program.success_criteria)
    .filter(([, v]) => v != null)
    .map(([key, value]) => {
      const check =
        validatorChecks[key] ??
        (() => ({ passed: true, score: 1, details: `Unknown criterion: ${key}` }));
      return (ctx: CheckContext) => check(ctx.scenarioResult, value);
    });
}

const staticChecks: Array<{ kind: CheckKind; expectationId: string; run: CheckRunner }> = [
  { kind: 'literal', expectationId: 'problematic_literals', run: literalCheck },
  { kind: 'stall', expectationId: 'event_gap', run: stallCheck },
  { kind: 'ui', expectationId: 'frozen_frames', run: uiCheck },
  { kind: 'budget', expectationId: 'budget_storm', run: budgetCheck },
];

function getAllCheckDefinitions(
  program: ObserveProgram
): Array<{ kind: CheckKind; expectationId: string; run: CheckRunner }> {
  const criteriaKeys = Object.keys(program.success_criteria).filter(
    (k) => program.success_criteria[k as keyof typeof program.success_criteria] != null
  );
  return [
    ...getValidatorDefinitions(program).map((run, i) => ({
      kind: 'validator' as CheckKind,
      expectationId: criteriaKeys[i]!,
      run,
    })),
    ...staticChecks,
  ];
}

export async function runChecks(
  bundleDir: string,
  program: ObserveProgram
): Promise<CheckResult[]> {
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
  const results = definitions.map((def) =>
    makeCheck(def.kind, def.expectationId, def.run, context)
  );

  logger.info('Checks completed', {
    bundleDir,
    passed: results.filter((r) => r.passed).length,
    total: results.length,
  });
  return results;
}

export function findingFromCheckFailure(check: CheckResult, _ctx: CheckContext): Finding | null {
  return createFindingFromCheck(check);
}
