/**
 * Feature construction for System One heads.
 * Deterministic per-action/game feature blocks via seeded hashing.
 */

import { seededStringHash } from '@senars/util/hash';
import { fillSeededUnitRangePooled, releaseFeatureVector } from '@senars/util/random';

/** Action-block seed. Distinct from the game block's so the two never collide. */
export const ACTION_FEATURE_SEED = 0x9e3779b9;

/** Game-block seed distinct from the action seed so the two blocks never collide. */
export const GAME_FEATURE_SEED = 0x85ebca6b;

/**
 * Deterministic per-action feature block so one head can score (state, action) pairs.
 * Uses pooled buffers to avoid allocation per call.
 */
export function actionFeatures(
  action: string,
  dim: number,
  seed = ACTION_FEATURE_SEED
): Float32Array {
  return fillSeededUnitRangePooled(dim, seededStringHash(action, seed ^ dim));
}

/** Release a pooled feature vector back to the pool. */
export { releaseFeatureVector };

/** Parse the action name from a judgment instruction string. */
export function parseActionFromInstruction(instruction: string): string {
  return instruction.match(/action (\S+)$/)?.[1] ?? '';
}
