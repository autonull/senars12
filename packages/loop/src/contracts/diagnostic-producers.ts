/**
 * Diagnostic Producers — factory functions for creating diagnostics.
 */

import { makeId } from '@senars/util/id';
import { type Diagnostic, DiagnosticSchema } from './schemas';
import { now } from './helpers';

export interface CreateDiagnosticOptions {
  type: Diagnostic['type'];
  severity: Diagnostic['severity'];
  description: string;
  context: Record<string, unknown>;
  suggestedRepairs?: Diagnostic['suggestedRepairs'];
}

/** Create a new diagnostic. */
export function createDiagnostic(options: CreateDiagnosticOptions): Diagnostic {
  return {
    id: makeId(),
    type: options.type,
    severity: options.severity,
    description: options.description,
    detectedAt: now(),
    context: options.context,
    suggestedRepairs: options.suggestedRepairs ?? [],
    acknowledged: false,
  };
}

/** Create a stall diagnostic. */
export function createStallDiagnostic(
  iterationsWithoutProgress: number,
  context: Record<string, unknown>
): Diagnostic {
  return createDiagnostic({
    type: 'stall',
    severity: iterationsWithoutProgress > 100 ? 'high' : 'medium',
    description: `Loop stalled for ${iterationsWithoutProgress} iterations`,
    context,
    suggestedRepairs: [
      { type: 'param_fix', description: 'Increase exploration rate', targetId: 'explorationRate' },
      { type: 'alternate_operator', description: 'Try different selection strategy' },
    ],
  });
}

/** Create a divergence diagnostic. */
export function createDivergenceDiagnostic(
  contradictionCount: number,
  context: Record<string, unknown>
): Diagnostic {
  return createDiagnostic({
    type: 'divergence',
    severity: contradictionCount > 10 ? 'high' : 'medium',
    description: `High contradiction count: ${contradictionCount}`,
    context,
    suggestedRepairs: [
      { type: 'precondition_subgoal', description: 'Add consistency check subgoal' },
      { type: 'alternate_operator', description: 'Use revision faculty' },
    ],
  });
}
