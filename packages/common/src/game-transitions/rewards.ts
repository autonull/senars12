import type { HabitatState, HabitatAction, HabitatConfig } from '../habitat';
import { GameEntityProps } from './types';

function getGameState<T>(nextState: HabitatState, config: HabitatConfig): T {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  return props.get('gameState') as T;
}

export const arithmeticReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  const gameState = getGameState<{ questionIndex: number }>(nextState, config);
  const entity = nextState.entities.get(config.id)!;
  const prevQuestionIndex = (entity.properties as GameEntityProps).get('prevQuestionIndex') as number ?? 0;
  return gameState.questionIndex > prevQuestionIndex ? 1 : 0;
};

export const banditReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const catchReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const game2048Reward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const gridworldReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const reasoningReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const rpsReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const snakeReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const tetrisReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const tictactoeReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const conversationReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const focusReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const metagameReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const selfmetagameReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};

export const reasoningmetagameReward = (
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number => {
  return 0;
};