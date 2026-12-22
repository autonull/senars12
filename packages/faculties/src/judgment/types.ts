/**
 * Judgment Cascade Types — All interfaces and type definitions.
 *
 * Shared types for the System One judgment pipeline.
 */

import type { Term } from '@senars/terms/kernel-terms';
import type { Task } from '@senars/kernel/types';
import type { LMOracleService } from '@senars/oracles/lm';

/** Judgment stages (hard floor cascade). */
export const JUDGMENT_STAGES = [
  'candidates',
  'symbolic_veto',
  'evidence_support',
  'lm_rubric',
  'learned_judge',
  'calibrate',
] as const;

export type JudgmentStage = (typeof JUDGMENT_STAGES)[number];

/** Judgment candidate. */
export interface JudgmentCandidate {
  id: string;
  proposal: Term | Task | string;
  sourceFaculty: string;
  confidence: number;
  evidence: JudgmentEvidence[];
  stageReached: JudgmentStage;
  metadata?: Record<string, unknown>;
  /** Symbolic veto flags. */
  vetoed?: boolean;
  vetoReason?: string;
  /** Evidence support score. */
  evidenceSupport?: number;
  /** LM rubric scores. */
  rubricScores?: Record<string, number>;
  rubricOverall?: number;
  /** Learned judge score. */
  learnedScore?: number;
}

/** Judgment evidence. */
export interface JudgmentEvidence {
  source:
    | 'faculty'
    | 'oracle'
    | 'memory'
    | 'rule'
    | 'observation'
    | 'symbolic'
    | 'rubric'
    | 'learned';
  description: string;
  strength: number;
  producer?: string;
  oracleCallId?: string;
}

/** Judgment context. */
export interface JudgmentContext {
  situation: Term | Task | string;
  goals: Task[];
  beliefs: Task[];
  budget: number;
  rubricCriteria?: Array<{ name: string; description: string; weight: number }>;
  /** Urgency of the judgment (0-1). */
  urgency?: number;
  /** Risk tolerance (0-1). */
  riskTolerance?: number;
}

/** Judgment result. */
export interface JudgmentResult {
  selected: JudgmentCandidate | null;
  candidates: JudgmentCandidate[];
  confidence: number;
  calibration: JudgmentCalibration;
  timings: Record<JudgmentStage, number>;
  fallbackUsed: boolean;
  decisionStage: JudgmentStage;
}

/** Calibration result. */
export interface JudgmentCalibration {
  applied: boolean;
  factor: number;
  preConfidence: number;
  postConfidence: number;
  method: string;
  judgeECE: Record<string, { ece: number; samples: number }>;
}

/** Veto rule interface (hard floor, never learned). */
export interface VetoRule {
  name: string;
  priority: number;
  check: (candidate: JudgmentCandidate, context: JudgmentContext) => {
    vetoed: boolean;
    reason: string;
  };
}

/** Stage function type. */
export type StageFunction = (
  candidates: JudgmentCandidate[],
  context: JudgmentContext
) => Promise<JudgmentCandidate[]>;

/** Judgment cascade configuration. */
export interface JudgmentCascadeConfig {
  /** Maximum candidates to keep per stage. */
  maxCandidates?: number;
  /** Per-stage timeout (ms). */
  stageTimeoutMs?: number;
  /** Enable calibration. */
  enableCalibration?: boolean;
  /** Calibration method. */
  calibrationMethod?: 'isotonic' | 'platt';
  /** Veto rules (hard floor). */
  vetoRules?: VetoRule[];
  /** Fallback judgment if all candidates vetoed. */
  fallbackJudgment?: JudgmentCandidate;
  /** LM service for rubric judge. */
  lmService?: LMOracleService;
  /** Pin store for LM oracle. */
  lmPinStore?: any;
  /** Calibrators for rubric/learned judges. */
  calibrators?: Map<string, any>;
  /** Distillation dataset for rubric labels. */
  distillationDataset?: any;
  /** Drift demotion config. */
  driftDemotion?: {
    eceThreshold: number;
    consecutiveCycles: number;
    cooldownCycles: number;
  };
}

/** Faculty result specification for candidate extraction. */
export interface FacultyResultSpec {
  key: string;
  describe: string;
  proposalOf: (item: Record<string, any>) => any;
  confidenceOf: (item: Record<string, any>) => number;
}
