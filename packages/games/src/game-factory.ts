/**
 * Shared game creation factory.
 *
 * Eliminates duplication between arena-lanes.ts (createBaselineGame)
 * and game-packs.ts (createArithmeticGame, createBanditGame, etc.).
 */

import type { GameConfig, GameId, EntityState } from '@senars/common/habitat';
import { enhanceGameConfig } from '@senars/common/game-transitions';

/** Base agent state template shared across games. */
const BASE_AGENT_STATE = {
  inventory: [],
  energy: 100,
  internal: new Map<string, unknown>(),
};

/** Create base initial state for a game. */
function createBaseInitialState(
  agentOverrides: Partial<GameConfig['initialState']['agent']> = {},
  env: Map<string, unknown>,
  seed: number
): GameConfig['initialState'] {
  return {
    step: 0,
    episode: 0,
    entities: new Map() as Map<string, EntityState>,
    agent: { ...BASE_AGENT_STATE, ...agentOverrides },
    env,
    rngState: seed.toString(),
  };
}

/** Bandit game config. */
export function createBanditGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    numArms?: number;
    armMeans?: number[];
    drift?: boolean;
    name?: string;
  } = {}
): GameConfig {
  const { numArms = 3, armMeans = [0.2, 0.5, 0.8], drift = false, name } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'bandit',
    seed,
    maxSteps,
    initialState: createBaseInitialState({}, new Map<string, unknown>([
      ['arms', numArms],
      ['armMeans', armMeans],
      ['drift', drift],
    ]), seed),
    transition: 'bandit',
    reward: 'regret',
    termination: { maxSteps: true },
    metadata: { game: 'bandit' },
  });
}

/** GridWorld game config. */
export function createGridWorldGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    grid?: string[];
    size?: number;
    startPos?: { x: number; y: number };
    name?: string;
  } = {}
): GameConfig {
  const { grid = ['S...', '.#..', '..#.', '...G'], size = 4, startPos = { x: 0, y: 0 }, name } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'gridworld',
    seed,
    maxSteps,
    initialState: createBaseInitialState(
      { position: startPos },
      new Map<string, unknown>([['size', size], ['grid', grid]]), seed
    ),
    transition: 'gridworld',
    reward: 'sparse',
    termination: { maxSteps: true, goalAchieved: true },
    metadata: { game: 'gridworld' },
  });
}

/** Arithmetic game config. */
export function createArithmeticGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    difficulty?: number;
    operations?: string[];
    name?: string;
  } = {}
): GameConfig {
  const { difficulty = 1, operations = ['+', '-', '*', '/'], name } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'logic',
    seed,
    maxSteps,
    initialState: createBaseInitialState({}, new Map<string, unknown>([
      ['difficulty', difficulty],
      ['operations', operations],
    ]), seed),
    transition: 'arithmetic',
    reward: 'accuracy',
    termination: { maxSteps: true, goalAchieved: true },
    metadata: { game: 'arithmetic' },
  });
}

/** Catch game config. */
export function createCatchGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    width?: number;
    startPos?: { x: number; y: number };
    name?: string;
    fallSpeed?: number;
  } = {}
): GameConfig {
  const { width = 10, startPos = { x: 5, y: 0 }, name, fallSpeed = 1 } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'gridworld',
    seed,
    maxSteps,
    initialState: createBaseInitialState(
      { position: startPos },
      new Map<string, unknown>([['width', width], ['fallSpeed', fallSpeed]]), seed
    ),
    transition: 'catch',
    reward: 'caught',
    termination: { maxSteps: true, energyDepleted: true },
    metadata: { game: 'catch' },
  });
}

/** Snake game config. */
export function createSnakeGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    size?: number;
    name?: string;
  } = {}
): GameConfig {
  const { size = 10, name } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'gridworld',
    seed,
    maxSteps,
    initialState: createBaseInitialState(
      { position: { x: Math.floor(size / 2), y: Math.floor(size / 2) } },
      new Map<string, unknown>([['size', size]]), seed
    ),
    transition: 'snake',
    reward: 'length',
    termination: { maxSteps: true },
    metadata: { game: 'snake' },
  });
}

/** Tetris game config. */
export function createTetrisGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    width?: number;
    name?: string;
  } = {}
): GameConfig {
  const { width = 10, name } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'gridworld',
    seed,
    maxSteps,
    initialState: createBaseInitialState({}, new Map<string, unknown>([['width', width]]), seed),
    transition: 'tetris',
    reward: 'lines',
    termination: { maxSteps: true },
    metadata: { game: 'tetris' },
  });
}

/** 2048 game config. */
export function createGame2048Game(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    size?: number;
    name?: string;
  } = {}
): GameConfig {
  const { size = 4, name } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'logic',
    seed,
    maxSteps,
    initialState: createBaseInitialState({}, new Map<string, unknown>([['size', size]]), seed),
    transition: '2048',
    reward: 'score',
    termination: { maxSteps: true },
    metadata: { game: '2048' },
  });
}

/** RPS game config. */
export function createRPSGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    name?: string;
  } = {}
): GameConfig {
  const { name } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'logic',
    seed,
    maxSteps,
    initialState: createBaseInitialState({}, new Map<string, unknown>(), seed),
    transition: 'rps',
    reward: 'winrate',
    termination: { maxSteps: true },
    metadata: { game: 'rps' },
  });
}

/** TicTacToe game config. */
export function createTicTacToeGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    name?: string;
  } = {}
): GameConfig {
  const { name } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'logic',
    seed,
    maxSteps,
    initialState: createBaseInitialState({}, new Map<string, unknown>(), seed),
    transition: 'tictactoe',
    reward: 'win',
    termination: { maxSteps: true, goalAchieved: true },
    metadata: { game: 'tictactoe' },
  });
}

/** Conversation game config. */
export function createConversationGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    name?: string;
  } = {}
): GameConfig {
  const { name } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'dialogue',
    seed,
    maxSteps,
    initialState: createBaseInitialState({}, new Map<string, unknown>(), seed),
    transition: 'conversation',
    reward: 'coherence',
    termination: { maxSteps: true },
    metadata: { game: 'conversation' },
  });
}

/** Focus game config. */
export function createFocusGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    baseGame?: string;
    observesFocuses?: string[];
    name?: string;
    treeType?: string;
    budget?: number;
    variant?: string;
  } = {}
): GameConfig {
  const { baseGame = 'reasoning', observesFocuses = ['reasoning', 'planning'], name, treeType, budget, variant } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'focus',
    seed,
    maxSteps,
    initialState: createBaseInitialState({}, new Map<string, unknown>([
      ['baseGame', baseGame],
      ['observesFocuses', observesFocuses],
      ['treeType', treeType],
      ['budget', budget],
      ['variant', variant],
    ]), seed),
    transition: 'focus',
    reward: 'attention-efficiency',
    termination: { maxSteps: true, goalAchieved: true },
    metadata: { game: 'focus', variant, treeType, budget },
  });
}

/** MetaGame game config. */
export function createMetaGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    name?: string;
  } = {}
): GameConfig {
  const { name } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'composite',
    seed,
    maxSteps,
    initialState: createBaseInitialState({}, new Map<string, unknown>([
      ['baseGame', 'reasoning'],
      ['observesFocuses', ['reasoning', 'planning']],
    ]), seed),
    transition: 'metagame',
    reward: 'parameter_quality',
    termination: { maxSteps: true },
    metadata: { game: 'metagame' },
  });
}

/** SelfMetaGame game config. */
export function createSelfMetaGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    name?: string;
  } = {}
): GameConfig {
  const { name } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'composite',
    seed,
    maxSteps,
    initialState: createBaseInitialState({}, new Map<string, unknown>([
      ['focuses', ['reasoning', 'planning', 'memory']],
    ]), seed),
    transition: 'selfmeta',
    reward: 'coherence',
    termination: { maxSteps: true },
    metadata: { game: 'selfmetagame' },
  });
}

/** Reasoning game config. */
export function createReasoningGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    tier?: number;
    rewardWeights?: { validity: number; coherence: number; efficiency: number };
    tasksPerEpisode?: number;
    askLMTokenCost?: number;
    name?: string;
    complexity?: 'low' | 'high';
  } = {}
): GameConfig {
  const {
    tier = 1,
    rewardWeights = { validity: 1, coherence: 0.5, efficiency: 0.1 },
    tasksPerEpisode = 10,
    askLMTokenCost = 0.01,
    name,
    complexity = 'low',
  } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'logic',
    seed,
    maxSteps,
    initialState: createBaseInitialState({}, new Map<string, unknown>([
      ['tier', tier],
      ['rewardWeights', rewardWeights],
      ['tasksPerEpisode', tasksPerEpisode],
      ['askLMTokenCost', askLMTokenCost],
      ['complexity', complexity],
    ]), seed),
    transition: 'reasoning',
    reward: 'validity',
    termination: { maxSteps: true },
    metadata: { game: 'reasoning', complexity },
  });
}

/** ReasoningMeta game config. */
export function createReasoningMetaGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: {
    name?: string;
  } = {}
): GameConfig {
  const { name } = overrides;
  return enhanceGameConfig({
    id,
    name: name ?? id,
    kind: 'composite',
    seed,
    maxSteps,
    initialState: createBaseInitialState({}, new Map<string, unknown>([
      ['baseGame', 'reasoning'],
      ['observesFocuses', ['reasoning', 'planning']],
    ]), seed),
    transition: 'reasoningmeta',
    reward: 'parameter_quality',
    termination: { maxSteps: true },
    metadata: { game: 'reasoningmetagame' },
  });
}

/** Baseline game config (for arena evaluation). */
export function createBaselineGame(
  arm: {
    algorithm: string;
    config: { name: string; habitatType: 'bandit' | 'gridworld'; config: any };
  },
  seed: number,
  maxSteps: number
): GameConfig {
  const gameType = arm.config.habitatType;
  const baseConfig = arm.config.config;

  if (gameType === 'bandit') {
    return createBanditGame(
      `baseline-${arm.algorithm}-${seed}` as GameId,
      seed,
      maxSteps,
      {
        numArms: (baseConfig as any).numArms ?? 3,
        armMeans: [0.2, 0.5, 0.8],
        name: `Baseline ${arm.config.name}`,
      }
    );
  } else {
    // gridworld
    return createGridWorldGame(
      `baseline-${arm.algorithm}-${seed}` as GameId,
      seed,
      maxSteps,
      {
        grid: ['S...', '.#..', '..#.', '...G'],
        size: 4,
        startPos: { x: 0, y: 0 },
        name: `Baseline ${arm.config.name}`,
      }
    );
  }
}