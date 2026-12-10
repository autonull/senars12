/**
 * Mining Learner (TODO17 P6 wiring) — schemas above the admit threshold
 * become artifacts; below-threshold schemas produce none. Deterministic
 * clock/RNG seams supplied by the test keep event ids stable.
 */
import { Learner, createLearner, defaultLearningConfig } from '@senars/mining/learn';
import type { MinedSchema } from '@senars/mining/schemas';
import { describe, expect, it } from 'vitest';

import { TermBuilder } from '@senars/terms';

const term = TermBuilder.atom('cat');

const schema = (confidence: number): MinedSchema => ({
  id: `schema-${confidence}`,
  type: 'association',
  description: 'test schema',
  examples: [
    { id: `ex-${confidence}`, terms: [term], truths: [{ f: confidence, c: confidence }], timestamps: [1], context: {} },
  ],
  confidence,
  support: 3,
  terms: [term],
  metadata: {},
});

describe('Learner', () => {
  it('admits schemas at or above the threshold only', () => {
    const learner = new Learner({ ...defaultLearningConfig });
    const event = learner.learnFromSchemas([schema(0.99), schema(0.01)]);
    expect(event.artifactsCreated.length).toBe(1);
    expect(event.source).toBe('schema');
    expect(event.metadata['schemaCount']).toBe(2);
  });

  it('creates nothing when auto-admit is off', () => {
    const learner = createLearner({ ...defaultLearningConfig, autoAdmitSchemas: false });
    const event = learner.learnFromSchemas([schema(0.99)]);
    expect(event.artifactsCreated).toEqual([]);
  });

  it('records empty-schema cycles as zero-artifact events', () => {
    const learner = new Learner({ ...defaultLearningConfig });
    const event = learner.learnFromSchemas([]);
    expect(event.artifactsCreated).toEqual([]);
    expect(event.id).toMatch(/^learn-/);
  });
});
