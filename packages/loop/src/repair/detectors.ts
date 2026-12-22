/**
 * Anomaly Detectors — built-in anomaly detection functions.
 */

import type { Anomaly, AnomalyDetector, RepairContext } from './types';

/** Detect stalled iterations. */
export const stallDetector: AnomalyDetector = async (context): Promise<Anomaly[]> => {
  const anomalies: Anomaly[] = [];
  const recentIterations = context.recentTasks.filter(
    (t) => (t.createdAt ?? 0) > context.clock.now() - 60000
  );

  if (recentIterations.length < 2 && context.iteration > 5) {
    anomalies.push({
      type: 'stall',
      severity: 'medium',
      description: 'Few tasks completed in last minute',
      detectedAt: context.clock.now(),
      context,
      suggestedRepairs: [],
      id: `stall-${context.iteration}`,
    });
  }

  return anomalies;
};

/** Detect divergence in derivation chains. */
export const divergenceDetector: AnomalyDetector = async (context): Promise<Anomaly[]> => {
  const anomalies: Anomaly[] = [];

  // Check for too many beliefs without goals
  const beliefCount = context.beliefs.length;
  const goalCount = context.goals.length;

  if (beliefCount > goalCount * 10 && beliefCount > 100) {
    anomalies.push({
      type: 'divergence',
      severity: 'high',
      description: `Belief proliferation: ${beliefCount} beliefs for ${goalCount} goals`,
      detectedAt: context.clock.now(),
      context,
      suggestedRepairs: [],
      id: `divergence-${context.iteration}`,
    });
  }

  return anomalies;
};

/** Detect resource exhaustion. */
export const resourceExhaustionDetector: AnomalyDetector = async (context): Promise<Anomaly[]> => {
  const anomalies: Anomaly[] = [];
  const { tokensUsed, tokensRemaining } = context.resources;

  if (tokensRemaining < tokensUsed * 0.1) {
    anomalies.push({
      type: 'resource_exhaustion',
      severity: 'critical',
      description: `Token budget nearly exhausted: ${tokensRemaining} remaining`,
      detectedAt: context.clock.now(),
      context,
      suggestedRepairs: [],
      id: `resource-${context.iteration}`,
    });
  } else if (tokensRemaining < tokensUsed * 0.3) {
    anomalies.push({
      type: 'resource_exhaustion',
      severity: 'high',
      description: `Token budget low: ${tokensRemaining} remaining`,
      detectedAt: context.clock.now(),
      context,
      suggestedRepairs: [],
      id: `resource-${context.iteration}`,
    });
  }

  return anomalies;
};

/** Detect oracle failures. */
export const oracleFailureDetector: AnomalyDetector = async (context): Promise<Anomaly[]> => {
  const anomalies: Anomaly[] = [];

  for (const oracle of context.oracleHealth) {
    if (!oracle.available || oracle.errorRate > 0.5) {
      anomalies.push({
        type: 'oracle_failure',
        severity: oracle.available ? 'high' : 'critical',
        description: `Oracle ${oracle.operation} ${!oracle.available ? 'unavailable' : `error rate ${oracle.errorRate}`}`,
        detectedAt: context.clock.now(),
        context,
        suggestedRepairs: [],
        id: `oracle-${oracle.operation}-${context.iteration}`,
      });
    }
  }

  return anomalies;
};

/** Detect gate failures. */
export const gateFailureDetector: AnomalyDetector = async (context): Promise<Anomaly[]> => {
  const anomalies: Anomaly[] = [];

  for (const gate of context.gateStates) {
    if (!gate.passed) {
      anomalies.push({
        type: 'gate_failure',
        severity: 'high',
        description: `Gate ${gate.name} failed: ${gate.reason ?? 'unknown'}`,
        detectedAt: context.clock.now(),
        context,
        suggestedRepairs: [],
        id: `gate-${gate.name}-${context.iteration}`,
      });
    }
  }

  return anomalies;
};

/** Default anomaly detectors. */
export const defaultDetectors: AnomalyDetector[] = [
  stallDetector,
  divergenceDetector,
  resourceExhaustionDetector,
  oracleFailureDetector,
  gateFailureDetector,
];
