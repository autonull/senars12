import { createRulePattern, RuleProcessor, type RegisteredRule } from '@senars/rules';
import type { RuleEngine, RuleInput } from '@senars/rules/types';
import { DefaultDerivation, type DerivationContext } from '@senars/strategies';
import { atom, Stamp, TermBuilder } from '@senars/terms';
import { Truth } from '@senars/kernel/truth';
import { createBeliefTask, createTimestamp } from '@senars/types';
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
  const deadlines: (number | undefined)[] = [];
  const processor: RuleEngine = {
    processSync: (_p1, _p2, deadlineMs) => {
      calls++;
      deadlines.push(deadlineMs);
      vi.spyOn(Date, 'now').mockImplementation(() => now() + calls * costMs);
      return [];
    },
    stageModelRuleWork: () => false,
  };
  return { processor, calls: () => calls, deadlines: () => deadlines };
};

describe('DefaultDerivation cycle deadline (TODO17 S4)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('stops mid-sweep once the deadline passes, instead of after all pairs', async () => {
    const start = 1000;
    vi.spyOn(Date, 'now').mockImplementation(() => start);
    const { processor, calls, deadlines } = costingProcessor(100, () => start);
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
    // The cycle deadline is threaded into each pair's rule sweep (S5).
    expect(deadlines()).toEqual([1250, 1250, 1250]);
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

describe('RuleProcessor sweep deadline (TODO17 S5)', () => {
  afterEach(() => vi.restoreAllMocks());

  /** Six rules over one atom/atom cell; each application advances the fake clock 100ms. */
  const setup = () => {
    let fakeNow = 1000;
    let applied = 0;
    vi.spyOn(Date, 'now').mockImplementation(() => fakeNow);
    const rules: RegisteredRule[] = Array.from({ length: 6 }, (_, i) => ({
      id: `deadline-r${i}`,
      priority: 0.1 * (i + 1),
      sync: true,
      pattern: createRulePattern('atom', 'atom'),
      apply: () => {
        applied++;
        fakeNow += 100;
        return TermBuilder.atom(`d${i}`);
      },
    }));
    const processor = new RuleProcessor(rules);
    const input = (name: string): RuleInput => ({
      term: atom(name),
      truth: Truth.NEUTRAL,
      stamp: Stamp.createInput(),
      occurrenceTime: createTimestamp(),
    });
    return { processor, input, applied: () => applied };
  };

  it('is unbounded when no deadline is passed', () => {
    const { processor, input, applied } = setup();

    expect(processor.processSync(input('a'), input('b'))).toHaveLength(6);
    expect(applied()).toBe(6);
  });

  it('stops between rules once the deadline passes, mid-pair', () => {
    const { processor, input, applied } = setup();

    // Rules apply at t=1100, 1200, 1300 — the third crosses 1250, so the
    // sweep stops before the fourth rule of the same pair.
    expect(processor.processSync(input('a'), input('b'), 1250)).toHaveLength(3);
    expect(applied()).toBe(3);
  });

  it('applies no rule when the deadline has already passed', () => {
    const { processor, input, applied } = setup();

    expect(processor.processSync(input('a'), input('b'), 999)).toHaveLength(0);
    expect(applied()).toBe(0);
  });
});
