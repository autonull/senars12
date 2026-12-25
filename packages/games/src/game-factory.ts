/**
 * Shared game creation factory.
 *
 * Eliminates duplication between arena-lanes.ts (createBaselineGame)
 * and game-packs.ts (createArithmeticGame, createBanditGame, etc.).
 */

import { enhanceGameConfig } from '@senars/common/game-transitions';
import type { EntityState, GameConfig, GameId } from '@senars/common/habitat';

/** Base agent state template shared across games. */
const BASE_AGENT_STATE = {
  inventory: [],
  energy: 100,
  internal: new Map<string, unknown>(),
};

type NameOnly = { name?: string };

type GameSpec = Omit<GameConfig, 'id' | 'name' | 'seed' | 'maxSteps' | 'initialState'> & {
  agentOverrides?: Partial<GameConfig['initialState']['agent']>;
  env?: Record<string, unknown>;
};

/** Build a game config from its shared identity/env and game-specific spec. */
function buildGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  name: string | undefined,
  spec: GameSpec
): GameConfig {
  const { agentOverrides, env, ...rest } = spec;
  return enhanceGameConfig({
    ...rest,
    id,
    name: name ?? id,
    seed,
    maxSteps,
    initialState: {
      step: 0,
      episode: 0,
      entities: new Map() as Map<string, EntityState>,
      agent: { ...BASE_AGENT_STATE, ...agentOverrides },
      env: new Map<string, unknown>(Object.entries(env ?? {})),
      rngState: seed.toString(),
    },
  });
}

/** Bandit game config. */
export function createBanditGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: { numArms?: number; armMeans?: number[]; drift?: boolean; name?: string } = {}
): GameConfig {
  const { numArms = 3, armMeans = [0.2, 0.5, 0.8], drift = false, name } = overrides;
  return buildGame(id, seed, maxSteps, name, {
    kind: 'bandit',
    transition: 'bandit',
    reward: 'regret',
    termination: { maxSteps: true },
    metadata: { game: 'bandit' },
    env: { arms: numArms, armMeans, drift },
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
  return buildGame(id, seed, maxSteps, name, {
    kind: 'gridworld',
    transition: 'gridworld',
    reward: 'sparse',
    termination: { maxSteps: true, goalAchieved: true },
    metadata: { game: 'gridworld' },
    agentOverrides: { position: startPos },
    env: { size, grid },
  });
}

/** Arithmetic game config. */
export function createArithmeticGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: { difficulty?: number; operations?: string[]; name?: string } = {}
): GameConfig {
  const { difficulty = 1, operations = ['+', '-', '*', '/'], name } = overrides;
  return buildGame(id, seed, maxSteps, name, {
    kind: 'logic',
    transition: 'arithmetic',
    reward: 'accuracy',
    termination: { maxSteps: true, goalAchieved: true },
    metadata: { game: 'arithmetic' },
    env: { difficulty, operations },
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
  return buildGame(id, seed, maxSteps, name, {
    kind: 'gridworld',
    transition: 'catch',
    reward: 'caught',
    termination: { maxSteps: true, energyDepleted: true },
    metadata: { game: 'catch' },
    agentOverrides: { position: startPos },
    env: { width, fallSpeed },
  });
}

/** Snake game config. */
export function createSnakeGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: { size?: number; name?: string } = {}
): GameConfig {
  const { size = 10, name } = overrides;
  return buildGame(id, seed, maxSteps, name, {
    kind: 'gridworld',
    transition: 'snake',
    reward: 'length',
    termination: { maxSteps: true },
    metadata: { game: 'snake' },
    agentOverrides: { position: { x: Math.floor(size / 2), y: Math.floor(size / 2) } },
    env: { size },
  });
}

/** Tetris game config. */
export function createTetrisGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: { width?: number; name?: string } = {}
): GameConfig {
  const { width = 10, name } = overrides;
  return buildGame(id, seed, maxSteps, name, {
    kind: 'gridworld',
    transition: 'tetris',
    reward: 'lines',
    termination: { maxSteps: true },
    metadata: { game: 'tetris' },
    env: { width },
  });
}

/** 2048 game config. */
export function createGame2048Game(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: { size?: number; name?: string } = {}
): GameConfig {
  const { size = 4, name } = overrides;
  return buildGame(id, seed, maxSteps, name, {
    kind: 'logic',
    transition: '2048',
    reward: 'score',
    termination: { maxSteps: true },
    metadata: { game: '2048' },
    env: { size },
  });
}

/** RPS game config. */
export function createRPSGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: NameOnly = {}
): GameConfig {
  return buildGame(id, seed, maxSteps, overrides.name, {
    kind: 'logic',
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
  overrides: NameOnly = {}
): GameConfig {
  return buildGame(id, seed, maxSteps, overrides.name, {
    kind: 'logic',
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
  overrides: NameOnly = {}
): GameConfig {
  return buildGame(id, seed, maxSteps, overrides.name, {
    kind: 'dialogue',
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
  const {
    baseGame = 'reasoning',
    observesFocuses = ['reasoning', 'planning'],
    name,
    treeType,
    budget,
    variant,
  } = overrides;
  return buildGame(id, seed, maxSteps, name, {
    kind: 'focus',
    transition: 'focus',
    reward: 'attention-efficiency',
    termination: { maxSteps: true, goalAchieved: true },
    metadata: { game: 'focus', variant, treeType, budget },
    env: { baseGame, observesFocuses, treeType, budget, variant },
  });
}

/** MetaGame game config. */
export function createMetaGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: NameOnly = {}
): GameConfig {
  return buildGame(id, seed, maxSteps, overrides.name, {
    kind: 'composite',
    transition: 'metagame',
    reward: 'parameter_quality',
    termination: { maxSteps: true },
    metadata: { game: 'metagame' },
    env: { baseGame: 'reasoning', observesFocuses: ['reasoning', 'planning'] },
  });
}

/** SelfMetaGame game config. */
export function createSelfMetaGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: NameOnly = {}
): GameConfig {
  return buildGame(id, seed, maxSteps, overrides.name, {
    kind: 'composite',
    transition: 'selfmeta',
    reward: 'coherence',
    termination: { maxSteps: true },
    metadata: { game: 'selfmetagame' },
    env: { focuses: ['reasoning', 'planning', 'memory'] },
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
  return buildGame(id, seed, maxSteps, name, {
    kind: 'logic',
    transition: 'reasoning',
    reward: 'validity',
    termination: { maxSteps: true },
    metadata: { game: 'reasoning', complexity },
    env: { tier, rewardWeights, tasksPerEpisode, askLMTokenCost, complexity },
  });
}

/** ReasoningMeta game config. */
export function createReasoningMetaGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: NameOnly = {}
): GameConfig {
  return buildGame(id, seed, maxSteps, overrides.name, {
    kind: 'composite',
    transition: 'reasoningmeta',
    reward: 'parameter_quality',
    termination: { maxSteps: true },
    metadata: { game: 'reasoningmetagame' },
    env: { baseGame: 'reasoning', observesFocuses: ['reasoning', 'planning'] },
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
    return createBanditGame(`baseline-${arm.algorithm}-${seed}` as GameId, seed, maxSteps, {
      numArms: (baseConfig as any).numArms ?? 3,
      armMeans: [0.2, 0.5, 0.8],
      name: `Baseline ${arm.config.name}`,
    });
  }
  return createGridWorldGame(`baseline-${arm.algorithm}-${seed}` as GameId, seed, maxSteps, {
    grid: ['S...', '.#..', '..#.', '...G'],
    size: 4,
    startPos: { x: 0, y: 0 },
    name: `Baseline ${arm.config.name}`,
  });
}
