import { createEmbeddingCache, createGroundednessGate, createManifold } from '@senars/lm';
import { DeterministicManifold } from '@senars/lm/system-one/constant-manifold';
import { composeProposition } from '@senars/lm/system-one/distribution';
import { expect, test } from 'vitest';

/**
 * Groundedness gate (unquarantined S4.7): the gate is a perception-stage
 * evidence gate over the decide facade — below-threshold scores and
 * abstention both fail closed. `DeterministicManifold` scores a constant
 * 0.5, which pins the threshold logic deterministically.
 */
test('createGroundednessGate returns a function', async () => {
  const cache = createEmbeddingCache({ maxSize: 100 });
  const manifold = createManifold(cache, { abstainThreshold: 0 });
  const gate = createGroundednessGate({ manifold, embeddingCache: cache, threshold: 0.7 });

  expect(typeof gate).toBe('function');
});

test('groundedness gate returns false when score is below threshold', async () => {
  const cache = createEmbeddingCache({ maxSize: 100 });
  const manifold = new DeterministicManifold(); // constant evaluate score 0.5
  const gate = createGroundednessGate({ manifold, embeddingCache: cache, threshold: 0.7 });

  const result = await gate('This narration has no evidence.', 'test-correlation');
  expect(result.grounded).toBe(false);
});

test('groundedness gate returns true when score meets threshold', async () => {
  const cache = createEmbeddingCache({ maxSize: 100 });
  const manifold = new DeterministicManifold();
  const gate = createGroundednessGate({ manifold, embeddingCache: cache, threshold: 0.3 });

  const result = await gate('This narration is grounded.', 'test-correlation');
  expect(result.grounded).toBe(true);
});

test('groundedness gate credits support evidence carried in context (TODO20 item 3)', async () => {
  const texts = new Map<number, string>();
  let next = 1;
  const cache = {
    write: async (t: string) => {
      const id = next++;
      texts.set(id, t);
      return id as never;
    },
    read: (p: number) => new Float32Array([texts.get(p)?.includes('EVIDENCE:') ? 0.9 : 0.5]),
  };
  const manifold = {
    judgeBatch: async (pointer: number, queries: readonly never[]) =>
      queries.map((q) =>
        composeProposition(
          q as never,
          {
            queryId: 'q1' as never,
            backendId: 'test-backend' as never,
            modelDigest: 'sha256:test' as never,
            calibration: { version: 'v1' as never, ece: 0 },
            latencyMs: 0,
            cost: {} as never,
            tier: 0 as never,
            abstained: false,
          },
          { kind: 'evaluate', score: cache.read(pointer)[0]! }
        )
      ),
    consensus: async () => {
      throw new Error('unused');
    },
    health: () => ({ ready: true }),
  } as never;
  const gate = createGroundednessGate({
    manifold,
    embeddingCache: cache as never,
    threshold: 0.7,
  });

  expect(await gate('The capital of France is Paris.', 'c1')).toMatchObject({ grounded: false });
  expect(
    await gate('The capital of France is Paris.', 'c1', 'EVIDENCE: search result: Paris')
  ).toMatchObject({ grounded: true });
});

test('groundedness gate returns false on abstention (fail-safe)', async () => {
  const cache = createEmbeddingCache({ maxSize: 100 });
  const manifold = createManifold(cache, { abstainThreshold: 1.0 }); // Always abstains
  const gate = createGroundednessGate({ manifold, embeddingCache: cache, threshold: 0.7 });

  const result = await gate('This narration will cause abstention.', 'test-correlation');
  expect(result.grounded).toBe(false);
});
