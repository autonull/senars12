/**
 * Judgment Telemetry — structured logging for the judgment cascade.
 */

import { promises as fs } from 'fs';
import { join } from 'path';
import { createDefaultIDGenerator, createWallClock, type Clock, type IDGenerator } from '@senars/kernel/env';
import { createLogger } from '@senars/util/logger';
import type { JudgmentCandidate, JudgmentContext, JudgmentResult, JudgmentStage } from './types';

const logger = createLogger({ scope: 'faculties:judgment:telemetry' });

export const TELEMETRY_EVENT_TYPES = [
  'judgment.start',
  'judgment.stage',
  'judgment.candidate',
  'judgment.selected',
  'judgment.calibrated',
  'judgment.fallback',
  'judgment.complete',
  'judgment.outcome',
  'calibration.update',
  'demotion.triggered',
  'judge.weight-change',
  'judge.model-trained',
] as const;

export type TelemetryEventType = (typeof TELEMETRY_EVENT_TYPES)[number];

/** Base telemetry event. */
export interface TelemetryEvent {
  /** Event type. */
  type: TelemetryEventType;
  /** Timestamp in ms. */
  timestamp: number;
  /** Unique event ID. */
  eventId: string;
  /** Correlation ID for tracing. */
  correlationId: string;
}

/** Judgment start event. */
export interface JudgmentStartEvent extends TelemetryEvent {
  type: 'judgment.start';
  payload: {
    situation: string;
    numGoals: number;
    numBeliefs: number;
    budget: number;
    urgency: number;
    riskTolerance: number;
  };
}

/** Judgment stage event. */
export interface JudgmentStageEvent extends TelemetryEvent {
  type: 'judgment.stage';
  payload: {
    stage: JudgmentStage;
    inputCandidates: number;
    outputCandidates: number;
    durationMs: number;
    error?: string;
  };
}

/** Candidate generated event. */
export interface CandidateEvent extends TelemetryEvent {
  type: 'judgment.candidate';
  payload: {
    candidateId: string;
    sourceFaculty: string;
    confidence: number;
    evidenceCount: number;
    stage: JudgmentStage;
  };
}

/** Candidate selected event. */
export interface SelectedEvent extends TelemetryEvent {
  type: 'judgment.selected';
  payload: {
    candidateId: string;
    confidence: number;
    sourceFaculty: string;
    rank: number;
    totalCandidates: number;
  };
}

/** Calibration applied event. */
export interface CalibratedEvent extends TelemetryEvent {
  type: 'judgment.calibrated';
  payload: {
    candidateId: string;
    preConfidence: number;
    postConfidence: number;
    method: string;
    factor: number;
  };
}

/** Fallback used event. */
export interface FallbackEvent extends TelemetryEvent {
  type: 'judgment.fallback';
  payload: {
    reason: string;
    fallbackCandidateId?: string;
  };
}

/** Judgment complete event. */
export interface JudgmentCompleteEvent extends TelemetryEvent {
  type: 'judgment.complete';
  payload: {
    selected: boolean;
    finalConfidence: number;
    totalCandidates: number;
    totalDurationMs: number;
    fallbackUsed: boolean;
    timings: Record<JudgmentStage, number>;
  };
}

/** Outcome recorded event. */
export interface OutcomeEvent extends TelemetryEvent {
  type: 'judgment.outcome';
  payload: {
    candidateId: string;
    predictedConfidence: number;
    actualOutcome: number; // 0 or 1
    outcomeScore: number; // 0-1 continuous
  };
}

/** Calibration update event. */
export interface CalibrationUpdateEvent extends TelemetryEvent {
  type: 'calibration.update';
  payload: {
    method: string;
    temperature?: number;
    ece: number;
    mce: number;
    dataPoints: number;
  };
}

/** Demotion triggered event. */
export interface DemotionEvent extends TelemetryEvent {
  type: 'demotion.triggered';
  payload: {
    ece: number;
    threshold: number;
    demotionFactor: number;
  };
}

/** Judge weight change event. */
export interface JudgeWeightChangeEvent extends TelemetryEvent {
  type: 'judge.weight-change';
  payload: {
    modelType: string;
    weightDelta: number;
    trainingExamples: number;
    epoch: number;
    loss: number;
  };
}

/** Judge model trained event. */
export interface JudgeModelTrainedEvent extends TelemetryEvent {
  type: 'judge.model-trained';
  payload: {
    modelType: string;
    version: string;
    trainingExamples: number;
    lastTrained: number;
    metrics?: {
      accuracy: number;
      auc: number;
      calibrationError: number;
      brierScore: number;
    };
  };
}

/** Union of all telemetry events. */
export type AnyTelemetryEvent =
  | JudgmentStartEvent
  | JudgmentStageEvent
  | CandidateEvent
  | SelectedEvent
  | CalibratedEvent
  | FallbackEvent
  | JudgmentCompleteEvent
  | OutcomeEvent
  | CalibrationUpdateEvent
  | DemotionEvent
  | JudgeWeightChangeEvent
  | JudgeModelTrainedEvent;

