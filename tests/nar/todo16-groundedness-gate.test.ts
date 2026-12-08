import { createEmbeddingCache, createGroundednessGate, createManifold } from '@senars/lm';
import { DeterministicManifold } from '../../src/lm/system-one/constant-manifold';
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

test('groundedness gate returns false on abstention (fail-safe)', async () => {
  const cache = createEmbeddingCache({ maxSize: 100 });
  const manifold = createManifold(cache, { abstainThreshold: 1.0 }); // Always abstains
  const gate = createGroundednessGate({ manifold, embeddingCache: cache, threshold: 0.7 });

  const result = await gate('This narration will cause abstention.', 'test-correlation');
  expect(result.grounded).toBe(false);
});
