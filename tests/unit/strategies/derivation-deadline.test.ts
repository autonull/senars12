import type { RuleEngine } from '@senars/rules/types';
import { DefaultDerivation, type DerivationContext } from '@senars/strategies';
import { atom, Truth } from '@senars/terms';
import { createBeliefTask } from '@senars/types';
import { afterEach, describe, expect, it, vi } from 'vitest';

const task = (name: string) => createBeliefTask(atom(name), Truth.create(0.9, 0.9), 0.9);
const secondaries = () => ['b', 'c', 'd', 'e', 'f', 'g'].map(task);
const CTX: DerivationContext = {
  maxDerivations: 100,
  maxDepth: 5,
  cpuThrottleMs: 0,
  singlePremiseEnabled: true,
};

/** A processor whose every pair costs `costMs` of clock (deterministic, no sleeping). */
const costingProcessor = (costMs: number, now: () => number) => {
  let calls = 0;
  const processor: RuleEngine = {
    processSync: () => {
      calls++;
      vi.spyOn(Date, 'now').mockImplementation(() => now() + calls * costMs);
      return [];
    },
    stageModelRuleWork: () => false,
  };
  return { processor, calls: () => calls };
};

describe('DefaultDerivation cycle deadline (TODO17 S4)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('stops mid-sweep once the deadline passes, instead of after all pairs', async () => {
    const start = 1000;
    vi.spyOn(Date, 'now').mockImplementation(() => start);
    const { processor, calls } = costingProcessor(100, () => start);
    const derive = new DefaultDerivation();

    for await (const _ of derive.derive(task('a'), secondaries(), processor, {
      ...CTX,
      deadlineMs: start + 250,
    })) {
      void _;
    }

    // Pairs at t=1100, 1200, 1300: the third crosses the deadline, so the
    // sweep stops before the fourth pair — 3 of 6 pairs processed.
    expect(calls()).toBe(3);
  });

  it('processes no pair when the deadline has already passed', async () => {
    vi.spyOn(Date, 'now').mockImplementation(() => 5000);
    const { processor, calls } = costingProcessor(100, () => 5000);

    for await (const _ of new DefaultDerivation().derive(task('a'), secondaries(), processor, {
      ...CTX,
      deadlineMs: 4000,
    })) {
      void _;
    }

    expect(calls()).toBe(0);
  });

  it('is unbounded when no deadline is set (streaming run)', async () => {
    const { processor, calls } = costingProcessor(100, () => 1000);

    for await (const _ of new DefaultDerivation().derive(
      task('a'),
      secondaries(),
      processor,
      CTX
    )) {
      void _;
    }

    expect(calls()).toBe(6);
  });
});
