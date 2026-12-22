/**
 * Outcome Producers — factory functions for creating outcomes.
 */

import { makeId } from '@senars/util/id';
import { type Outcome, OutcomeSchema } from './schemas';
import { now } from './helpers';

export interface CreateOutcomeOptions {
  candidateId: string;
  success: boolean;
  utility: number;
  expectedUtility: number;
  effects: Outcome['effects'];
  durationMs: number;
  error?: string;
}

/** Create a new outcome. */
export function createOutcome(options: CreateOutcomeOptions): Outcome {
  const surprise = Math.abs(options.utility - options.expectedUtility);
  return {
    id: makeId(),
    candidateId: options.candidateId,
    success: options.success,
    utility: options.utility,
    expectedUtility: options.expectedUtility,
    surprise,
    effects: options.effects,
    durationMs: options.durationMs,
    timestamp: now(),
    error: options.error,
  };
}
