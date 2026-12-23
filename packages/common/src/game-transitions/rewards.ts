import type { GameState, GameAction, GameConfig } from '../habitat';
import { GameEntityProps } from './types';

function getGameState<T>(nextState: GameState, config: GameConfig): T {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  return props.get('gameState') as T;
}

export const arithmeticReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  const gameState = getGameState<{ questionIndex: number }>(nextState, config);
  const entity = nextState.entities.get(config.id)!;
  const prevQuestionIndex = (entity.properties as GameEntityProps).get('prevQuestionIndex') as number ?? 0;
  return gameState.questionIndex > prevQuestionIndex ? 1 : 0;
};

export const banditReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const catchReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const game2048Reward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const gridworldReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const reasoningReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const rpsReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const snakeReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const tetrisReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const tictactoeReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const conversationReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const focusReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const metagameReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const selfmetagameReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};

export const reasoningmetagameReward = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
): number => {
  return 0;
};