/**
 * ExplanationGenerator (TODO17 P6 proof refs) — walks kernel rule-fire
 * records through the ExplanationSource seam and narrates the real chain.
 * Synthetic fire records are validated against DerivationStepSchema, so the
 * shapes exercised here are the recorder's shapes, not test-only doubles.
 */
import { DerivationStepSchema, type DerivationStep } from '@senars/schemas';
import { ExplanationGenerator, type ExplanationSource } from '@senars/nl/explanation';
import { describe, expect, it } from 'vitest';

const step = (over: Partial<DerivationStep>): DerivationStep =>
  DerivationStepSchema.parse({
    stepId: crypto.randomUUID(),
    ruleId: 'input',
    ruleCategory: 'core',
    premises: [],
    conclusion: '',
    truth: { frequency: 1, confidence: 0.9 },
    evidenceLineage: [],
    independence: 'independent',
    ...over,
  });

const s1 = step({ premises: ['(cat --> animal). %1.0;0.9%'], conclusion: 'cat-->animal' });
const s3 = step({ premises: ['(animal --> living). %1.0;0.9%'], conclusion: 'animal-->living' });
const s2 = step({
  ruleId: 'nal.deduction',
  premises: ['cat-->animal', 'animal-->living'],
  conclusion: 'cat-->living',
  truth: { frequency: 0.81, confidence: 0.81 },
});

const source: ExplanationSource = {
  firesByConclusion: (term) =>
    ({
      'cat-->animal': [s1],
      'animal-->living': [s3],
      'cat-->living': [s2],
    })[term] ?? [],
};

describe('ExplanationGenerator', () => {
  it('cites premises-first derivation chain with deduped rules and engine truth', async () => {
    const explanation = await new ExplanationGenerator({ source }).explain('cat-->living');
    expect(explanation.derivationIds).toEqual([s1.stepId, s3.stepId, s2.stepId]);
    expect(explanation.rules).toEqual(['input', 'nal.deduction']);
    expect(explanation.steps).toBe(3);
    expect(explanation.truth).toEqual({ frequency: 0.81, confidence: 0.81 });
    expect(explanation.premises).toEqual([
      '(cat --> animal). %1.0;0.9%',
      '(animal --> living). %1.0;0.9%',
    ]);
    expect(explanation.narrative).toContain('cat-->living follows from');
    expect(explanation.facts[2]).toContain('nal.deduction');
    expect(explanation.paraphrase).toBeUndefined();
  });

  it('explains a conflict from both sides provenance', async () => {
    const conflict = await new ExplanationGenerator({ source }).explainConflict(
      'cat-->living',
      'cat-->dead'
    );
    expect(conflict.terms).toEqual(['cat-->living', 'cat-->dead']);
    expect(conflict.sides[0]!.steps).toBe(3);
    expect(conflict.sides[1]!.steps).toBe(0);
    expect(conflict.narrative).toContain('Conflict: cat-->living and cat-->dead');
    expect(conflict.narrative).toContain('admitted directly');
    expect(conflict.derivationIds).toEqual([s1.stepId, s3.stepId, s2.stepId]);
  });

  it('reports no recorded derivation for an unknown conclusion', async () => {
    const explanation = await new ExplanationGenerator({ source }).explain('dog-->plant');
    expect(explanation.steps).toBe(0);
    expect(explanation.narrative).toBe('No recorded derivation for dog-->plant.');
  });
});
