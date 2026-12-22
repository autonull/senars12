/**
 * Repair Request Producers — factory functions for creating repair requests.
 */

import { makeId } from '@senars/util/id';
import { type RepairRequest, RepairRequestSchema } from './schemas';
import { now } from './helpers';

export interface CreateRepairRequestOptions {
  diagnosticId: string;
  strategy: RepairRequest['strategy'];
  targetId: string;
  parameters?: Record<string, unknown>;
  priority?: number;
}

/** Create a new repair request. */
export function createRepairRequest(options: CreateRepairRequestOptions): RepairRequest {
  return {
    id: makeId(),
    diagnosticId: options.diagnosticId,
    strategy: options.strategy,
    targetId: options.targetId,
    parameters: options.parameters ?? {},
    priority: options.priority ?? 0.5,
    createdAt: now(),
    status: 'pending',
  };
}

/** Create a param fix repair request. */
export function createParamFixRepair(
  diagnosticId: string,
  targetId: string,
  parameter: string,
  newValue: unknown,
  priority = 0.7
): RepairRequest {
  return createRepairRequest({
    diagnosticId,
    strategy: 'param_fix',
    targetId,
    parameters: { parameter, newValue },
    priority,
  });
}

/** Create a precondition subgoal repair request. */
export function createPreconditionSubgoalRepair(
  diagnosticId: string,
  targetId: string,
  subgoal: string,
  priority = 0.6
): RepairRequest {
  return createRepairRequest({
    diagnosticId,
    strategy: 'precondition_subgoal',
    targetId,
    parameters: { subgoal },
    priority,
  });
}

/** Create an alternate operator repair request. */
export function createAlternateOperatorRepair(
  diagnosticId: string,
  targetId: string,
  operator: string,
  priority = 0.5
): RepairRequest {
  return createRepairRequest({
    diagnosticId,
    strategy: 'alternate_operator',
    targetId,
    parameters: { operator },
    priority,
  });
}

/** Create an explained veto repair request. */
export function createExplainedVetoRepair(
  diagnosticId: string,
  targetId: string,
  reason: string,
  priority = 0.9
): RepairRequest {
  return createRepairRequest({
    diagnosticId,
    strategy: 'explained_veto',
    targetId,
    parameters: { reason },
    priority,
  });
}
