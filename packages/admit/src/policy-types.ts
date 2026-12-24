/** Policy contracts — scopes, actions, and engine data shapes. */

import type { TimestampMs } from '@senars/kernel/env';

/** Policy scope. */
export const POLICY_SCOPES = ['admission', 'promotion', 'operation', 'retirement'] as const;

export type PolicyScope = (typeof POLICY_SCOPES)[number];

/** Policy action. */
export const POLICY_ACTIONS = [
  'allow',
  'deny',
  'quarantine',
  'require-review',
  'rollback',
  'a-b-trial',
] as const;

export type PolicyAction = (typeof POLICY_ACTIONS)[number];

/** Faculty policy. */
export interface FacultyPolicy {
  /** Policy ID. */
  id: string;
  /** Faculty kind. */
  kind:
    | 'inference'
    | 'abduction'
    | 'induction'
    | 'analogy'
    | 'revision'
    | 'planning'
    | 'evaluation'
    | 'communication'
    | 'governance'
    | 'grounding';
  /** Scope. */
  scope: PolicyScope;
  /** Action on violation. */
  action: PolicyAction;
  /** Condition (expression). */
  condition: string;
  /** Priority (higher = more important). */
  priority: number;
  /** Description. */
  description: string;
  /** A/B trial config. */
  abTrial?: ABTrialConfig;
  /** Auto-rollback config. */
  autoRollback?: AutoRollbackConfig;
}

/** Profile policy. */
export interface ProfilePolicy {
  /** Policy ID. */
  id: string;
  /** Profile name. */
  profile: 'logic' | 'coprocessor' | 'agent' | 'device' | string;
  /** Scope. */
  scope: PolicyScope;
  /** Action on violation. */
  action: PolicyAction;
  /** Condition. */
  condition: string;
  /** Priority. */
  priority: number;
  /** Description. */
  description: string;
  /** Required artifacts. */
  requiredArtifacts?: string[];
  /** Forbidden artifacts. */
  forbiddenArtifacts?: string[];
}

/** Oracle policy. */
export interface OraclePolicy {
  /** Policy ID. */
  id: string;
  /** Oracle ID. */
  oracleId: string;
  /** Scope. */
  scope: PolicyScope;
  /** Action on violation. */
  action: PolicyAction;
  /** Condition. */
  condition: string;
  /** Priority. */
  priority: number;
  /** Description. */
  description: string;
  /** Max cost. */
  maxCost?: number;
  /** Required capabilities. */
  requiredCapabilities?: string[];
}

/** A/B trial configuration. */
export interface ABTrialConfig {
  /** Trial ID. */
  trialId: string;
  /** Control artifact ID. */
  controlId: string;
  /** Treatment artifact ID. */
  treatmentId: string;
  /** Split ratio (0-1). */
  split: number;
  /** Minimum samples. */
  minSamples: number;
  /** Metric to compare. */
  metric: 'successRate' | 'avgUtility' | 'confidenceTrend';
  /** Significance threshold. */
  significance: number;
  /** Max duration (ms). */
  maxDuration: number;
}

/** Auto-rollback configuration. */
export interface AutoRollbackConfig {
  /** Enable auto-rollback. */
  enabled: boolean;
  /** Trigger condition. */
  trigger: string;
  /** Max rollback depth. */
  maxDepth: number;
  /** Notify on rollback. */
  notify: boolean;
}

/** Trial state. */
export interface TrialState {
  /** Trial ID. */
  trialId: string;
  /** Control artifact. */
  controlId: string;
  /** Treatment artifact. */
  treatmentId: string;
  /** Control samples. */
  controlSamples: number;
  /** Treatment samples. */
  treatmentSamples: number;
  /** Control metric sum. */
  controlMetricSum: number;
  /** Treatment metric sum. */
  treatmentMetricSum: number;
  /** Started at. */
  startedAt: TimestampMs;
  /** Status. */
  status: 'running' | 'completed' | 'stopped';
  /** Winner. */
  winner?: 'control' | 'treatment' | 'inconclusive';
}

/** Policy evaluation result. */
export interface PolicyEvaluation {
  /** Policy ID. */
  policyId: string;
  /** Artifact ID. */
  artifactId: string;
  /** Action. */
  action: PolicyAction;
  /** Reason. */
  reason: string;
  /** Evidence. */
  evidence: Record<string, unknown>;
  /** Trial state (if A/B trial). */
  trialState?: TrialState;
  /** Rollback info (if auto-rollback). */
  rollbackInfo?: { rolledBack: boolean; depth: number; reason: string };
}

