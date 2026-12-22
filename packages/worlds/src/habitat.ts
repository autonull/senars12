/**
 * Habitat Pack — world definition for seeded, replayable scenarios.
 *
 * A habitat is a self-contained world with deterministic initialization,
 * explicit state transitions, and verifiable outcomes.
 *
 * Re-exports from @senars/common for deduplication.
 */

export type {
  HabitatId,
  HabitatKind,
  HabitatConfig,
  HabitatState,
  EntityState,
  AgentState,
  TerminationCondition,
  HabitatStepResult,
  HabitatAction,
  TransitionFn,
  RewardFn,
  TerminationFn,
  HabitatRegistry,
  HabitatPack,
} from '@senars/common/habitat';

export {
  HABITAT_KINDS,
  createHabitatRegistry,
  createInitialState,
  stepHabitat,
  serializeState,
  deserializeState,
  createHabitatPack,
} from '@senars/common/habitat';