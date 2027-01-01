/**
 * Evidence-independence braid (Benchmark 1): collapses repeated evidence
 * lineage into shared strands instead of drawing one independent fact many
 * times. Pure projection over derivation steps so the proof UI and tests share
 * one truth.
 */
import type { DerivationStepData } from './block-payload';

export interface BraidStep {
  readonly index: number;
  readonly ruleId: string;
  readonly conclusion: string;
  readonly premises: readonly string[];
  readonly independence: 'independent' | 'dependent';
  readonly evidenceLineage: readonly string[];
}

export interface EvidenceBraidStrand {
  readonly id: string;
  readonly stepIndices: readonly number[];
  readonly conclusions: readonly string[];
  readonly shared: boolean;
  readonly dependent: boolean;
  readonly appearances: number;
}

export interface EvidenceBraid {
  readonly steps: readonly BraidStep[];
  readonly strands: readonly EvidenceBraidStrand[];
  readonly totalAppearances: number;
  readonly uniqueEvidence: number;
  readonly repeatedEvidence: number;
  readonly laundering: boolean;
  readonly dependentSteps: number;
}

type StepLike = Pick<
  DerivationStepData,
  'ruleId' | 'premises' | 'conclusion' | 'independence' | 'evidenceLineage'
>;

export function buildEvidenceBraid(steps: readonly StepLike[]): EvidenceBraid {
  const strands = new Map<
    string,
    {
      stepIndices: number[];
      conclusions: string[];
      appearances: number;
      dependent: boolean;
    }
  >();
  const braidSteps: BraidStep[] = steps.map((step, index) => {
    for (const evidence of step.evidenceLineage) {
      const id = evidence.trim() || 'unattributed';
      const strand = strands.get(id) ?? {
        stepIndices: [],
        conclusions: [],
        appearances: 0,
        dependent: false,
      };
      if (!strand.stepIndices.includes(index)) {
        strand.stepIndices.push(index);
        strand.conclusions.push(step.conclusion);
      }
      strand.appearances += 1;
      if (step.independence === 'dependent') strand.dependent = true;
      strands.set(id, strand);
    }
    return {
      index,
      ruleId: step.ruleId,
      conclusion: step.conclusion,
      premises: [...step.premises],
      independence: step.independence === 'dependent' ? 'dependent' : 'independent',
      evidenceLineage: [...step.evidenceLineage],
    };
  });

  const totalAppearances = [...strands.values()].reduce((sum, s) => sum + s.appearances, 0);
  const uniqueEvidence = strands.size;
  const braidStrands: EvidenceBraidStrand[] = [...strands.entries()]
    .map(([id, strand]) => ({
      id,
      stepIndices: strand.stepIndices,
      conclusions: strand.conclusions,
      shared: strand.stepIndices.length > 1,
      dependent: strand.dependent,
      appearances: strand.appearances,
    }))
    .sort(
      (a, b) =>
        Number(b.shared) - Number(a.shared) ||
        b.stepIndices.length - a.stepIndices.length ||
        a.id.localeCompare(b.id)
    );

  const repeatedEvidence = Math.max(0, totalAppearances - uniqueEvidence);
  return {
    steps: braidSteps,
    strands: braidStrands,
    totalAppearances,
    uniqueEvidence,
    repeatedEvidence,
    laundering: repeatedEvidence > 0 || braidStrands.some((strand) => strand.shared),
    dependentSteps: braidSteps.filter((step) => step.independence === 'dependent').length,
  };
}
