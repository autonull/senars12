/**
 * Judge Types — interfaces for learned judgment models.
 */

import type { JudgmentCalibration, JudgmentCandidate, JudgmentContext } from './types';

/** Judge training example. */
export interface JudgeTrainingExample {
  /** The situation. */
  situation: string;
  /** The candidate. */
  candidate: JudgmentCandidate;
  /** The context. */
  context: JudgmentContext;
  /** Whether the judgment was correct (ground truth). */
  correct: boolean;
  /** Outcome score (0-1). */
  outcomeScore: number;
}

/** Judge features extracted from candidate + context. */
export interface JudgeFeatures {
  /** Candidate confidence. */
  candidateConfidence: number;
  /** Number of evidence pieces. */
  evidenceCount: number;
  /** Average evidence strength. */
  avgEvidenceStrength: number;
  /** Source faculty encoded. */
  sourceFaculty: number;
  /** Goal alignment (0-1). */
  goalAlignment: number;
  /** Belief support (0-1). */
  beliefSupport: number;
  /** Urgency. */
  urgency: number;
  /** Risk tolerance. */
  riskTolerance: number;
  /** Budget fraction used. */
  budgetFraction: number;
  /** Number of competing candidates. */
  numCandidates: number;
  /** Stage reached. */
  stageReached: number;
}

/** Judge model interface. */
export interface JudgeModel {
  /** Predict score for features. */
  predict(features: JudgeFeatures): number;
  /** Train on examples. */
  train(examples: JudgeTrainingExample[]): Promise<void>;
  /** Save model. */
  save(): Promise<void>;
  /** Load model. */
  load(): Promise<void>;
  /** Get model info. */
  getInfo(): JudgeModelInfo;
  /** Extract features from candidate and context. */
  extractFeatures(
    candidate: JudgmentCandidate,
    context: JudgmentContext,
    numCandidates: number
  ): JudgeFeatures;
}

/** Judge model info. */
export interface JudgeModelInfo {
  type: string;
  version: string;
  trainingExamples: number;
  lastTrained: number;
  metrics?: JudgeMetrics;
}

/** Judge metrics. */
export interface JudgeMetrics {
  accuracy: number;
  auc: number;
  calibrationError: number;
  brierScore: number;
}

