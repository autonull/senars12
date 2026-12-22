/**
 * Judgment Producers — factory functions for creating judgments.
 */

import { clamp01 } from '@senars/util/numeric';
import { makeId } from '@senars/util/id';
import { type Judgment, JudgmentSchema } from './schemas';
import { now } from './helpers';

export interface CreateJudgmentOptions {
  candidateId: string;
  score: number;
  confidence: number;
  faculty: string;
  details?: Record<string, unknown>;
  fallbackUsed?: boolean;
  evidence?: Judgment['evidence'];
}

/** Create a new judgment. */
export function createJudgment(options: CreateJudgmentOptions): Judgment {
  return {
    id: makeId(),
    candidateId: options.candidateId,
    score: clamp01(options.score),
    confidence: clamp01(options.confidence),
    details: options.details ?? {},
    faculty: options.faculty,
    timestamp: now(),
    fallbackUsed: options.fallbackUsed ?? false,
    evidence: options.evidence ?? [],
  };
}

/** Create a judgment from faculty output. */
export function createFacultyJudgment(
  candidateId: string,
  faculty: string,
  result: { score: number; confidence: number; details?: Record<string, unknown> },
  fallbackUsed = false,
  evidence: Judgment['evidence'] = []
): Judgment {
  return createJudgment({
    candidateId,
    score: result.score,
    confidence: result.confidence,
    faculty,
    details: result.details,
    fallbackUsed,
    evidence,
  });
}
