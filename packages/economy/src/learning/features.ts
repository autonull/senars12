/**
 * Feature Extraction — extracts numerical features from economy tasks for learning.
 */

import { flooredRatio } from '@senars/util/numeric';
import type { Clock } from '@senars/kernel/env';
import { createDefaultClock } from '@senars/kernel/env';
import type { Term } from '@senars/terms/kernel-terms';
import { TermOp } from '@senars/terms/kernel-terms';
import type { Truth } from '@senars/kernel/truth';
import type { EconomyTask } from '../types';

/** Feature names used in TD learning. */
export const FEATURE_NAMES = [
  'truth-frequency',
  'truth-confidence',
  'task-weight',
  'task-activation',
  'task-age',
  'kind-goal',
  'kind-belief',
  'kind-skill',
  'kind-faculty',
  'kind-rule',
  'kind-plan',
  'source-perception',
  'source-derivation',
  'source-oracle',
  'source-faculty',
  'term-depth',
  'term-width',
  'term-has-variable',
] as const;

/** Feature dimension count. */
export const FEATURE_DIM = FEATURE_NAMES.length;

/** Extract numerical features from a task. */
export function extractFeatures(
  task: EconomyTask,
  featureNames: readonly string[] = FEATURE_NAMES,
  clock?: Clock
): number[] {
  const features: number[] = new Array(featureNames.length).fill(0);
  const now = clock?.now() ?? createDefaultClock().now();

  for (let i = 0; i < featureNames.length; i++) {
    const name = featureNames[i]!;
    features[i] = extractSingleFeature(task, name, now);
  }

  return features;
}

/** A single feature extractor: task + clock → numeric value. */
type FeatureExtractor = (task: EconomyTask, now: number) => number;

/** Feature extractors keyed by name — one lookup, no switch. */
const FEATURE_EXTRACTORS: ReadonlyMap<string, FeatureExtractor> = new Map([
  ['truth-frequency', (t) => t.truth.f],
  ['truth-confidence', (t) => t.truth.c],
  ['task-weight', (t) => t.weight],
  ['task-activation', (t) => t.activation],
  ['task-age', (t, now) => Math.min(1, (now - t.createdAt) / 86400000)],
  ['kind-goal', (t) => (t.kind === 'goal' ? 1 : 0)],
  ['kind-belief', (t) => (t.kind === 'belief' ? 1 : 0)],
  ['kind-skill', (t) => (t.kind === 'skill' ? 1 : 0)],
  ['kind-faculty', (t) => (t.kind === 'faculty' ? 1 : 0)],
  ['kind-rule', (t) => (t.kind === 'rule' ? 1 : 0)],
  ['kind-plan', (t) => (t.kind === 'plan' ? 1 : 0)],
  ['source-perception', (t) => (t.source === 'perception' ? 1 : 0)],
  ['source-derivation', (t) => (t.source === 'derivation' ? 1 : 0)],
  ['source-oracle', (t) => (t.source === 'oracle' ? 1 : 0)],
  ['source-faculty', (t) => (t.source === 'faculty' ? 1 : 0)],
  ['term-depth', (t) => computeTermDepth(t.term)],
  ['term-width', (t) => computeTermWidth(t.term)],
  ['term-has-variable', (t) => (hasVariable(t.term) ? 1 : 0)],
]);

/** Extract a single feature by name. */
function extractSingleFeature(task: EconomyTask, name: string, now: number): number {
  const extract = FEATURE_EXTRACTORS.get(name);
  return extract ? extract(task, now) : 0;
}

/** Compute term depth (nesting level). */
function computeTermDepth(term: Term): number {
  if (term.op === TermOp.VARIABLE || term.op === TermOp.CONSTANT) return 1;
  return 1 + Math.max(...term.args.map(computeTermDepth));
}

/** Compute term width (number of arguments). */
function computeTermWidth(term: Term): number {
  if (term.op === TermOp.VARIABLE || term.op === TermOp.CONSTANT) return 0;
  return term.args.length;
}

/** Check if term contains a variable. */
function hasVariable(term: Term): boolean {
  if (term.op === TermOp.VARIABLE) return true;
  if (term.op === TermOp.CONSTANT) return false;
  return term.args.some(hasVariable);
}

/** Successor features for TD learning. */
export interface SuccessorFeatures {
  /** Task ID these features represent. */
  taskId: string;
  /** Feature names. */
  featureNames: readonly string[];
  /** Discount factor. */
  gamma: number;
  /** Feature vector. */
  features: number[];
}

/** Value weights for TD learning. */
export interface ValueWeights {
  /** Learned weights. */
  weights: number[];
  /** Feature names. */
  featureNames: readonly string[];
  /** Last update timestamp. */
  updatedAt: number;
  /** Number of samples. */
  samples: number;
}

/** TD Learning configuration. */
export interface TDLearningConfig {
  /** Discount factor. */
  gamma: number;
  /** Learning rate. */
  alpha: number;
  /** Feature dimensions to use. */
  featureDimensions: readonly string[];
}

/** Default TD learning configuration. */
export const defaultTDConfig: TDLearningConfig = {
  gamma: 0.95,
  alpha: 0.1,
  featureDimensions: FEATURE_NAMES,
};

/**
 * Compute successor features for a task using TD(λ).
 *
 * Accumulates discounted feature expectations over successor trajectories.
 */
export function computeSuccessorFeatures(
  task: EconomyTask,
  successors: EconomyTask[],
  config: TDLearningConfig = defaultTDConfig,
  visited: Set<string> = new Set(),
  depth = 0,
  clock?: Clock
): SuccessorFeatures {
  const { gamma, featureDimensions } = config;
  const featureDim = featureDimensions.length;

  // Base features for current task
  const baseFeatures = extractFeatures(task, featureDimensions, clock);

  if (depth > 10 || visited.has(task.id) || successors.length === 0) {
    return {
      taskId: task.id,
      featureNames: featureDimensions,
      gamma,
      features: baseFeatures,
    };
  }

  visited.add(task.id);

  // Accumulate discounted successor features
  const accumulated: number[] = new Array(featureDim).fill(0);
  for (const succ of successors) {
    const succSF = computeSuccessorFeatures(succ, [], config, new Set(visited), depth + 1, clock);
    for (let i = 0; i < featureDim; i++) {
      accumulated[i]! += gamma * succSF.features[i]!;
    }
  }

  // Average over successors
  for (let i = 0; i < featureDim; i++) {
    accumulated[i]! /= successors.length;
  }

  // Combine base + discounted successors
  const combined: number[] = new Array(featureDim);
  for (let i = 0; i < featureDim; i++) {
    combined[i]! = baseFeatures[i]! + accumulated[i]!;
  }

  return {
    taskId: task.id,
    featureNames: featureDimensions,
    gamma,
    features: combined,
  };
}

/**
 * Learn value weights from transitions using TD learning.
 */
export function learnValueWeights(
  transitions: Array<{ from: EconomyTask; to: EconomyTask[]; reward: number }>,
  config: TDLearningConfig = defaultTDConfig,
  initialWeights?: ValueWeights,
  clock?: Clock
): ValueWeights {
  const { gamma, alpha, featureDimensions } = config;
  const featureDim = featureDimensions.length;

  const weights: number[] = initialWeights?.weights ?? new Array(featureDim).fill(0);
  let samples = initialWeights?.samples ?? 0;
  const now = clock?.now() ?? createDefaultClock().now();

  for (const trans of transitions) {
    const fromFeatures = extractFeatures(trans.from, featureDimensions, clock);
    const target =
      trans.reward + gamma * computeNextValue(trans.to, weights, featureDimensions, clock);
    const currentValue = weights.reduce((sum, w, i) => sum + w * fromFeatures[i]!, 0);
    const tdError = target - currentValue;

    // Update weights
    for (let i = 0; i < featureDim; i++) {
      weights[i]! += alpha * tdError * fromFeatures[i]!;
    }
    samples++;
  }

  return {
    weights,
    featureNames: featureDimensions,
    updatedAt: now,
    samples,
  };
}

/** Compute next state value from successor tasks. */
function computeNextValue(
  tasks: EconomyTask[],
  weights: number[],
  featureNames: readonly string[],
  clock?: Clock
): number {
  if (tasks.length === 0) return 0;

  let total = 0;
  for (const task of tasks) {
    const features = extractFeatures(task, featureNames, clock);
    let v = 0;
    for (let i = 0; i < weights.length; i++) {
      v += weights[i]! * features[i]!;
    }
    total += v;
  }
  return total / tasks.length;
}

/** Predict value of a task using learned weights. */
export function predictValue(
  task: EconomyTask,
  valueWeights: ValueWeights,
  config: TDLearningConfig = defaultTDConfig,
  clock?: Clock
): number {
  const features = extractFeatures(task, valueWeights.featureNames, clock);
  let value = 0;
  const weights = valueWeights.weights;
  for (let i = 0; i < features.length; i++) {
    value += weights[i]! * features[i]!;
  }
  return value;
}

/** Predict value from successor features. */
export function predictValueFromSF(sf: SuccessorFeatures, valueWeights: ValueWeights): number {
  let value = 0;
  const weights = valueWeights.weights;
  for (let i = 0; i < sf.features.length; i++) {
    value += weights[i]! * sf.features[i]!;
  }
  return value;
}
