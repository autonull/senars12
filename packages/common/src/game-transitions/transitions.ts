import { SenarsError } from '@senars/errors/senars-error';
import type { Game } from '@senars/game/Game';
import type { HabitatState, HabitatAction, HabitatConfig } from '../habitat';
import { GameEntityProps } from './types';

function getGameInstance(state: HabitatState, habitatId: string): Game<any, any> {
  const entity = state.entities.get(habitatId);
  if (!entity || !entity.properties) {
    throw new SenarsError(`Game entity not found: ${habitatId}`, 'OPERATION_ERROR', { habitatId });
  }
  const props = entity.properties as GameEntityProps;
  return props.gameInstance;
}

function updateEntityProps(state: HabitatState, config: HabitatConfig, game: Game<any, any>): HabitatState {
  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', game.observe());
  props.set('gameState', game.state());
  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/**
 * Factory for creating transition functions.
 * All standard transitions follow the pattern:
 *   const game = getGameInstance(state, config.id) as Game<State, Action>;
 *   game.step(action.params as Action);
 *   return updateEntityProps(state, config, game);
 */
export function createTransition<
  State,
  Action extends Record<string, unknown> | number | string
>(): (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
) => HabitatState {
  return (state, action, config) => {
    const game = getGameInstance(state, config.id) as Game<State, Action>;
    game.step(action.params as Action);
    return updateEntityProps(state, config, game);
  };
}

/**
 * Transition for conversation game (handles both object and string params).
 */
export function createConversationTransition(): (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
) => HabitatState {
  return (state, action, config) => {
    const game = getGameInstance(state, config.id) as Game<any, { message: string } | string>;
    const params = action.params as { message: string } | string;
    game.step(params);
    return updateEntityProps(state, config, game);
  };
}

/**
 * Transition for reasoning game (complex action params).
 */
export function createReasoningTransition(): (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
) => HabitatState {
  return (state, action, config) => {
    const game = getGameInstance(state, config.id) as Game<any, { action: number; answer: string }>;
    game.step(action.params as { action: number; answer: string });
    return updateEntityProps(state, config, game);
  };
}

/**
 * Transition that delegates to another (for meta-game variants).
 */
export function createDelegatingTransition(
  delegate: (
    state: HabitatState,
    action: HabitatAction,
    config: HabitatConfig
  ) => HabitatState
): (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
) => HabitatState {
  return delegate;
}

import type { ArithmeticState } from '@senars/game/impls/ArithmeticGame';
import type { CatchState } from '@senars/game/impls/CatchGame';
import type { ConversationState } from '@senars/game/impls/ConversationGame';
import type { Game2048State } from '@senars/game/impls/Game2048';
import type { GridWorldState } from '@senars/game/impls/GridWorldGame';
import type { MetaGameState } from '@senars/game/impls/MetaGame';
import type { ReasoningState } from '@senars/game/impls/ReasoningGame';
import type { RPSState } from '@senars/game/impls/RPSGame';
import type { SnakeState } from '@senars/game/impls/SnakeGame';
import type { TetrisState } from '@senars/game/impls/TetrisGame';
import type { TicTacToeState } from '@senars/game/impls/TicTacToe';

// Pre-built transitions using the factory
export const arithmeticTransition = createTransition<ArithmeticState, number>();
export const banditTransition = createTransition<number, number>();
export const catchTransition = createTransition<CatchState, number>();
export const game2048Transition = createTransition<Game2048State, number>();
export const gridworldTransition = createTransition<GridWorldState, number>();
export const rpsTransition = createTransition<RPSState, number>();
export const snakeTransition = createTransition<SnakeState, number>();
export const tetrisTransition = createTransition<TetrisState, number>();
export const tictactoeTransition = createTransition<TicTacToeState, number>();

// Special cases
export const conversationTransition = createConversationTransition();
export const reasoningTransition = createReasoningTransition();
export const focusTransition = createTransition<any, number>(); // generic action
export const metagameTransition = createTransition<MetaGameState, number>();

// Delegated transitions (aliases)
export const selfmetagameTransition = createDelegatingTransition(metagameTransition);
export const reasoningmetagameTransition = createDelegatingTransition(metagameTransition);
