/** Selection contracts — strategy vocabulary, contexts, and candidate shapes. */

import type { Term } from '@senars/terms/kernel-terms';
import type { Truth } from '@senars/kernel/truth';
import type { Task } from '@senars/kernel/types';
import type { FacultyOutput } from '@senars/faculties/specs';
import type { Clock, RNG } from '@senars/kernel/env';

/** Selection strategies. */
export const SELECTION_STRATEGIES = [
  'utility',
  'voi',
  'epsilon_greedy',
  'thompson',
  'ucb',
  'softmax',
  'priority',
] as const;

export type SelectionStrategy = (typeof SELECTION_STRATEGIES)[number];

/** Selection context. */
export interface SelectionContext {
  /** Available actions/candidates. */
  candidates: SelectionCandidate[];
  /** Current beliefs. */
  beliefs: Task[];
  /** Current goals. */
  goals: Task[];
  /** Available budget. */
  budget: number;
  /** Urgency (0-1). */
  urgency: number;
  /** Risk tolerance (0-1). */
  riskTolerance: number;
  /** Iteration number. */
  iteration: number;
  /** Previous selections. */
  history: SelectionRecord[];
  /** Metadata. */
  metadata?: Record<string, unknown>;
}

/** Selection candidate. */
export interface SelectionCandidate {
  /** Unique ID. */
  id: string;
  /** The proposed action/task. */
  action: Task;
  /** Expected utility. */
  utility: number;
  /** Value of Information. */
  voi: number;
  /** Confidence in estimates. */
  confidence: number;
  /** Source faculty. */
  sourceFaculty: string;
  /** Evidence. */
  evidence: SelectionEvidence[];
  /** Cost estimate. */
  cost: number;
  /** Risk estimate. */
  risk: number;
  /** Priority. */
  priority: number;
}

/** Selection evidence. */
export interface SelectionEvidence {
  /** Source. */
  source: 'faculty' | 'oracle' | 'memory' | 'rule';
  /** Description. */
  description: string;
  /** Strength. */
  strength: number;
}

/** Selection record for history. */
export interface SelectionRecord {
  /** Iteration. */
  iteration: number;
  /** Selected candidate ID. */
  candidateId: string;
  /** Strategy used. */
  strategy: SelectionStrategy;
  /** Actual outcome. */
  outcome?: SelectionOutcome;
}

/** Selection outcome. */
export interface SelectionOutcome {
  /** Success. */
  success: boolean;
  /** Actual utility achieved. */
  actualUtility: number;
  /** Actual cost. */
  actualCost: number;
  /** Reward. */
  reward: number;
}

/** Selection result. */
export interface SelectionResult {
  /** Selected candidate. */
  selected: SelectionCandidate | null;
  /** All candidates with scores. */
  scored: ScoredCandidate[];
  /** Strategy used. */
  strategy: SelectionStrategy;
  /** Selection metadata. */
  metadata: SelectionMetadata;
}

/** Scored candidate. */
export interface ScoredCandidate {
  candidate: SelectionCandidate;
  score: number;
  rank: number;
}

/** Selection metadata. */
export interface SelectionMetadata {
  /** Number of candidates considered. */
  candidatesConsidered: number;
  /** Time taken (ms). */
  durationMs: number;
  /** Whether exploration was used. */
  explored: boolean;
  /** Temperature/epsilon used. */
  explorationParam: number;
}

/** Selector configuration. */
export interface SelectorConfig {
  /** Default strategy. */
  defaultStrategy: SelectionStrategy;
  /** Strategy weights for ensemble. */
  strategyWeights?: Record<SelectionStrategy, number>;
  /** Epsilon for epsilon-greedy. */
  epsilon?: number;
  /** Temperature for softmax. */
  temperature?: number;
  /** Exploration decay. */
  explorationDecay?: number;
  /** Minimum exploration. */
  minExploration?: number;
}

/** Default selector configuration. */
export const defaultSelectorConfig: SelectorConfig = {
  defaultStrategy: 'utility',
  strategyWeights: {
    utility: 0.3,
    voi: 0.2,
    epsilon_greedy: 0.15,
    thompson: 0.1,
    ucb: 0.1,
    softmax: 0.1,
    priority: 0.05,
  },
  epsilon: 0.1,
  temperature: 1.0,
  explorationDecay: 0.999,
  minExploration: 0.01,
};

/** Action selector. */
