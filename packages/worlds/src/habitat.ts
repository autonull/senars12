/**
 * Habitat Pack — world definition for seeded, replayable scenarios.
 *
 * A habitat is a self-contained world with deterministic initialization,
 * explicit state transitions, and verifiable outcomes.
 *
 * Re-exports from @senars/common for deduplication.
 */

export {
  HabitatId,
  HABITAT_KINDS,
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
  createHabitatRegistry,
  createInitialState,
  stepHabitat,
  serializeState,
  deserializeState,
  HabitatPack,
  createHabitatPack,
} from '@senars/common/habitat';