import { describe, expect, it } from 'vitest';
import { createCurriculumGenerator, type Curriculum, type CurriculumItem } from '../../../src/admit/curriculum';
import { termFactory } from '../../../src/terms/kernel-terms';

/**
 * Curriculum as label producer (TODO15 §1.7/S4.2, C20): generator items map
 * to standing outcomes — proofs/certificates succeed, countermodels fail,
 * RLFP preferences carry their derived label + confidence, exploration neutral.
 */
describe('CurriculumGenerator.outcomesFor', () => {
  const item = (overrides: Partial<CurriculumItem> & { id: string }): CurriculumItem => ({
    kind: 'belief',
    term: termFactory.variable('a'),
    expectedTruth: { f: 1, c: 1 },
    source: 'proof',
    difficulty: 0.5,
    prerequisites: [],
    tags: [],
    ...overrides,
  });

  it('maps item sources to standing outcomes', () => {
    const generator = createCurriculumGenerator();
    generator.addRlfpPreferences([
      {
        id: 'pref-1',
        trajectoryA: [],
        trajectoryB: [],
        preference: 'B',
        timestamp: 0,
        label: 'rejected',
        confidence: 0.7,
      },
    ]);
    const curriculum: Curriculum = {
      id: 'curr-1',
      name: 'Probe',
      items: [
        item({ id: 'i-proof', source: 'proof' }),
        item({ id: 'i-cert', source: 'certificate' }),
        item({ id: 'i-counter', source: 'countermodel' }),
        item({ id: 'i-pref', source: 'rlfp-preference', preferenceId: 'pref-1' }),
        item({ id: 'i-explore', source: 'exploration' }),
      ],
      metadata: {},
    };

    const outcomes = generator.outcomesFor(curriculum);
    expect(outcomes.map((o) => [o.artifactId, o.outcome])).toEqual([
      ['i-proof', 'success'],
      ['i-cert', 'success'],
      ['i-counter', 'failure'],
      ['i-pref', 'failure'],
      ['i-explore', 'neutral'],
    ]);
    expect(outcomes[3]?.weight).toBe(0.7);
    expect(outcomes[0]?.episodeId).toBe('curr-1:i-proof');
    expect(outcomes[0]?.evidenceKind).toBe('curriculum');
  });
});
