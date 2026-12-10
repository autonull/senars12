/**
 * RepairLoop premise verification (TODO16 A3) — `verify_premises` passes
 * real kernel terms (never a cast fake) to the inference faculty and
 * succeeds only on real derived conclusions: a seeded derivable
 * conclusion verifies, an underivable one fails, and no premises fails
 * loud instead of pretending.
 */

import { describe, expect, it } from 'vitest';
import { DeterministicClock } from '@senars/kernel/env';
import { RepairLoop } from '@senars/loop/repair/index';
import type { Anomaly, RepairContext } from '@senars/loop/repair/types';
import { termInterner } from '@senars/terms/kernel-terms/intern';

const fact = termInterner.inheritance(termInterner.constant('a'), termInterner.constant('b'));

const verifyPolicy = (params: Record<string, unknown>) => ({
  name: 'test-verify',
  appliesTo: ['divergence'] as const,
  minSeverity: 'low' as const,
  priority: 1,
  generateActions: () => [
    { type: 'verify_premises' as const, description: 'test', params, confidence: 1, cost: 0 },
  ],
});

const context = (): RepairContext =>
  ({
    iteration: 1,
    recentTasks: [],
    beliefs: [],
    goals: [],
    resources: {
      cpu: 0,
      memory: 0,
      tokensUsed: 0,
      tokensRemaining: 0,
      wallTimeMs: 0,
    },
    oracleHealth: [],
    gateStates: [],
    clock: new DeterministicClock(),
  }) as RepairContext;

const anomaly = (ctx: RepairContext): Anomaly =>
  ({
    id: 'test-anomaly',
    type: 'divergence',
    severity: 'high',
    description: 'test divergence',
    detectedAt: 0,
    context: ctx,
    suggestedRepairs: [],
  }) as Anomaly;

const loopWith = (params: Record<string, unknown>) =>
  new RepairLoop({
    detectors: [],
    policies: [verifyPolicy(params)],
    maxAttempts: 3,
    clock: new DeterministicClock(),
  });

describe('RepairLoop verify_premises', () => {
  it('verifies a seeded derivable conclusion with real conclusions', async () => {
    const ctx = context();
    const results = await loopWith({
      premises: [fact],
      conclusion: termInterner.inheritance(termInterner.variable('x'), termInterner.constant('b')),
    }).repair(ctx, [anomaly(ctx)]);
    const verify = results.find((r) => r.action.type === 'verify_premises');
    expect(verify?.success).toBe(true);
    expect(verify?.outcome).toContain('derived');
  });

  it('fails an underivable conclusion', async () => {
    const ctx = context();
    const results = await loopWith({
      premises: [fact],
      conclusion: termInterner.inheritance(termInterner.variable('x'), termInterner.constant('c')),
    }).repair(ctx, [anomaly(ctx)]);
    const verify = results.find((r) => r.action.type === 'verify_premises');
    expect(verify?.success).toBe(false);
    expect(verify?.outcome).toContain('not derivable');
  });

  it('fails loud with no premises to verify', async () => {
    const ctx = context();
    const results = await loopWith({}).repair(ctx, [anomaly(ctx)]);
    const verify = results.find((r) => r.action.type === 'verify_premises');
    expect(verify?.success).toBe(false);
    expect(verify?.outcome).toContain('no premises');
  });
});
