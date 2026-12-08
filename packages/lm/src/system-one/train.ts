/**
 * System One training — re-exports from focused modules.
 *
 * This file maintains backward compatibility for imports from `@senars/lm/system-one/train`.
 * New code should import directly from the focused modules:
 * - @senars/lm/system-one/features
 * - @senars/lm/system-one/data-loading
 * - @senars/lm/system-one/linear-algebra
 * - @senars/lm/system-one/head-training
 * - @senars/lm/system-one/bakeoff
 * - @senars/lm/system-one/head-artifacts
 * - @senars/lm/system-one/trained-head
 * - @senars/lm/system-one/types
 */

export { bakeOffSharedHead } from './bakeoff';

export { loadTrainingData } from './data-loading';
export {
  ACTION_FEATURE_SEED,
  actionFeatures,
  GAME_FEATURE_SEED,
  parseActionFromInstruction,
} from './features';
export {
  exportArtifacts,
  HeadArtifactConfigSchema,
  loadHeadArtifacts,
  writeHeadArtifacts,
} from './head-artifacts';

export { trainHead } from './head-training';
export { solveLinearSystem } from './linear-algebra';
export { TrainedLinearHead } from './trained-head';
export type {
  HeadArtifactBundle,
  HeadArtifactConfig,
  JudgmentHead,
  LoadTrainingDataOptions,
  SharedHeadBakeOffOptions,
  SharedHeadBakeOffResult,
  TrainingOptions,
  TrainingRow,
} from './types';

export * from './types';
