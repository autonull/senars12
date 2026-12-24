/** Self-model contracts and configuration defaults. */

import type { Truth } from '@senars/kernel/truth';
import type { LoopAppraisal } from './appraise';

/** Self-model aspects. */
export const SELF_MODEL_ASPECTS = [
  'capabilities',
  'knowledge',
  'performance',
  'preferences',
  'goals',
  'limitations',
  'history',
] as const;

export type SelfModelAspect = (typeof SELF_MODEL_ASPECTS)[number];

/** Capability assessment. */
export interface CapabilityAssessment {
  /** Capability name. */
  name: string;
  /** Proficiency [0,1]. */
  proficiency: number;
  /** Confidence in assessment. */
  confidence: number;
  /** Evidence. */
  evidence: CapabilityEvidence[];
  /** Last updated. */
  lastUpdated: number;
  /** Trend. */
  trend: 'improving' | 'stable' | 'declining';
}

/** Capability evidence. */
export interface CapabilityEvidence {
  /** Source. */
  source: 'success' | 'failure' | 'feedback' | 'benchmark' | 'self_report';
  /** Description. */
  description: string;
  /** Weight. */
  weight: number;
  /** Timestamp. */
  timestamp: number;
}

/** Knowledge state. */
export interface KnowledgeState {
  /** Domain. */
  domain: string;
  /** Coverage [0,1]. */
  coverage: number;
  /** Certainty [0,1]. */
  certainty: number;
  /** Key concepts known. */
  concepts: string[];
  /** Gaps identified. */
  gaps: string[];
  /** Last updated. */
  lastUpdated: number;
}

/** Performance profile. */
export interface PerformanceProfile {
  /** Overall score [0,1]. */
  overallScore: number;
  /** Dimension scores. */
  dimensions: Record<string, number>;
  /** Recent trend. */
  trend: 'improving' | 'stable' | 'declining';
  /** Strengths. */
  strengths: string[];
  /** Weaknesses. */
  weaknesses: string[];
  /** Benchmarks. */
  benchmarks: PerformanceBenchmark[];
}

/** Performance benchmark. */
export interface PerformanceBenchmark {
  /** Task name. */
  task: string;
  /** Expected performance. */
  expected: number;
  /** Actual performance. */
  actual: number;
  /** Variance. */
  variance: number;
  /** Runs. */
  runs: number;
}

/** Preference model. */
export interface PreferenceModel {
  /** Preference type. */
  type: 'goal' | 'action' | 'strategy' | 'resource' | 'risk';
  /** Target. */
  target: string;
  /** Preference strength [-1,1]. */
  strength: number;
  /** Confidence. */
  confidence: number;
  /** Origin. */
  origin: 'innate' | 'learned' | 'inferred' | 'explicit';
}

/** Goal model. */
export interface GoalModel {
  /** Goal ID. */
  id: string;
  /** Goal description. */
  description: string;
  /** Priority [0,1]. */
  priority: number;
  /** Progress [0,1]. */
  progress: number;
  /** Sub-goals. */
  subGoals: GoalModel[];
  /** Status. */
  status: 'active' | 'paused' | 'completed' | 'abandoned';
  /** Dependencies. */
  dependencies: string[];
}

/** Limitation acknowledgment. */
export interface Limitation {
  /** Limitation type. */
  type: 'knowledge' | 'capability' | 'resource' | 'architectural' | 'safety';
  /** Description. */
  description: string;
  /** Severity [0,1]. */
  severity: number;
  /** Workarounds. */
  workarounds: string[];
  /** Impact assessment. */
  impact: string;
}

/** Historical episode. */
export interface Episode {
  /** Episode ID. */
  id: string;
  /** Type. */
  type: 'task' | 'interaction' | 'learning' | 'repair' | 'evaluation';
  /** Summary. */
  summary: string;
  /** Outcome. */
  outcome: 'success' | 'failure' | 'partial' | 'inconclusive';
  /** Key lessons. */
  lessons: string[];
  /** Timestamp. */
  timestamp: number;
  /** Duration (ms). */
  durationMs: number;
  /** Related goals. */
  goals: string[];
}

/** Complete self-model. */
export interface SelfModel {
  /** Capabilities. */
  capabilities: CapabilityAssessment[];
  /** Knowledge. */
  knowledge: KnowledgeState[];
  /** Performance. */
  performance: PerformanceProfile;
  /** Preferences. */
  preferences: PreferenceModel[];
  /** Goals. */
  goals: GoalModel[];
  /** Limitations. */
  limitations: Limitation[];
  /** History. */
  history: Episode[];
  /** Meta-confidence. */
  metaConfidence: number;
  /** Last updated. */
  lastUpdated: number;
}

/** Self-model configuration. */
export interface SelfModelConfig {
  /** Max history episodes. */
  maxHistory: number;
  /** Update interval (iterations). */
  updateInterval: number;
  /** Confidence decay rate. */
  confidenceDecay: number;
  /** Enable automatic updates. */
  autoUpdate: boolean;
}

/** Default self-model config. */
export const defaultSelfModelConfig: SelfModelConfig = {
  maxHistory: 1000,
  updateInterval: 10,
  confidenceDecay: 0.99,
  autoUpdate: true,
};

/** Self-model manager. */
