/**
 * Judgment Cascade — the System One judgment pipeline.
 *
 * A staged pipeline with hard floor:
 *   1. Symbolic veto (never learned) — hard rules that cannot be overridden
 *   2. Evidence support — symbolic evidence from NAL/faculties
 *   3. LM rubric judge (async, cached) — learned rubric evaluation
 *   4. Learned logistic judge — calibrated learned model
 *   5. Calibration — isotonic/Platt calibration with drift demotion
 *
 * Every weight change is an event with before/after and triggering episodes;
 * per-judge ECE; drifting judge auto-demoted with an event; learned calibration
 * replaces hardcoded Platt constants.
 */

import { SenarsError } from '@senars/errors/senars-error';
import {
  type Clock,
  createDefaultIDGenerator,
  createWallClock,
  type IDGenerator,
} from '@senars/kernel/env';
import { Truth, Truth as TruthOps } from '@senars/kernel/truth';
import type { IsotonicCalibrator } from '@senars/lm/system-one/calibration';
import type { JudgmentDataset } from '@senars/lm/system-one/distill';
import { createLMGenerateObjectOracle } from '@senars/oracles/lm';
import type { OraclePinStore } from '@senars/oracles/pins';
import { TermOp, findSubterms } from '@senars/terms/kernel-terms/intern';
import { withTimeout as utilWithTimeout } from '@senars/util/async';
import { mapToRecord } from '@senars/util/collections';
import { errMsg } from '@senars/util/error';
import { createLogger } from '@senars/util/logger';
import { clamp01, flooredRatio, sigmoid } from '@senars/util/numeric';
import { z } from 'zod';
import { facultyEngine } from '../engine';
import type { FacultyInput, FacultyOutput } from '../specs';
import { type CalibrationManager, createCalibrationManager } from './calibration';
import { createTelemetryCollector, type TelemetryCollector } from './telemetry';

import type {
  JudgmentCandidate,
  JudgmentContext,
  JudgmentResult,
  JudgmentCalibration,
  JudgmentStage,
  JudgmentCascadeConfig,
  VetoRule,
  StageFunction,
} from './types';
import { defaultJudgmentCascadeConfig, FACULTY_RESULT_SPECS, BUILTIN_VETO_RULES } from './config';
import {
  generateCandidates,
  extractCandidates,
  toCandidate,
  symbolicVeto,
  evidenceSupport,
  alignsWith,
  supports,
  lmRubricJudge,
  buildRubricPrompt,
  buildRubricSchema,
  learnedJudgeStage,
  calibrateStage,
  termContains,
  proposalTerm,
  withTimeout,
} from './stages';

const logger = createLogger({ scope: 'faculties:judgment:cascade' });

/** Judgment cascade with hard floor. */
export class JudgmentCascade {
  private config: JudgmentCascadeConfig;
  private stages = new Map<JudgmentStage, StageFunction>();
  private stats = {
    totalJudgments: 0,
    fallbackJudgments: 0,
    avgCandidates: 0,
    avgDurationMs: 0,
    byStage: new Map<JudgmentStage, { calls: number; avgDurationMs: number }>(),
    vetoedCount: 0,
    lmRubricCalls: 0,
    learnedJudgeCalls: 0,
    judgeDemotions: 0,
  };
  private readonly clock: Clock;
  private readonly ids: IDGenerator;
  private readonly calibrationManager: CalibrationManager;
  private readonly telemetry?: TelemetryCollector;

  private lmRubricOracle: ReturnType<typeof createLMGenerateObjectOracle> | null = null;
  private learnedJudge: ReturnType<typeof import('./judge').createJudge> | null = null;
  private calibrators: Map<string, IsotonicCalibrator> = new Map();
  private distillationDataset?: JudgmentDataset;

  /** Per-judge ECE tracking. */
  private judgeECE = new Map<string, { ece: number; samples: number }>();
  private judgeDriftCycles = new Map<string, number>();
  private judgeDemoted = new Map<string, boolean>();
  private lastDemotionCycle = new Map<string, number>();
  private cycleNumber = 0;

  constructor(
    config: JudgmentCascadeConfig = {},
    options: {
      clock?: Clock;
      ids?: IDGenerator;
      calibrationManager?: CalibrationManager;
      telemetry?: TelemetryCollector;
    } = {}
  ) {
    this.config = { ...defaultJudgmentCascadeConfig, ...config };
    this.clock = options.clock ?? createWallClock();
    this.ids = options.ids ?? createDefaultIDGenerator();
    this.calibrationManager =
      options.calibrationManager ??
      createCalibrationManager({ method: this.config.calibrationMethod });
    this.telemetry = options.telemetry;

    // Initialize LM rubric oracle if LM service provided
    if (this.config.lmService) {
      this.lmRubricOracle = createLMGenerateObjectOracle(this.config.lmService, {
        provider: this.config.lmService.provider ?? 'lm-rubric',
        version: this.config.lmService.model,
        budgetResource: 'llmCalls',
      });
      if (this.config.lmPinStore) {
        this.lmRubricOracle.setPinStore(this.config.lmPinStore);
      }
    }

    // Learned judge initialized lazily on first use
    this.learnedJudge = null;

    // Load calibrators if provided
    if (this.config.calibrators) {
      this.calibrators = this.config.calibrators;
    }

    this.distillationDataset = this.config.distillationDataset;

    this.registerDefaultStages();
  }

  /** Register default cascade stages (hard floor). */
  private registerDefaultStages(): void {
    this.registerStage('candidates', (c, ctx) =>
      generateCandidates(c, ctx, this.config, this.ids, this.calibrationManager, this.telemetry,
        this.lmRubricOracle, this.learnedJudge, this.calibrators, this.distillationDataset,
        this.judgeECE, this.judgeDriftCycles, this.judgeDemoted, this.lastDemotionCycle,
        this.cycleNumber, this.stats)
    );
    this.registerStage('symbolic_veto', (c, ctx) => symbolicVeto(c, ctx, this.config.vetoRules ?? BUILTIN_VETO_RULES));
    this.registerStage('evidence_support', (c, ctx) => evidenceSupport(c, ctx, termContains, proposalTerm));
    this.registerStage('lm_rubric', (c, ctx) =>
      lmRubricJudge(c, ctx, this.lmRubricOracle, this.distillationDataset, this.ids, this.stats)
    );
    this.registerStage('learned_judge', (c, ctx) => learnedJudgeStage(c, ctx, this.learnedJudge));
    this.registerStage('calibrate', calibrateStage);
  }

  /** Register a custom stage function. */
  registerStage(stage: JudgmentStage, fn: StageFunction): void {
    this.stages.set(stage, fn);
  }

  /** Run the full judgment cascade. */
  async judge(context: JudgmentContext): Promise<JudgmentResult> {
    this.cycleNumber++;
    const startTs = this.clock.now();
    this.stats.totalJudgments++;

    if (this.telemetry) {
      await this.telemetry.judgmentStart(context);
    }

    let candidates: JudgmentCandidate[] = [];
    const timings: Record<JudgmentStage, number> = {} as Record<JudgmentStage, number>;
    let fallbackUsed = false;
    let decisionStage: JudgmentStage = 'candidates';

    for (const stage of ['candidates', 'symbolic_veto', 'evidence_support', 'lm_rubric', 'learned_judge', 'calibrate'] as JudgmentStage[]) {
      const stageStart = this.clock.now();
      const stageFn = this.stages.get(stage);

      if (!stageFn) {
        timings[stage] = 0;
        continue;
      }

      try {
        const inputCount = candidates.length;
        candidates = await withTimeout(
          stageFn(candidates, context),
          this.config.stageTimeoutMs ?? 5000
        );
        timings[stage] = this.clock.now() - stageStart;

        if (this.telemetry) {
          await this.telemetry.judgmentStage(stage, inputCount, candidates.length, timings[stage]);
        }

        if (this.telemetry && stage === 'candidates') {
          for (const candidate of candidates) {
            await this.telemetry.candidate(candidate, stage);
          }
        }

        const stageStats = this.stats.byStage.get(stage) ?? { calls: 0, avgDurationMs: 0 };
        stageStats.calls++;
        stageStats.avgDurationMs =
          (stageStats.avgDurationMs * (stageStats.calls - 1) + timings[stage]) / stageStats.calls;
        this.stats.byStage.set(stage, stageStats);

        // Early exit if all candidates vetoed
        if (stage === 'symbolic_veto' && candidates.every((c) => c.vetoed)) {
          decisionStage = 'symbolic_veto';
          break;
        }

        decisionStage = stage;
      } catch (error) {
        timings[stage] = this.clock.now() - stageStart;
        if (this.telemetry) {
          await this.telemetry.judgmentStage(
            stage,
            candidates.length,
            candidates.length,
            timings[stage],
            String(error)
          );
        }
        logger.warn(`Judgment stage ${stage} failed:`, { error: errMsg(error) });
      }
    }

    // Select final candidate from non-vetoed, highest confidence
    let selected: JudgmentCandidate | null = null;
    const nonVetoed = candidates.filter((c) => !c.vetoed);
    if (nonVetoed.length > 0) {
      selected = nonVetoed[0]!;
    } else if (candidates.length > 0) {
      // All vetoed - pick least vetoed (shouldn't happen with proper vetoes)
      selected = candidates[0]!;
    }

    if (!selected && this.config.fallbackJudgment) {
      selected = this.config.fallbackJudgment;
      fallbackUsed = true;
      this.stats.fallbackJudgments++;
    }

    if (this.telemetry && selected) {
      await this.telemetry.selected(selected, 1, candidates.length);
    }

    // Final calibration
    let calibration: JudgmentCalibration = {
      applied: false,
      factor: 1.0,
      preConfidence: selected?.confidence ?? 0,
      postConfidence: selected?.confidence ?? 0,
      method: 'none',
      judgeECE: mapToRecord(this.judgeECE),
    };

    if (this.config.enableCalibration && selected) {
      calibration = this.calibrationManager.calibrate(selected.confidence);
      selected.confidence = calibration.postConfidence;

      // Apply per-judge calibration if available
      const rubricCalibrator = this.calibrators.get('rubric');
      const learnedCalibrator = this.calibrators.get('learned');
      if (rubricCalibrator && selected.rubricOverall !== undefined) {
        selected.rubricOverall = rubricCalibrator.calibrate(selected.rubricOverall);
      }
      if (learnedCalibrator && selected.learnedScore !== undefined) {
        selected.learnedScore = learnedCalibrator.calibrate(selected.learnedScore);
      }

      // Check judge drift and demote if needed
      await this.checkJudgeDrift();

      if (this.telemetry) {
        await this.telemetry.calibrated(
          selected.id,
          calibration.preConfidence,
          calibration.postConfidence,
          calibration.method,
          calibration.factor
        );
      }
    }

    const totalDuration = this.clock.now() - startTs;
    this.stats.avgDurationMs =
      (this.stats.avgDurationMs * (this.stats.totalJudgments - 1) + totalDuration) /
      this.stats.totalJudgments;
    this.stats.avgCandidates =
      (this.stats.avgCandidates * (this.stats.totalJudgments - 1) + candidates.length) /
      this.stats.totalJudgments;

    const result: JudgmentResult = {
      selected,
      candidates,
      confidence: selected?.confidence ?? 0,
      calibration,
      timings,
      fallbackUsed,
      decisionStage,
    };

    if (this.telemetry) {
      await this.telemetry.complete(result);
    }

    return result;
  }

  /** Ensure learned judge is initialized. */
  private async ensureLearnedJudge(): Promise<void> {
    if (this.learnedJudge) return;
    const { createJudge } = await import('./judge');
    this.learnedJudge = createJudge({
      rng: () => this.clock.now() / 1000000,
      now: () => this.clock.now(),
      telemetry: this.telemetry,
    });
  }

  /** Check judge drift and demote if needed. */
  private async checkJudgeDrift(): Promise<void> {
    if (!this.config.driftDemotion) return;

    const { eceThreshold, consecutiveCycles, cooldownCycles } = this.config.driftDemotion;

    // Check LM rubric judge ECE
    const rubricCalibrator = this.calibrators.get('rubric');
    if (rubricCalibrator && rubricCalibrator.fitted) {
      const ece = rubricCalibrator.getECE();
      this.updateJudgeECE('lm-rubric', ece);

      if (ece > eceThreshold) {
        this.judgeDriftCycles.set('lm-rubric', (this.judgeDriftCycles.get('lm-rubric') ?? 0) + 1);
      } else {
        this.judgeDriftCycles.set('lm-rubric', 0);
      }

      const driftCycles = this.judgeDriftCycles.get('lm-rubric') ?? 0;
      const lastDemotion = this.lastDemotionCycle.get('lm-rubric') ?? 0;

      if (
        driftCycles >= consecutiveCycles &&
        !this.judgeDemoted.get('lm-rubric') &&
        this.cycleNumber - lastDemotion >= cooldownCycles
      ) {
        this.judgeDemoted.set('lm-rubric', true);
        this.lastDemotionCycle.set('lm-rubric', this.cycleNumber);
        this.stats.judgeDemotions++;

        if (this.telemetry) {
          await this.telemetry.judgeDemoted('lm-rubric', ece, this.cycleNumber);
        }
      }
    }

    // Check learned judge ECE
    const learnedCalibrator = this.calibrators.get('learned');
    if (learnedCalibrator && learnedCalibrator.fitted) {
      const ece = learnedCalibrator.getECE();
      this.updateJudgeECE('learned', ece);

      if (ece > eceThreshold) {
        this.judgeDriftCycles.set('learned', (this.judgeDriftCycles.get('learned') ?? 0) + 1);
      } else {
        this.judgeDriftCycles.set('learned', 0);
      }

      const driftCycles = this.judgeDriftCycles.get('learned') ?? 0;
      const lastDemotion = this.lastDemotionCycle.get('learned') ?? 0;

      if (
        driftCycles >= consecutiveCycles &&
        !this.judgeDemoted.get('learned') &&
        this.cycleNumber - lastDemotion >= cooldownCycles
      ) {
        this.judgeDemoted.set('learned', true);
        this.lastDemotionCycle.set('learned', this.cycleNumber);
        this.stats.judgeDemotions++;

        if (this.telemetry) {
          await this.telemetry.judgeDemoted('learned', ece, this.cycleNumber);
        }
      }
    }
  }

  private updateJudgeECE(judge: string, ece: number): void {
    const current = this.judgeECE.get(judge) ?? { ece: 0, samples: 0 };
    current.ece = (current.ece * current.samples + ece) / (current.samples + 1);
    current.samples++;
    this.judgeECE.set(judge, current);
  }

  /** Record judgment outcome for calibration. */
  async recordOutcome(confidence: number, correct: boolean): Promise<void> {
    await this.calibrationManager.recordOutcome(confidence, correct ? 1 : 0);

    // Also record for learned judge training
    if (this.learnedJudge) {
      // The learned judge would need the full candidate/context for training
      // This is a simplified version - real implementation would track the candidate
    }
  }

  /** Train learned judge on new examples. */
  async trainLearnedJudge(
    examples: Array<{
      candidate: JudgmentCandidate;
      context: JudgmentContext;
      correct: boolean;
      outcomeScore: number;
    }>
  ): Promise<void> {
    if (this.learnedJudge) {
      const trainingExamples = examples.map((ex) => ({
        situation: ex.context.situation.toString(),
        candidate: ex.candidate,
        context: ex.context,
        correct: ex.correct,
        outcomeScore: ex.outcomeScore,
      }));
      await this.learnedJudge.train(trainingExamples);
    }
  }

  /** Get cascade statistics. */
  getStats() {
    return {
      ...this.stats,
      byStage: mapToRecord(this.stats.byStage),
      judgeECE: mapToRecord(this.judgeECE),
      judgeDriftCycles: mapToRecord(this.judgeDriftCycles),
      judgeDemoted: mapToRecord(this.judgeDemoted),
      calibrationDataPoints: this.calibrationManager.getStats().dataPoints,
    };
  }
}

/** Create a judgment cascade. */
export function createJudgmentCascade(
  config?: JudgmentCascadeConfig,
  options?: {
    clock?: Clock;
    ids?: IDGenerator;
    calibrationManager?: CalibrationManager;
    telemetry?: TelemetryCollector;
  }
): JudgmentCascade {
  return new JudgmentCascade(config, options);
}

/** Global judgment cascade instance (non-deterministic; prefer {@link createJudgmentCascade}). */
export const judgmentCascade = createJudgmentCascade();

/** Convenience function to run judgment. */
export async function judge(context: JudgmentContext): Promise<JudgmentResult> {
  return judgmentCascade.judge(context);
}
