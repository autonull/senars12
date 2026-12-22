/**
 * Logistic Judge — a simple logistic regression judgment model.
 */

import { flooredRatio, sigmoid } from '@senars/util/numeric';
import { promises as fs } from 'fs';
import { join } from 'path';
import type { JudgmentCalibration, JudgmentCandidate, JudgmentContext } from './types';
import type { TelemetryCollector } from './telemetry';
import type { JudgeFeatures, JudgeModel, JudgeModelInfo, JudgeTrainingExample } from './judge-types';

/** Simple logistic regression judge. */
export class LogisticJudge implements JudgeModel {
  private weights: number[] = [];
  private bias = 0;
  private featureNames: string[] = [];
  private version = '1.0.0';
  private trainingExamples = 0;
  private lastTrained = 0;
  private readonly rng: () => number;
  private readonly now: () => number;
  private readonly telemetry?: TelemetryCollector;

  constructor(
    options: { rng?: () => number; now?: () => number; telemetry?: TelemetryCollector } = {}
  ) {
    this.rng = options.rng ?? (() => Math.random());
    this.now = options.now ?? (() => Date.now());
    this.telemetry = options.telemetry;
  }

  /** Extract features from candidate and context. */
  extractFeatures(
    candidate: JudgmentCandidate,
    context: JudgmentContext,
    numCandidates: number
  ): JudgeFeatures {
    const evidenceStrength =
      candidate.evidence.reduce((sum, e) => sum + e.strength, 0) *
      flooredRatio(1, candidate.evidence.length);

    // Encode faculty
    const facultyMap: Record<string, number> = {
      abduction: 0,
      inference: 1,
      analogy: 2,
      induction: 3,
      planning: 4,
      evaluation: 5,
      communication: 6,
      governance: 7,
      grounding: 8,
      goal: 9,
    };

    return {
      candidateConfidence: candidate.confidence,
      evidenceCount: candidate.evidence.length,
      avgEvidenceStrength: evidenceStrength,
      sourceFaculty: facultyMap[candidate.sourceFaculty] ?? -1,
      goalAlignment: this.computeGoalAlignment(candidate, context),
      beliefSupport: this.computeBeliefSupport(candidate, context),
      urgency: context.urgency ?? 0.5,
      riskTolerance: context.riskTolerance ?? 0.5,
      budgetFraction: context.budget > 0 ? 0.5 : 0, // Simplified
      numCandidates,
      stageReached: ['candidates', 'filter', 'score', 'select', 'calibrate'].indexOf(
        candidate.stageReached
      ),
    };
  }

  /** Compute goal alignment. */
  private computeGoalAlignment(candidate: JudgmentCandidate, context: JudgmentContext): number {
    if (context.goals.length === 0) return 0.5;
    let maxAlign = 0;
    const propStr = candidate.proposal.toString();
    for (const goal of context.goals) {
      const goalStr = goal.term.toString();
      if (propStr.includes(goalStr) || goalStr.includes(propStr)) {
        maxAlign = Math.max(maxAlign, 1.0);
      } else if (propStr.length > 0 && goalStr.length > 0) {
        // Simple string similarity
        const common = this.commonSubstring(propStr, goalStr);
        maxAlign = Math.max(maxAlign, common / Math.max(propStr.length, goalStr.length));
      }
    }
    return maxAlign;
  }

  /** Compute belief support. */
  private computeBeliefSupport(candidate: JudgmentCandidate, context: JudgmentContext): number {
    if (context.beliefs.length === 0) return 0.5;
    let maxSupport = 0;
    const propStr = candidate.proposal.toString();
    for (const belief of context.beliefs) {
      const beliefStr = belief.term.toString();
      if (propStr.includes(beliefStr) || beliefStr.includes(propStr)) {
        maxSupport = Math.max(maxSupport, 1.0);
      } else if (propStr.length > 0 && beliefStr.length > 0) {
        const common = this.commonSubstring(propStr, beliefStr);
        maxSupport = Math.max(maxSupport, common / Math.max(propStr.length, beliefStr.length));
      }
    }
    return maxSupport;
  }

  /** Longest common substring ratio. */
  private commonSubstring(a: string, b: string): number {
    let maxLen = 0;
    for (let i = 0; i < a.length; i++) {
      for (let j = 0; j < b.length; j++) {
        let len = 0;
        while (i + len < a.length && j + len < b.length && a[i + len] === b[j + len]) {
          len++;
        }
        maxLen = Math.max(maxLen, len);
      }
    }
    return maxLen;
  }

  /** Convert features to array. */
  private featuresToArray(features: JudgeFeatures): number[] {
    return [
      features.candidateConfidence,
      features.evidenceCount / 10, // Normalize
      features.avgEvidenceStrength,
      features.sourceFaculty / 10, // Normalize
      features.goalAlignment,
      features.beliefSupport,
      features.urgency,
      features.riskTolerance,
      features.budgetFraction,
      features.numCandidates / 20, // Normalize
      features.stageReached / 5, // Normalize
    ];
  }

  /** Sigmoid function. */
  private sigmoid(x: number): number {
    return sigmoid(x);
  }

  /** Predict score. */
  predict(features: JudgeFeatures): number {
    const x = this.featuresToArray(features);
    let sum = this.bias;
    for (let i = 0; i < x.length && i < this.weights.length; i++) {
      sum += x[i]! * this.weights[i]!;
    }
    return this.sigmoid(sum);
  }

  /** Train using gradient descent. */
  async train(examples: JudgeTrainingExample[]): Promise<void> {
    if (examples.length === 0) return;

    const learningRate = 0.01;
    const epochs = 100;
    const numFeatures = 11;

    // Store old weights for delta calculation
    const oldWeights = [...this.weights];
    const oldBias = this.bias;

    // Initialize weights if needed
    if (this.weights.length !== numFeatures) {
      this.weights = new Array(numFeatures).fill(0).map(() => (this.rng() - 0.5) * 0.1);
      this.bias = 0;
    }

    // Prepare training data
    const X: number[][] = [];
    const y: number[] = [];

    for (const ex of examples) {
      const features = this.extractFeatures(ex.candidate, ex.context, 10); // Approximate
      X.push(this.featuresToArray(features));
      y.push(ex.correct ? 1 : 0);
    }

    // Gradient descent
    for (let epoch = 0; epoch < epochs; epoch++) {
      let totalLoss = 0;

      for (let i = 0; i < X.length; i++) {
        const xi = X[i]!;
        const yi = y[i]!;
        const pred = this.predictFromArray(xi);
        const error = pred - yi;
        totalLoss += error * error;

        // Update weights
        for (let j = 0; j < this.weights.length; j++) {
          this.weights[j]! -= learningRate * error * xi[j]!;
        }
        this.bias -= learningRate * error;
      }

      // Emit weight-change telemetry per epoch
      if (this.telemetry) {
        const weightDelta =
          this.weights.reduce((sum, w, idx) => sum + Math.abs(w - (oldWeights[idx] ?? 0)), 0) +
          Math.abs(this.bias - oldBias);
        await this.telemetry.judgeWeightChange(
          'logistic',
          weightDelta,
          examples.length,
          epoch,
          totalLoss
        );
      }

      if (totalLoss < 1e-4) break;
    }

    this.trainingExamples = examples.length;
    this.lastTrained = this.now();

    // Emit model-trained telemetry
    if (this.telemetry) {
      await this.telemetry.judgeModelTrained(
        'logistic',
        this.version,
        this.trainingExamples,
        this.lastTrained,
        undefined // metrics would be computed separately
      );
    }
  }

  /** Predict from feature array. */
  private predictFromArray(x: number[]): number {
    let sum = this.bias;
    for (let i = 0; i < x.length && i < this.weights.length; i++) {
      sum += x[i]! * this.weights[i]!;
    }
    return this.sigmoid(sum);
  }

  /** Save model to storage. */
  async save(): Promise<void> {
    const dir = join(process.cwd(), 'data', 'judge');
    await fs.mkdir(dir, { recursive: true });
    const path = join(dir, 'logistic-judge.json');
    await fs.writeFile(
      path,
      JSON.stringify(
        {
          weights: this.weights,
          bias: this.bias,
          version: this.version,
          trainingExamples: this.trainingExamples,
          lastTrained: this.lastTrained,
        },
        null,
        2
      )
    );
  }

  /** Load model from storage. */
  async load(): Promise<void> {
    const path = join(process.cwd(), 'data', 'judge', 'logistic-judge.json');
    try {
      const content = await fs.readFile(path, 'utf-8');
      const data = JSON.parse(content);
      this.weights = data.weights ?? [];
      this.bias = data.bias ?? 0;
      this.version = data.version ?? '1.0.0';
      this.trainingExamples = data.trainingExamples ?? 0;
      this.lastTrained = data.lastTrained ?? 0;
    } catch {
      // No saved model
    }
  }

  /** Get model info. */
  getInfo(): JudgeModelInfo {
    return {
      type: 'logistic',
      version: this.version,
      trainingExamples: this.trainingExamples,
      lastTrained: this.lastTrained,
    };
  }
}
