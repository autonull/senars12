import { MockEmbeddingGenerator } from '@senars/memory';
import { EmbeddingCache } from '@senars/lm/system-one/embedding-cache';
import { createManifold } from '@senars/lm/system-one/manifold';
import type { JudgmentQuery, ReasoningBudget } from '@senars/lm/system-one/types';
import { describe, expect, it } from 'vitest';

const budget: ReasoningBudget = {
  maxCycles: 100,
  maxDepth: 10,
  maxMemoryOps: 1000,
  maxLMCalls: 5,
  consumed: { cycles: 0, depth: 0, memoryOps: 0, llmCalls: 0 },
};

describe('System One — Deterministic Scoring (R1)', () => {
  it('produces identical results on repeated runs', async () => {
    const cache = new EmbeddingCache({ maxSize: 100, ttlMs: 60_000, generator: new MockEmbeddingGenerator() });
    await cache.warmup(['ctx']);
    const manifold = createManifold(cache, { abstainThreshold: 0.05 });

    const queries: JudgmentQuery[] = [
      {
        kind: 'classify',
        instruction: 'Select tool action',
        space: ['move_north', 'none'],
        axis: 'teleological',
        criticality: 'standard',
      },
      {
        kind: 'evaluate',
        instruction: 'Evaluate risk',
        rubric: 'risk',
        axis: 'teleological',
        criticality: 'standard',
      },
      {
        kind: 'evaluate',
        instruction: 'Check groundedness',
        rubric: 'groundedness',
        axis: 'epistemic',
        criticality: 'standard',
      },
      {
        kind: 'evaluate',
        instruction: 'Check relevance',
        rubric: 'relevance',
        axis: 'epistemic',
        criticality: 'standard',
      },
      {
        kind: 'evaluate',
        instruction: 'Check feasibility',
        rubric: 'feasibility',
        axis: 'teleological',
        criticality: 'standard',
      },
    ];

    const pointer = await cache.write('select tool action move_north');

    // Run twice and verify identical results
    const results1 = await manifold.judgeBatch(pointer as never, queries, budget);
    const results2 = await manifold.judgeBatch(pointer as never, queries, budget);

    expect(results1.length).toBe(results2.length);

    for (let i = 0; i < results1.length; i++) {
      const r1 = results1[i]!;
      const r2 = results2[i]!;
      const score1 = r1.kind === 'evaluate' ? r1.score : r1.top.p;
      const score2 = r2.kind === 'evaluate' ? r2.score : r2.top.p;
      expect(score1).toBe(score2);
      expect(r1.abstained).toBe(r2.abstained);
    }
  });

  it('different inputs produce different scores', async () => {
    const cache = new EmbeddingCache({ maxSize: 100, ttlMs: 60_000, generator: new MockEmbeddingGenerator() });
    await cache.warmup(['ctx']);
    const manifold = createManifold(cache, { abstainThreshold: 0.05 });

    const query: JudgmentQuery = {
      kind: 'classify',
      instruction: 'Select tool action',
      space: ['move_north', 'none'],
      axis: 'teleological',
      criticality: 'standard',
    };

    const pointer1 = await cache.write('input one');
    const pointer2 = await cache.write('input two');

    const results1 = await manifold.judgeBatch(pointer1 as never, [query], budget);
    const results2 = await manifold.judgeBatch(pointer2 as never, [query], budget);

    const prop1 = results1[0]!;
    const prop2 = results2[0]!;
    const score1 = prop1.kind === 'classify' ? prop1.top.p : prop1.score;
    const score2 = prop2.kind === 'classify' ? prop2.top.p : prop2.score;

    // Different inputs should produce different scores
    expect(score1).not.toBe(score2);
  });
});
