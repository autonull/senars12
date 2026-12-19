/**
 * Game Transitions & Rewards — Habitat registry entries for all 14 games.
 *
 * Bridges the `Game` interface to the `Habitat` interface by mapping:
 * - Game state → Habitat entities/agent/env
 * - Game actions → Habitat actions
 * - Game rewards → Habitat rewards
 *
 * Re-exports from @senars/common for deduplication.
 */

export {
  createGameFromConfig,
  createGameInitialState,
  enhanceHabitatConfig,
  registerGameTransitions,
  createGameHabitatRegistry,
  arithmeticTransition,
  banditTransition,
  catchTransition,
  game2048Transition,
  gridworldTransition,
  reasoningTransition,
  rpsTransition,
  snakeTransition,
  tetrisTransition,
  tictactoeTransition,
  conversationTransition,
  focusTransition,
  metagameTransition,
  selfmetagameTransition,
  reasoningmetagameTransition,
  arithmeticReward,
  banditReward,
  catchReward,
  game2048Reward,
  gridworldReward,
  reasoningReward,
  rpsReward,
  snakeReward,
  tetrisReward,
  tictactoeReward,
  conversationReward,
  focusReward,
  metagameReward,
  selfmetagameReward,
  reasoningmetagameReward,
  defaultTermination,
} from '@senars/common/game-transitions';