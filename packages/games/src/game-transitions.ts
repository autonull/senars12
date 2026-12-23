/**
 * Game Transitions & Rewards — Game registry entries for all 14 games.
 *
 * Bridges the `Game` interface to the `Game` interface by mapping:
 * - Game state → Game entities/agent/env
 * - Game actions → Game actions
 * - Game rewards → Game rewards
 *
 * Re-exports from @senars/common for deduplication.
 */

export {
  createGameFromConfig,
  createGameInitialState,
  enhanceGameConfig,
  registerGameTransitions,
  createGameRegistryWithTransitions,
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