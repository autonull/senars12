/**
 * Judgment Telemetry Collector — manages sinks and emits events.
 */

import { createDefaultIDGenerator, createWallClock, type Clock, type IDGenerator } from '@senars/kernel/env';
import type { CalibrationResult } from './calibration-types';
import type { JudgmentCandidate, JudgmentContext, JudgmentResult, JudgmentStage } from './types';
import type { AnyTelemetryEvent } from './telemetry-events';
import type { TelemetrySink } from './telemetry-sinks';
import { ConsoleTelemetrySink } from './telemetry-sinks';

/** Telemetry collector — manages sinks and emits events. */
export class TelemetryCollector {
  private sinks: TelemetrySink[] = [];
  private correlationId: string;
  private enabled = true;
  private readonly clock: Clock;
  private readonly ids: IDGenerator;

  constructor(correlationId?: string, options: { clock?: Clock; ids?: IDGenerator } = {}) {
    this.clock = options.clock ?? createWallClock();
    this.ids = options.ids ?? createDefaultIDGenerator();
    this.correlationId = correlationId ?? this.ids.uuid();
  }

  /** Add a sink. */
  addSink(sink: TelemetrySink): void {
    this.sinks.push(sink);
  }

  /** Remove a sink. */
  removeSink(sink: TelemetrySink): void {
    const idx = this.sinks.indexOf(sink);
    if (idx >= 0) this.sinks.splice(idx, 1);
  }

  /** Enable/disable telemetry. */
  setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /** Emit an event. */
  async emit(
    event: Omit<AnyTelemetryEvent, 'timestamp' | 'eventId' | 'correlationId'>
  ): Promise<void> {
    if (!this.enabled) return;

    const fullEvent = {
      ...event,
      timestamp: this.clock.now(),
      eventId: this.ids.uuid(),
      correlationId: this.correlationId,
    } as AnyTelemetryEvent;

    await Promise.all(this.sinks.map((s) => s.write(fullEvent).catch(console.error)));
  }

  /** Convenience methods for each event type. */
  async judgmentStart(context: JudgmentContext): Promise<void> {
    await this.emit({
      type: 'judgment.start',
      payload: {
        situation: context.situation.toString(),
        numGoals: context.goals.length,
        numBeliefs: context.beliefs.length,
        budget: context.budget,
        urgency: context.urgency ?? 0.5,
        riskTolerance: context.riskTolerance ?? 0.5,
      },
    });
  }

  async judgmentStage(
    stage: JudgmentStage,
    inputCandidates: number,
    outputCandidates: number,
    durationMs: number,
    error?: string
  ): Promise<void> {
    await this.emit({
      type: 'judgment.stage',
      payload: { stage, inputCandidates, outputCandidates, durationMs, error },
    });
  }

  async candidate(candidate: JudgmentCandidate, stage: JudgmentStage): Promise<void> {
    await this.emit({
      type: 'judgment.candidate',
      payload: {
        candidateId: candidate.id,
        sourceFaculty: candidate.sourceFaculty,
        confidence: candidate.confidence,
        evidenceCount: candidate.evidence.length,
        stage,
      },
    });
  }

  async selected(
    candidate: JudgmentCandidate,
    rank: number,
    totalCandidates: number
  ): Promise<void> {
    await this.emit({
      type: 'judgment.selected',
      payload: {
        candidateId: candidate.id,
        confidence: candidate.confidence,
        sourceFaculty: candidate.sourceFaculty,
        rank,
        totalCandidates,
      },
    });
  }

  async calibrated(
    candidateId: string,
    preConfidence: number,
    postConfidence: number,
    method: string,
    factor: number
  ): Promise<void> {
    await this.emit({
      type: 'judgment.calibrated',
      payload: { candidateId, preConfidence, postConfidence, method, factor },
    });
  }

  async fallback(reason: string, fallbackCandidateId?: string): Promise<void> {
    await this.emit({
      type: 'judgment.fallback',
      payload: { reason, fallbackCandidateId },
    });
  }

  async complete(result: JudgmentResult): Promise<void> {
    await this.emit({
      type: 'judgment.complete',
      payload: {
        selected: result.selected !== null,
        finalConfidence: result.confidence,
        totalCandidates: result.candidates.length,
        totalDurationMs: Object.values(result.timings).reduce((a, b) => a + b, 0),
        fallbackUsed: result.fallbackUsed,
        timings: result.timings,
      },
    });
  }

  async outcome(
    candidateId: string,
    predictedConfidence: number,
    actualOutcome: number,
    outcomeScore: number
  ): Promise<void> {
    await this.emit({
      type: 'judgment.outcome',
      payload: { candidateId, predictedConfidence, actualOutcome, outcomeScore },
    });
  }

  async calibrationUpdate(
    method: string,
    params: Record<string, number>,
    ece: number,
    mce: number,
    dataPoints: number
  ): Promise<void> {
    await this.emit({
      type: 'calibration.update',
      payload: { method, ...params, ece, mce, dataPoints },
    });
  }

  async demotion(ece: number, threshold: number, demotionFactor: number): Promise<void> {
    await this.emit({
      type: 'demotion.triggered',
      payload: { ece, threshold, demotionFactor },
    });
  }

  async judgeWeightChange(
    modelType: string,
    weightDelta: number,
    trainingExamples: number,
    epoch: number,
    loss: number
  ): Promise<void> {
    await this.emit({
      type: 'judge.weight-change',
      payload: { modelType, weightDelta, trainingExamples, epoch, loss },
    });
  }

  async judgeModelTrained(
    modelType: string,
    version: string,
    trainingExamples: number,
    lastTrained: number,
    metrics?: { accuracy: number; auc: number; calibrationError: number; brierScore: number }
  ): Promise<void> {
    await this.emit({
      type: 'judge.model-trained',
      payload: { modelType, version, trainingExamples, lastTrained, metrics },
    });
  }

  async judgeDemoted(judgeType: string, ece: number, cycle: number): Promise<void> {
    await this.emit({
      type: 'judge.weight-change',
      payload: {
        modelType: judgeType,
        weightDelta: ece,
        trainingExamples: 0,
        epoch: cycle,
        loss: ece,
      },
    });
  }

  async parityEvaluated(
    path: string,
    status: { brierScore: number; ece: number; parityAchieved: boolean }
  ): Promise<void> {
    await this.emit({
      type: 'judgment.complete',
      payload: {
        selected: status.parityAchieved,
        finalConfidence: 1 - status.brierScore,
        totalCandidates: 1,
        totalDurationMs: 0,
        fallbackUsed: !status.parityAchieved,
        timings: {
          candidates: 0,
          symbolic_veto: 0,
          evidence_support: 0,
          lm_rubric: 0,
          learned_judge: 0,
          calibrate: 0,
        },
      },
    });
  }

  async consolidationComplete(pathsConsolidated: number): Promise<void> {
    await this.emit({
      type: 'judgment.complete',
      payload: {
        selected: true,
        finalConfidence: 1,
        totalCandidates: pathsConsolidated,
        totalDurationMs: 0,
        fallbackUsed: false,
        timings: {
          candidates: 0,
          symbolic_veto: 0,
          evidence_support: 0,
          lm_rubric: 0,
          learned_judge: 0,
          calibrate: 0,
        },
      },
    });
  }

  /** Flush all sinks. */
  async flush(): Promise<void> {
    await Promise.all(this.sinks.map((s) => s.flush()));
  }

  /** Close all sinks. */
  async close(): Promise<void> {
    await Promise.all(this.sinks.map((s) => s.close()));
  }
}

/** Create a telemetry collector with default sinks. */
export function createTelemetryCollector(correlationId?: string): TelemetryCollector {
  const collector = new TelemetryCollector(correlationId);
  collector.addSink(new ConsoleTelemetrySink());
  return collector;
}

/** Global telemetry collector. */
export const telemetryCollector = createTelemetryCollector();
