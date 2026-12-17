import { MockEmbeddingGenerator } from '@senars/memory';
import type { ReasoningBudget } from '@senars/agent';
import { GridWorldGame } from '@senars/game/impls/GridWorldGame';
import { EmbeddingCache } from '@senars/lm/system-one/embedding-cache';
import { createManifold } from '@senars/lm/system-one/manifold';
import {
  DECISION_FEATURE_DIM,
  ManifoldRLAgent,
  decisionFeatures,
  type DecisionFeatureRow,
  type LabeledDecisionRow,
  type RewardHeadScorer,
} from '@senars/lm/system-one/manifold-rl-agent';
import type { JudgmentHead } from '@senars/lm/system-one/types';
import { describe, expect, it } from 'vitest';

const budget: ReasoningBudget = {
  maxCycles: 100,
  maxDepth: 10,
  maxMemoryOps: 1000,
  maxLMCalls: 5,
  consumed: { cycles: 0, depth: 0, memoryOps: 0, llmCalls: 0 },
};

const stubHead = (rubric: JudgmentHead['rubric'], scoreFor: (action: string) => number): JudgmentHead => ({
  rubric,
  axis: 'teleological',
  fitted: true,
  async evaluate(_embedding, query) {
    const action = query.instruction.match(/action (\S+)$/)?.[1] ?? '';
    return { score: scoreFor(action), abstained: false };
  },
});

const setup = async () => {
  const cache = new EmbeddingCache({
    maxSize: 1000,
    ttlMs: 600_000,
    generator: new MockEmbeddingGenerator(),
  });
  const manifold = createManifold(cache, { abstainThreshold: 0.05 });
  manifold.registerHead(stubHead('reflex_value', (a) => (a === '3' ? 0.9 : 0.1)));
  manifold.registerHead(stubHead('feasibility', () => 0.95));
  manifold.registerHead(stubHead('risk', (a) => (a === '3' ? 0.1 : 0.4)));
  return { cache, manifold };
};

describe('decisionFeatures extractor', () => {
  const prop = (score: number, abstained = false, fitted = true) =>
    ({
      kind: 'evaluate',
      score,
      abstained,
      calibration: { fitted, ece: 0, version: 'v1' },
    }) as never;

  it('builds the fixed 8-dim vector with margin and fitted flags', () => {
    const features = decisionFeatures(
      { value: prop(0.8), feasibility: prop(0.9), risk: prop(0.2) },
      0.5
    );
    expect(features).toHaveLength(DECISION_FEATURE_DIM);
    expect(features).toEqual([0.8, 0, 1, 0.9, 1, 0.2, 1, 0.30000000000000004]);
  });

  it('zeroes abstained/missing judgments and clears fitted flags', () => {
    const features = decisionFeatures({ value: prop(0.8, true) }, 0.25);
    expect(features).toEqual([0, 1, 0, 0, 0, 0, 0, -0.25]);
  });
});

describe('ManifoldRLAgent feature emission + reward head (default-off)', () => {
  it('emits feature rows at decide() and a labeled row at step()', async () => {
    const { cache, manifold } = await setup();
    const seen: DecisionFeatureRow[] = [];
    const labeled: LabeledDecisionRow[] = [];
    const agent = new ManifoldRLAgent({
      cache,
      manifold,
      budget,
      epsilon: 0,
      rng: () => 0.99,
      onDecisionFeatures: (rows) => seen.push(...rows),
      onLabeledDecision: (row) => labeled.push(row),
    });
    const game = new GridWorldGame({ grid: ['S...', '.#..', '..#.', '...G'], seed: 3 });
    const decision = await agent.step(game);

    expect(seen.length).toBeGreaterThan(0);
    for (const row of seen) expect(row.features).toHaveLength(DECISION_FEATURE_DIM);
    const taken = seen.find((r) => r.action === String(decision.action))!;
    expect(taken.features[2]).toBe(1); // value fitted (stub head)
    expect(labeled).toHaveLength(1);
    expect(labeled[0]!.action).toBe(String(decision.action));
    expect(labeled[0]!.reward).toBe(decision.outcome.reward);
    expect(labeled[0]!.features).toEqual(taken.features);
  });

  it('without rewardHead selects raw-value argmax; with rewardHead selects combiner argmax', async () => {
    const { cache, manifold } = await setup();
    const preferOne: RewardHeadScorer = {
      score: (_embedding, action) => (action === '1' ? 1 : 0),
    };
    const plain = new ManifoldRLAgent({ cache, manifold, budget, epsilon: 0, rng: () => 0.99 });
    const plainGame = new GridWorldGame({ grid: ['S...', '.#..', '..#.', '...G'], seed: 3 });
    const plainDecision = await plain.decide(plainGame);
    expect(String(plainDecision.action)).toBe('3'); // stub reflex_value peaks at 3

    const wired = new ManifoldRLAgent({
      cache,
      manifold,
      budget,
      epsilon: 0,
      rng: () => 0.99,
      rewardHead: preferOne,
    });
    const wiredGame = new GridWorldGame({ grid: ['S...', '.#..', '..#.', '...G'], seed: 3 });
    const wiredDecision = await wired.decide(wiredGame);
    expect(String(wiredDecision.action)).toBe('1');
  });

  it('falls back to raw value when the reward head returns NaN', async () => {
    const { cache, manifold } = await setup();
    const nanHead: RewardHeadScorer = { score: () => Number.NaN };
    const agent = new ManifoldRLAgent({
      cache,
      manifold,
      budget,
      epsilon: 0,
      rng: () => 0.99,
      rewardHead: nanHead,
    });
    const game = new GridWorldGame({ grid: ['S...', '.#..', '..#.', '...G'], seed: 3 });
    const decision = await agent.decide(game);
    expect(String(decision.action)).toBe('3');
  });
});
