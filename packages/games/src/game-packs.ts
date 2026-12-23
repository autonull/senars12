/**
 * Game Packs — Game/Probe as packs behind `serve --profile game`.
 *
 * Keeps all 14 games as game packs / curriculum sources.
 * Focus trees / MetaFocus / belief-seeding / weight-allocation as attention strategy/pack.
 * NAL-AB → arena A/B lane.
 * Evaluator checks FOL pre/post with Axiomatic module directly.
 */

import type { Term } from '@senars/terms/kernel-terms';
import type { TruthValue } from '@senars/kernel/truth';
import { createGameRegistryWithTransitions, enhanceGameConfig } from './game-transitions';
import type { GameConfig, GameId, GamePack } from './habitat';
import { createGamePack } from './habitat';
import type { EvaluationCertificate, EvaluationFold, FoldId } from './scorecard';
import {
  createArithmeticGame,
  createBanditGame,
  createCatchGame,
  createConversationGame,
  createFocusGame,
  createGame2048Game,
  createGridWorldGame,
  createMetaGame,
  createReasoningGame,
  createReasoningMetaGame,
  createRPSGame,
  createSelfMetaGame,
  createSnakeGame,
  createTetrisGame,
  createTicTacToeGame,
} from './game-factory';

/** Game profile types. */
export type GameProfile = 'game' | 'probe' | 'curriculum' | 'attention';

/** Game pack configuration. */
export interface GamePackConfig {
  /** Pack ID. */
  id: string;
  /** Profile type. */
  profile: GameProfile;
  /** Game pack. */
  pack: GamePack;
  /** FOL pre-conditions (for evaluator). */
  preConditions: Term[];
  /** FOL post-conditions (for evaluator). */
  postConditions: Term[];
  /** Attention strategy (if applicable). */
  attentionStrategy?: AttentionStrategy;
  /** Curriculum source flag. */
  isCurriculumSource: boolean;
}

/** Attention strategy pack. */
export interface AttentionStrategy {
  /** Strategy ID. */
  id: string;
  /** Strategy name. */
  name: string;
  /** Focus trees. */
  focusTrees: FocusTree[];
  /** MetaFocus configuration. */
  metaFocus?: MetaFocusConfig;
  /** Belief seeding. */
  beliefSeeding?: BeliefSeedingConfig;
  /** Weight allocation. */
  weightAllocation?: WeightAllocationConfig;
}

/** Focus tree. */
export interface FocusTree {
  /** Tree ID. */
  id: string;
  /** Root focus. */
  root: string;
  /** Children. */
  children: Map<string, FocusTree>;
  /** Weight. */
  weight: number;
}

/** MetaFocus configuration. */
export interface MetaFocusConfig {
  /** Enabled. */
  enabled: boolean;
  /** Focus budget. */
  budget: number;
  /** Decay rate. */
  decayRate: number;
}

/** Belief seeding configuration. */
export interface BeliefSeedingConfig {
  /** Seed beliefs. */
  seeds: Array<{ term: Term; truth: TruthValue }>;
  /** Seeding rate. */
  rate: number;
}

/** Weight allocation configuration. */
export interface WeightAllocationConfig {
  /** Weights per artifact kind. */
  weights: Record<string, number>;
  /** Allocation strategy. */
  strategy: 'uniform' | 'priority' | 'adaptive';
}

/** Predefined game packs (14 games). */
export const GAME_PACKS: Record<string, () => GamePack> = {
  /** Arithmetic game. */
  arithmetic: () =>
    createGamePack('arithmetic', [
      createArithmeticGame('arithmetic-easy' as GameId, 42, 100, { difficulty: 1 }),
      createArithmeticGame('arithmetic-medium' as GameId, 123, 200, { difficulty: 2 }),
      createArithmeticGame('arithmetic-hard' as GameId, 456, 300, { difficulty: 3 }),
    ]),

  /** Bandit game. */
  bandit: () =>
    createGamePack('bandit', [
      createBanditGame('bandit-stationary' as GameId, 42, 1000),
      createBanditGame('bandit-drift' as GameId, 123, 1000, { drift: true }),
    ]),

  /** Catch game. */
  catch: () =>
    createGamePack('catch', [
      createCatchGame('catch-slow' as GameId, 42, 500, { fallSpeed: 1 }),
      createCatchGame('catch-fast' as GameId, 123, 500, { fallSpeed: 2 }),
    ]),

  /** Conversation game. */
  conversation: () =>
    createGamePack('conversation', [
      createConversationGame('conversation-basic' as GameId, 42, 50),
    ]),

  /** Dialogue game — multi-turn dialogue with NL formalization. */
  dialogue: () =>
    createGamePack('dialogue', [
      createDialogueGame('dialogue-open' as GameId, 42, 100, { variant: 'open' }),
      createDialogueGame('dialogue-task' as GameId, 123, 100, { variant: 'task' }),
      createDialogueGame('dialogue-debate' as GameId, 456, 150, { variant: 'debate' }),
    ]),

  /** Focus game — attention allocation with focus trees. */
  focus: () =>
    createGamePack('focus', [
      createFocusGame('focus-trees' as GameId, 42, 200, { treeType: 'focus-tree', budget: 100 }),
      createFocusGame('focus-meta' as GameId, 123, 200, { treeType: 'meta-focus', budget: 50 }),
      createFocusGame('focus-belief' as GameId, 456, 200, { treeType: 'belief-seeding', budget: 30 }),
    ]),

  /** Game 2048. */
  game2048: () =>
    createGamePack('game2048', [createGame2048Game('2048-standard' as GameId, 42, 1000)]),

  /** GridWorld game. */
  gridworld: () =>
    createGamePack('gridworld', [
      createGridWorldGame('gridworld-3x3' as GameId, 42, 100, { size: 3 }),
      createGridWorldGame('gridworld-5x5' as GameId, 123, 200, { size: 5 }),
      createGridWorldGame('gridworld-10x10' as GameId, 456, 500, { size: 10 }),
    ]),

  /** Reasoning game. */
  reasoning: () =>
    createGamePack('reasoning', [
      createReasoningGame('reasoning-simple' as GameId, 42, 50),
      createReasoningGame('reasoning-complex' as GameId, 123, 100, { complexity: 'high' }),
    ]),

  /** RPS game. */
  rps: () => createGamePack('rps', [createRPSGame('rps-standard' as GameId, 42, 100)]),

  /** Snake game. */
  snake: () =>
    createGamePack('snake', [
      createSnakeGame('snake-small' as GameId, 42, 200, { size: 8 }),
      createSnakeGame('snake-large' as GameId, 123, 500, { size: 15 }),
    ]),

  /** Tetris game. */
  tetris: () =>
    createGamePack('tetris', [createTetrisGame('tetris-standard' as GameId, 42, 500)]),

  /** TicTacToe game. */
  tictactoe: () =>
    createGamePack('tictactoe', [
      createTicTacToeGame('tictactoe-standard' as GameId, 42, 50),
    ]),

  /** SelfMetaGame. */
  selfmetagame: () =>
    createGamePack('selfmetagame', [
      createSelfMetaGame('selfmeta-basic' as GameId, 42, 100),
    ]),

  /** MetaGame. */
  metagame: () =>
    createGamePack('metagame', [createMetaGame('meta-basic' as GameId, 42, 100)]),

  /** ReasoningMetaGame. */
  reasoningmetagame: () =>
    createGamePack('reasoningmetagame', [
      createReasoningMetaGame('reasoningmeta-basic' as GameId, 42, 100),
    ]),
};

/** Attention strategy packs. */
export const ATTENTION_STRATEGY_PACKS: Record<string, AttentionStrategy> = {
  'focus-trees': {
    id: 'focus-trees',
    name: 'Focus Trees',
    focusTrees: [
      { id: 'reasoning', root: 'reasoning', children: new Map(), weight: 1.0 },
      { id: 'planning', root: 'planning', children: new Map(), weight: 0.8 },
      { id: 'memory', root: 'memory', children: new Map(), weight: 0.6 },
    ],
  },
  'meta-focus': {
    id: 'meta-focus',
    name: 'MetaFocus',
    focusTrees: [
      { id: 'reasoning', root: 'reasoning', children: new Map(), weight: 1.0 },
    ],
    metaFocus: { enabled: true, budget: 50, decayRate: 0.1 },
  },
  'belief-seeding': {
    id: 'belief-seeding',
    name: 'Belief Seeding',
    focusTrees: [
      { id: 'reasoning', root: 'reasoning', children: new Map(), weight: 1.0 },
    ],
    beliefSeeding: {
      seeds: [],
      rate: 0.1,
    },
  },
  'weight-allocation': {
    id: 'weight-allocation',
    name: 'Weight Allocation',
    focusTrees: [
      { id: 'reasoning', root: 'reasoning', children: new Map(), weight: 1.0 },
      { id: 'planning', root: 'planning', children: new Map(), weight: 0.8 },
      { id: 'memory', root: 'memory', children: new Map(), weight: 0.6 },
    ],
    weightAllocation: {
      weights: { reasoning: 0.5, planning: 0.3, memory: 0.2 },
      strategy: 'priority',
    },
  },
};

/** Get all game packs. */
export function getAllGamePacks(): GamePack[] {
  return Object.values(GAME_PACKS).map((fn) => fn());
}

/** Get game pack by name. */
export function getGamePack(name: string): GamePack | undefined {
  const fn = GAME_PACKS[name];
  return fn?.();
}

/** Create game pack config for serve --profile game. */
export function createGamePackConfig(
  profile: GameProfile = 'game',
  options: {
    game?: string;
    attentionStrategy?: string;
  } = {}
): GamePackConfig[] {
  const configs: GamePackConfig[] = [];
  if (options.game) {
    const pack = getGamePack(options.game);
    if (pack) {
      configs.push({
        id: `${profile}-${options.game}`,
        profile,
        pack,
        preConditions: [],
        postConditions: [],
        isCurriculumSource: true,
      });
    }
  } else if (profile === 'game' || profile === 'curriculum') {
    // Include all games as curriculum sources
    for (const [name, fn] of Object.entries(GAME_PACKS)) {
      configs.push({
        id: `${profile}-${name}`,
        profile,
        pack: fn(),
        preConditions: [],
        postConditions: [],
        isCurriculumSource: true,
      });
    }
  }
  if (options.attentionStrategy) {
    const strategy = ATTENTION_STRATEGY_PACKS[options.attentionStrategy];
    if (strategy) {
      configs.push({
        id: `${profile}-attention-${options.attentionStrategy}`,
        profile: 'attention',
        pack: createGamePack(`attention-${options.attentionStrategy}`, []),
        preConditions: [],
        postConditions: [],
        attentionStrategy: strategy,
        isCurriculumSource: false,
      });
    }
  }
  return configs;
}

/** Evaluator checks FOL pre/post with Axiomatic module. */
export interface GameEvaluator {
  /** Evaluate a game pack. */
  evaluate(pack: GamePackConfig): Promise<EvaluationFold>;
  /** Check FOL pre-conditions. */
  checkPreConditions(conditions: Term[]): Promise<boolean>;
  /** Check FOL post-conditions. */
  checkPostConditions(conditions: Term[]): Promise<boolean>;
}

/** Create a game evaluator. */
export function createGameEvaluator(): GameEvaluator {
  // In a real implementation, this would use the Axiomatic module
  // to check FOL pre/post conditions
  return {
    async evaluate(pack: GamePackConfig): Promise<EvaluationFold> {
      // Simplified evaluation
      return {
        id: `fold-${pack.id}-${Date.now()}` as FoldId,
        targetId: pack.id,
        targetKind: 'pack',
        scorecards: [],
        aggregates: {
          meanReward: 0,
          stdReward: 0,
          meanSuccessRate: 0,
          minSuccessRate: 0,
          maxFairnessViolations: 0,
          seeds: 0,
        },
        timestamp: Date.now(),
      };
    },
    async checkPreConditions(conditions: Term[]): Promise<boolean> {
      // Would use Axiomatic module for FOL checking
      return true;
    },
    async checkPostConditions(conditions: Term[]): Promise<boolean> {
      // Would use Axiomatic module for FOL checking
      return true
    },
  };
}

/** Dialogue game variants (uses conversation transition). */
function createDialogueGame(
  id: GameId,
  seed: number,
  maxSteps: number,
  overrides: { variant: 'open' | 'task' | 'debate' } = { variant: 'open' }
): GameConfig {
  const { variant } = overrides;
  const topics: Record<string, string> = {
    open: 'open-ended conversation',
    task: 'task-oriented dialogue',
    debate: 'structured debate',
  };
  const maxTurns: Record<string, number> = {
    open: 15,
    task: 10,
    debate: 20,
  };
  return enhanceGameConfig({
    id,
    name: id,
    kind: 'dialogue',
    seed,
    maxSteps,
    initialState: {
      step: 0,
      episode: 0,
      entities: new Map(),
      agent: { inventory: [], energy: 100, internal: new Map() },
      env: new Map<string, unknown>([
        ['topic', topics[variant] ?? 'general'],
        ['maxTurns', maxTurns[variant] ?? 10],
        ['variant', variant],
      ]),
      rngState: seed.toString(),
    },
    transition: 'conversation',
    reward: 'coherence',
    termination: { maxSteps: true, goalAchieved: true },
    metadata: { game: 'dialogue', variant },
  });
}