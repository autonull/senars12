/**
 * Candidate Producers — factory functions for creating candidates.
 */

import { clamp01 } from '@senars/util/numeric';
import { makeId } from '@senars/util/id';
import type { Term } from '@senars/terms/kernel-terms';
import type { Truth } from '@senars/kernel/truth';
import { type Candidate, CandidateSchema } from './schemas';
import { termRef, truthRef, now } from './helpers';

export interface CreateCandidateOptions {
  term: Term;
  truth: Truth;
  kind: Candidate['kind'];
  source: Candidate['source'];
  weight?: number;
  activation?: number;
  dependencies?: string[];
  derived?: boolean;
  tags?: string[];
  priority?: number;
  margin?: number;
}

/** Create a new candidate. */
export function createCandidate(options: CreateCandidateOptions): Candidate {
  return {
    id: makeId(),
    term: termRef(options.term),
    truth: truthRef(options.truth),
    kind: options.kind,
    source: options.source,
    weight: options.weight ?? 1.0,
    activation: options.activation ?? 0.5,
    createdAt: now(),
    dependencies: options.dependencies ?? [],
    derived: options.derived ?? false,
    tags: options.tags ?? [],
    priority: options.priority ?? options.weight ?? 1.0,
    margin: options.margin,
  };
}

/** Create a candidate from perception. */
export function createPerceptionCandidate(term: Term, truth: Truth, weight = 1.0): Candidate {
  return createCandidate({
    term,
    truth,
    kind: 'belief',
    source: 'perception',
    weight,
    activation: 0.8,
    tags: ['perception'],
  });
}

/** Create a candidate from reflex. */
export function createReflexCandidate(term: Term, truth: Truth, weight = 0.8): Candidate {
  return createCandidate({
    term,
    truth,
    kind: 'goal',
    source: 'reflex',
    weight,
    activation: 0.7,
    tags: ['reflex'],
  });
}

/** Create a candidate from derivation. */
export function createDerivationCandidate(
  term: Term,
  truth: Truth,
  parentIds: string[],
  weight = 0.6
): Candidate {
  return createCandidate({
    term,
    truth,
    kind: 'belief',
    source: 'derivation',
    weight,
    activation: 0.5,
    dependencies: parentIds,
    derived: true,
    tags: ['derived'],
  });
}
