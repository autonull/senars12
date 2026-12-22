/**
 * Judge Ensemble — weighted combination of judge models.
 */

import { flooredRatio } from '@senars/util/numeric';
import type { JudgmentCandidate, JudgmentContext } from './types';
import type { TelemetryCollector } from './telemetry';
import { LogisticJudge } from './logistic-judge';
import type { JudgeFeatures, JudgeModel, JudgeModelInfo, JudgeTrainingExample } from './judge-types';


/** Judge ensemble for better predictions. */
export class JudgeEnsemble implements JudgeModel {
  private models: JudgeModel[] = [];
  private weights: number[] = [];

  /** Add a model to the ensemble. */
  addModel(model: JudgeModel, weight = 1.0): void {
    this.models.push(model);
    this.weights.push(weight);
  }

  /** Predict using weighted average. */
  predict(features: JudgeFeatures): number {
    if (this.models.length === 0) return 0.5;

    let sum = 0;
    let weightSum = 0;

    for (let i = 0; i < this.models.length; i++) {
      const pred = this.models[i]!.predict(features);
      const w = this.weights[i]!;
      sum += pred * w;
      weightSum += w;
    }

    return weightSum > 0 ? sum / weightSum : 0.5;
  }

  /** Train all models. */
  async train(examples: JudgeTrainingExample[]): Promise<void> {
    await Promise.all(this.models.map((m) => m.train(examples)));
  }

  /** Save all models. */
  async save(): Promise<void> {
    await Promise.all(this.models.map((m) => m.save()));
  }

  /** Load all models. */
  async load(): Promise<void> {
    await Promise.all(this.models.map((m) => m.load()));
  }

  /** Get ensemble info. */
  getInfo(): JudgeModelInfo {
    return {
      type: 'ensemble',
      version: '1.0.0',
      trainingExamples: this.models[0]?.getInfo().trainingExamples ?? 0,
      lastTrained: Math.max(...this.models.map((m) => m.getInfo().lastTrained)),
    };
  }

  /** Extract features from candidate and context (delegates to first model). */
  extractFeatures(
    candidate: JudgmentCandidate,
    context: JudgmentContext,
    numCandidates: number
  ): JudgeFeatures {
    if (this.models.length === 0) {
      // Return default features
      return {
        candidateConfidence: candidate.confidence,
        evidenceCount: candidate.evidence.length,
        avgEvidenceStrength:
          candidate.evidence.reduce((sum, e) => sum + e.strength, 0) *
          flooredRatio(1, candidate.evidence.length),
        sourceFaculty: -1,
        goalAlignment: 0,
        beliefSupport: 0,
        urgency: context.urgency ?? 0.5,
        riskTolerance: context.riskTolerance ?? 0.5,
        budgetFraction: context.budget > 0 ? 0.5 : 0,
        numCandidates,
        stageReached: 0,
      };
    }
    return this.models[0]!.extractFeatures(candidate, context, numCandidates);
  }
}


/** Create an isolated judge ensemble (deterministic when `rng`/`now` are supplied). */
export function createJudge(
  options: { rng?: () => number; now?: () => number; telemetry?: TelemetryCollector } = {}
): JudgeEnsemble {
  const ensemble = new JudgeEnsemble();
  ensemble.addModel(new LogisticJudge(options), 1.0);
  return ensemble;
}

/** Create a default judge ensemble. */
export function createDefaultJudge(): JudgeEnsemble {
  return createJudge();
}

/** Global judge instance (convenience; prefer {@link createJudge}). */
export const learnedJudge = createDefaultJudge();
