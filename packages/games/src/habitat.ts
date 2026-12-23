/**
 * Game Pack — definition for seeded, replayable game scenarios.
 *
 * Re-exports from @senars/common for deduplication.
 */

export type {
  GameId,
  GameKind,
  GameConfig,
  GameState,
  EntityState,
  AgentState,
  TerminationCondition,
  GameStepResult,
  GameAction,
  TransitionFn,
  RewardFn,
  TerminationFn,
  GameRegistry,
  GamePack,
} from '@senars/common/habitat';

export {
  GAME_KINDS,
  createGameRegistry,
  createInitialState,
  stepGame,
  serializeState,
  deserializeState,
  createGamePack,
} from '@senars/common/habitat';