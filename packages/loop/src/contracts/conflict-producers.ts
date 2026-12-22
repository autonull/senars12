/**
 * Conflict Producers — factory functions for creating conflicts.
 */

import { clamp01 } from '@senars/util/numeric';
import { makeId } from '@senars/util/id';
import { type Conflict, ConflictSchema } from './schemas';
import { now } from './helpers';

export interface CreateConflictOptions {
  candidateIds: string[];
  type: Conflict['type'];
  severity: number;
  description: string;
  resolutions?: Conflict['resolutions'];
}

/** Create a new conflict. */
export function createConflict(options: CreateConflictOptions): Conflict {
  const resolutions =
    options.resolutions ??
    options.candidateIds.map((id, i) => ({
      type: i === 0 ? 'drop' : 'defer',
      candidateId: id,
      reason: `${options.type} resolution`,
    }));
  return {
    id: makeId(),
    candidateIds: options.candidateIds,
    type: options.type,
    severity: clamp01(options.severity),
    description: options.description,
    detectedAt: now(),
    resolutions,
    resolved: false,
  };
}

/** Create a contradiction conflict. */
export function createContradictionConflict(
  candidateIds: string[],
  description: string,
  severity = 0.8
): Conflict {
  return createConflict({
    candidateIds,
    type: 'contradiction',
    severity,
    description,
    resolutions: candidateIds.map((id, i) => ({
      type: i === 0 ? 'drop' : 'defer',
      candidateId: id,
      reason: 'Contradiction resolution',
    })),
  });
}

/** Create a resource conflict. */
export function createResourceConflict(
  candidateIds: string[],
  resource: string,
  severity = 0.6
): Conflict {
  return createConflict({
    candidateIds,
    type: 'resource',
    severity,
    description: `Resource conflict: ${resource}`,
    resolutions: candidateIds.map((id, i) => ({
      type: i === 0 ? 'reorder' : 'defer',
      candidateId: id,
      reason: `Resource ${resource} contention`,
    })),
  });
}
