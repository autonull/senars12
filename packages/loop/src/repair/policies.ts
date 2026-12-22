/**
 * Repair Policies — default policies and ladder policy.
 */

import type { Anomaly, RepairAction, RepairContext, RepairPolicy } from './types';
import {
  resourceExhaustionRepairPolicy,
  stallRepairPolicy,
  divergenceRepairPolicy,
} from './budget';
import {
  gateFailureRepairPolicy,
  oracleFailureRepairPolicy,
} from './consistency';
import {
  derivationRepairPolicy,
  contradictionRepairPolicy,
} from './derivation';
import { unique } from '@senars/util/collections';

/** Default repair policies. */
export const defaultRepairPolicies: RepairPolicy[] = [
  resourceExhaustionRepairPolicy,
  divergenceRepairPolicy,
  contradictionRepairPolicy,
  derivationRepairPolicy,
  oracleFailureRepairPolicy,
  gateFailureRepairPolicy,
  stallRepairPolicy,
];

/** Repair ladder policy for escalating repairs. */
export const repairLadderPolicy: RepairPolicy = {
  name: 'repair-ladder',
  appliesTo: unique(defaultRepairPolicies.flatMap((p) => p.appliesTo)),
  minSeverity: 'critical',
  generateActions: (context: RepairContext, anomaly: Anomaly): RepairAction[] => {
    const ladderActions = [
      'reduce_scope',
      'increase_budget',
      'delegate',
      'fallback',
      'abort',
    ] as const;

    return ladderActions.map((type, index) => ({
      type,
      description: `Ladder step ${index + 1}: ${type}`,
      params: { step: index, anomalyId: anomaly.id },
      confidence: 0.9 - index * 0.15,
      cost: index * 10,
    }));
  },
  priority: 100,
};

/** Generate repair ladder for an anomaly. */
export function generateRepairLadder(context: RepairContext, anomaly: Anomaly): RepairAction[] {
  return repairLadderPolicy.generateActions(context, anomaly);
}
