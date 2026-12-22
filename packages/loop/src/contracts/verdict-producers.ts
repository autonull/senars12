/**
 * Verdict Producers — factory functions for creating verdicts.
 */

import { clamp01 } from '@senars/util/numeric';
import { makeId } from '@senars/util/id';
import { type Verdict, VerdictSchema } from './schemas';
import { now } from './helpers';

export interface CreateVerdictOptions {
  candidateId: string;
  value: Verdict['value'];
  confidence: number;
  reasoning: string;
  evidence?: Verdict['evidence'];
  deliberationDepth?: number;
  irreversibility?: Verdict['irreversibility'];
  fallbackUsed?: boolean;
}

/** Create a new verdict. */
export function createVerdict(options: CreateVerdictOptions): Verdict {
  return {
    id: makeId(),
    candidateId: options.candidateId,
    value: options.value,
    confidence: clamp01(options.confidence),
    reasoning: options.reasoning,
    evidence: options.evidence ?? [],
    deliberationDepth: options.deliberationDepth ?? 0,
    irreversibility: options.irreversibility ?? 'reversible',
    timestamp: now(),
    fallbackUsed: options.fallbackUsed ?? false,
  };
}

/** Create a proven verdict. */
export function createProvenVerdict(
  candidateId: string,
  confidence: number,
  reasoning: string,
  evidence: Verdict['evidence'] = []
): Verdict {
  return createVerdict({
    candidateId,
    value: 'proven',
    confidence,
    reasoning,
    evidence,
    irreversibility: 'reversible',
  });
}

/** Create an unchecked verdict. */
export function createUncheckedVerdict(
  candidateId: string,
  reasoning: string,
  deliberationDepth = 0
): Verdict {
  return createVerdict({
    candidateId,
    value: 'unchecked',
    confidence: 0.5,
    reasoning,
    deliberationDepth,
    irreversibility: 'semi_reversible',
  });
}
