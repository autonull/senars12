/**
 * Shared habitat creation factory.
 *
 * Eliminates duplication between arena-lanes.ts (createBaselineHabitat)
 * and world-packs.ts (createArithmeticHabitat, createBanditHabitat, etc.).
 */

import type { HabitatConfig, HabitatId, EntityState } from '@senars/common/habitat';
import { enhanceHabitatConfig } from '@senars/common/game-transitions';

/** Base agent state template shared across habitats. */
const BASE_AGENT_STATE = {
  inventory: [],
  energy: 100,
  internal: new Map<string, unknown>(),
};

/** Create base initial state for a habitat. */
function createBaseInitialState(
  agentOverrides: Partial<HabitatConfig['initialState']['agent']> = {},
  env: Map<string, unknown>,
  seed: number
): HabitatConfig['initialState'] {
  return {
    step: 0,
    episode: 0,
    entities: new Map() as Map<string, EntityState>,
    agent: { ...BASE_AGENT_STATE, ...agentOverrides },
    env,
    rngState: seed.toString(),
  };
}

/** Bandit habitat config. */
export function createBanditHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    numArms?: number;
    armMeans?: number[];
    drift?: boolean;
    name?: string;
  } = {}
): HabitatConfig {
  const { numArms = 3, armMeans = [0.2, 0.5, 0.8], drift = false, name } = overrides;
  return enhanceHabitatConfig({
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

/** GridWorld habitat config. */
export function createGridWorldHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    grid?: string[];
    size?: number;
    startPos?: { x: number; y: number };
    name?: string;
  } = {}
): HabitatConfig {
  const { grid = ['S...', '.#..', '..#.', '...G'], size = 4, startPos = { x: 0, y: 0 }, name } = overrides;
  return enhanceHabitatConfig({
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

/** Arithmetic habitat config. */
export function createArithmeticHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    difficulty?: number;
    operations?: string[];
    name?: string;
  } = {}
): HabitatConfig {
  const { difficulty = 1, operations = ['+', '-', '*', '/'], name } = overrides;
  return enhanceHabitatConfig({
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

/** Catch habitat config. */
export function createCatchHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    width?: number;
    startPos?: { x: number; y: number };
    name?: string;
    fallSpeed?: number;
  } = {}
): HabitatConfig {
  const { width = 10, startPos = { x: 5, y: 0 }, name, fallSpeed = 1 } = overrides;
  return enhanceHabitatConfig({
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

/** Snake habitat config. */
export function createSnakeHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    size?: number;
    name?: string;
  } = {}
): HabitatConfig {
  const { size = 10, name } = overrides;
  return enhanceHabitatConfig({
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

/** Tetris habitat config. */
export function createTetrisHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    width?: number;
    name?: string;
  } = {}
): HabitatConfig {
  const { width = 10, name } = overrides;
  return enhanceHabitatConfig({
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

/** 2048 habitat config. */
export function createGame2048Habitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    size?: number;
    name?: string;
  } = {}
): HabitatConfig {
  const { size = 4, name } = overrides;
  return enhanceHabitatConfig({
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

/** RPS habitat config. */
export function createRPSHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    name?: string;
  } = {}
): HabitatConfig {
  const { name } = overrides;
  return enhanceHabitatConfig({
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

/** TicTacToe habitat config. */
export function createTicTacToeHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    name?: string;
  } = {}
): HabitatConfig {
  const { name } = overrides;
  return enhanceHabitatConfig({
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

/** Conversation habitat config. */
export function createConversationHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    name?: string;
  } = {}
): HabitatConfig {
  const { name } = overrides;
  return enhanceHabitatConfig({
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

/** Focus habitat config. */
export function createFocusHabitat(
  id: HabitatId,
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
): HabitatConfig {
  const { baseGame = 'reasoning', observesFocuses = ['reasoning', 'planning'], name, treeType, budget, variant } = overrides;
  return enhanceHabitatConfig({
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

/** MetaGame habitat config. */
export function createMetaHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    name?: string;
  } = {}
): HabitatConfig {
  const { name } = overrides;
  return enhanceHabitatConfig({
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

/** SelfMetaGame habitat config. */
export function createSelfMetaHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    name?: string;
  } = {}
): HabitatConfig {
  const { name } = overrides;
  return enhanceHabitatConfig({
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

/** Reasoning habitat config. */
export function createReasoningHabitat(
  id: HabitatId,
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
): HabitatConfig {
  const {
    tier = 1,
    rewardWeights = { validity: 1, coherence: 0.5, efficiency: 0.1 },
    tasksPerEpisode = 10,
    askLMTokenCost = 0.01,
    name,
    complexity = 'low',
  } = overrides;
  return enhanceHabitatConfig({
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

/** ReasoningMeta habitat config. */
export function createReasoningMetaHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: {
    name?: string;
  } = {}
): HabitatConfig {
  const { name } = overrides;
  return enhanceHabitatConfig({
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

/** Baseline habitat config (for arena evaluation). */
export function createBaselineHabitat(
  arm: {
    algorithm: string;
    config: { name: string; habitatType: 'bandit' | 'gridworld'; config: any };
  },
  seed: number,
  maxSteps: number
): HabitatConfig {
  const gameType = arm.config.habitatType;
  const baseConfig = arm.config.config;

  if (gameType === 'bandit') {
    return createBanditHabitat(
      `baseline-${arm.algorithm}-${seed}` as HabitatId,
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
    return createGridWorldHabitat(
      `baseline-${arm.algorithm}-${seed}` as HabitatId,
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
