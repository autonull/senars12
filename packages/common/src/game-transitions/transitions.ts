import { SenarsError } from '@senars/errors/senars-error';
import type { Game } from '@senars/game/Game';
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

export const arithmeticTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id) as Game<ArithmeticState, number>;
  game.step(action.params.action as number);
  return updateEntityProps(state, config, game);
};

export const banditTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id);
  game.step(action.params.action as number);
  return updateEntityProps(state, config, game);
};

export const catchTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id) as Game<CatchState, number>;
  game.step(action.params.action as number);
  return updateEntityProps(state, config, game);
};

export const game2048Transition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id) as Game<Game2048State, number>;
  game.step(action.params.action as number);
  return updateEntityProps(state, config, game);
};

export const gridworldTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id) as Game<GridWorldState, number>;
  game.step(action.params.action as number);
  return updateEntityProps(state, config, game);
};

export const reasoningTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id) as Game<ReasoningState, { action: number; answer: string }>;
  game.step(action.params as { action: number; answer: string });
  return updateEntityProps(state, config, game);
};

export const rpsTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id) as Game<RPSState, number>;
  game.step(action.params.action as number);
  return updateEntityProps(state, config, game);
};

export const snakeTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id) as Game<SnakeState, number>;
  game.step(action.params.action as number);
  return updateEntityProps(state, config, game);
};

export const tetrisTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id) as Game<TetrisState, number>;
  game.step(action.params.action as number);
  return updateEntityProps(state, config, game);
};

export const tictactoeTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id) as Game<TicTacToeState, number>;
  game.step(action.params.action as number);
  return updateEntityProps(state, config, game);
};

export const conversationTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id) as Game<ConversationState, { message: string } | string>;
  const params = action.params as { message: string } | string;
  game.step(params);
  return updateEntityProps(state, config, game);
};

export const focusTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id);
  game.step(action.params.action as number);
  return updateEntityProps(state, config, game);
};

export const metagameTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => {
  const game = getGameInstance(state, config.id) as Game<MetaGameState, number>;
  game.step(action.params.action as number);
  return updateEntityProps(state, config, game);
};

export const selfmetagameTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => metagameTransition(state, action, config);

export const reasoningmetagameTransition = (
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState => metagameTransition(state, action, config);