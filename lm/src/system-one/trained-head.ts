/**
 * Sandboxed inference head for System One.
 * Trained weights behind a digest-pinned runtime with feature caching.
 */

import { BoundedMap, getOrInsert } from '@senars/util/collections';
import { clamp01, sigmoid } from '@senars/util/numeric';
import {
  ACTION_FEATURE_SEED,
  actionFeatures,
  GAME_FEATURE_SEED,
  parseActionFromInstruction,
} from './features';
import type {
  CognitiveAxis,
  HeadArtifactBundle,
  HeadArtifactConfig,
  JudgmentHead,
  JudgmentQuery,
  RubricId,
} from './types';

// Re-export for consumers
export type { JudgmentHead };

/** Feature blocks are a pure function of `(key, dim, seed)`, and a head scores one
 *  candidate per action per call — so the same handful of actions was re-hashed and
 *  re-filled on every score. Bounded through the shared container: a registry of
 *  growing actions must not become an unbounded cache. */
const featureCache = new BoundedMap<string, Float32Array>({ maxSize: 256, eviction: 'lru' });

const cachedActionFeatures = (key: string, dim: number, seed: number): Float32Array =>
  getOrInsert(featureCache, `${seed}:${dim}:${key}`, () => actionFeatures(key, dim, seed));

/**
 * Inference head: scores (embedding, action, game?) → [0, 1] value.
 * Weights are frozen at construction; config is validated via HeadArtifactConfigSchema.
 */
export class TrainedLinearHead implements JudgmentHead {
  readonly rubric: RubricId;
  readonly axis: CognitiveAxis;
  readonly fitted = true as const;
  readonly modelDigest: string;
  #config: HeadArtifactConfig;
  #weights: Float32Array;
  #bias: number;

  constructor(config: HeadArtifactConfig, weightsBytes: Buffer, modelDigest: string) {
    this.#config = config;
    this.rubric = config.rubric;
    this.axis = config.axis;
    this.modelDigest = modelDigest;
    const floats = new Float32Array(
      weightsBytes.buffer.slice(
        weightsBytes.byteOffset,
        weightsBytes.byteOffset + weightsBytes.byteLength - 4
      )
    );
    this.#weights = floats;
    this.#bias = weightsBytes.readFloatLE(weightsBytes.byteLength - 4);
  }

  static fromBundle(bundle: HeadArtifactBundle): TrainedLinearHead {
    return new TrainedLinearHead(bundle.config, bundle.weightsBytes, bundle.modelDigest);
  }

  score(embedding: Float32Array, action: string, game?: string): number {
    const { mean, std, embeddingDim, actionFeatureDim, gameFeatureDim, kind } = this.#config;
    const weights = this.#weights;
    const actionBlock =
      actionFeatureDim > 0 ? cachedActionFeatures(action, embeddingDim, ACTION_FEATURE_SEED) : null;
    const gameBlock =
      gameFeatureDim > 0 && game
        ? cachedActionFeatures(game, gameFeatureDim, GAME_FEATURE_SEED)
        : null;
    let z = this.#bias;
    for (let i = 0; i < embeddingDim; i++) {
      const f = actionBlock ? embedding[i]! * actionBlock[i]! : embedding[i]!;
      z += (weights[i]! * (f - mean[i]!)) / std[i]!;
    }
    for (let i = 0; i < gameFeatureDim; i++) {
      const j = embeddingDim + i;
      z += (weights[j]! * ((gameBlock?.[i] ?? 0) - mean[j]!)) / std[j]!;
    }
    return kind === 'logistic' ? sigmoid(z) : clamp01(z);
  }

  async evaluate(embedding: Float32Array, query: JudgmentQuery) {
    const action = parseActionFromInstruction(query.instruction);
    const game = query.instruction.match(/game (\S+)/)?.[1];
    return { score: this.score(embedding, action, game), abstained: false };
  }
}
