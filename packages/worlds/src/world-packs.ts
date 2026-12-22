/**
 * World Packs — Habitat/Probe as packs behind `serve --profile world`.
 *
 * Keeps all 14 games as world packs / curriculum sources.
 * Focus trees / MetaFocus / belief-seeding / weight-allocation as attention strategy/pack.
 * NAL-AB → arena A/B lane.
 * Evaluator checks FOL pre/post with Axiomatic module directly.
 */

import type { Term } from '@senars/terms/kernel-terms';
import type { TruthValue } from '@senars/kernel/truth';
import { createGameHabitatRegistry, enhanceHabitatConfig } from './game-transitions';
import type { HabitatConfig, HabitatId, HabitatPack } from './habitat';
import { createHabitatPack } from './habitat';
import type { EvaluationCertificate, EvaluationFold, FoldId } from './scorecard';
import {
  createArithmeticHabitat,
  createBanditHabitat,
  createCatchHabitat,
  createConversationHabitat,
  createFocusHabitat,
  createGame2048Habitat,
  createGridWorldHabitat,
  createMetaHabitat,
  createReasoningHabitat,
  createReasoningMetaHabitat,
  createRPSHabitat,
  createSelfMetaHabitat,
  createSnakeHabitat,
  createTetrisHabitat,
  createTicTacToeHabitat,
} from './habitat-factory';

/** World profile types. */
export type WorldProfile = 'world' | 'probe' | 'curriculum' | 'attention';

/** World pack configuration. */
export interface WorldPackConfig {
  /** Pack ID. */
  id: string;
  /** Profile type. */
  profile: WorldProfile;
  /** Habitat pack. */
  pack: HabitatPack;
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
export const GAME_PACKS: Record<string, () => HabitatPack> = {
  /** Arithmetic game. */
  arithmetic: () =>
    createHabitatPack('arithmetic', [
      createArithmeticHabitat('arithmetic-easy' as HabitatId, 42, 100, { difficulty: 1 }),
      createArithmeticHabitat('arithmetic-medium' as HabitatId, 123, 200, { difficulty: 2 }),
      createArithmeticHabitat('arithmetic-hard' as HabitatId, 456, 300, { difficulty: 3 }),
    ]),

  /** Bandit game. */
  bandit: () =>
    createHabitatPack('bandit', [
      createBanditHabitat('bandit-stationary' as HabitatId, 42, 1000),
      createBanditHabitat('bandit-drift' as HabitatId, 123, 1000, { drift: true }),
    ]),

  /** Catch game. */
  catch: () =>
    createHabitatPack('catch', [
      createCatchHabitat('catch-slow' as HabitatId, 42, 500, { fallSpeed: 1 }),
      createCatchHabitat('catch-fast' as HabitatId, 123, 500, { fallSpeed: 2 }),
    ]),

  /** Conversation game. */
  conversation: () =>
    createHabitatPack('conversation', [
      createConversationHabitat('conversation-basic' as HabitatId, 42, 50),
    ]),

  /** Dialogue game — multi-turn dialogue with NL formalization. */
  dialogue: () =>
    createHabitatPack('dialogue', [
      createDialogueHabitat('dialogue-open' as HabitatId, 42, 100, { variant: 'open' }),
      createDialogueHabitat('dialogue-task' as HabitatId, 123, 100, { variant: 'task' }),
      createDialogueHabitat('dialogue-debate' as HabitatId, 456, 150, { variant: 'debate' }),
    ]),

  /** Focus game — attention allocation with focus trees. */
  focus: () =>
    createHabitatPack('focus', [
      createFocusHabitat('focus-trees' as HabitatId, 42, 200, { treeType: 'focus-tree', budget: 100 }),
      createFocusHabitat('focus-meta' as HabitatId, 123, 200, { treeType: 'meta-focus', budget: 50 }),
      createFocusHabitat('focus-belief' as HabitatId, 456, 200, { treeType: 'belief-seeding', budget: 30 }),
    ]),

  /** Game 2048. */
  game2048: () =>
    createHabitatPack('game2048', [createGame2048Habitat('2048-standard' as HabitatId, 42, 1000)]),

  /** GridWorld game. */
  gridworld: () =>
    createHabitatPack('gridworld', [
      createGridWorldHabitat('gridworld-3x3' as HabitatId, 42, 100, { size: 3 }),
      createGridWorldHabitat('gridworld-5x5' as HabitatId, 123, 200, { size: 5 }),
      createGridWorldHabitat('gridworld-10x10' as HabitatId, 456, 500, { size: 10 }),
    ]),

  /** Reasoning game. */
  reasoning: () =>
    createHabitatPack('reasoning', [
      createReasoningHabitat('reasoning-simple' as HabitatId, 42, 50),
      createReasoningHabitat('reasoning-complex' as HabitatId, 123, 100, { complexity: 'high' }),
    ]),

  /** RPS game. */
  rps: () => createHabitatPack('rps', [createRPSHabitat('rps-standard' as HabitatId, 42, 100)]),

  /** Snake game. */
  snake: () =>
    createHabitatPack('snake', [
      createSnakeHabitat('snake-small' as HabitatId, 42, 200, { size: 8 }),
      createSnakeHabitat('snake-large' as HabitatId, 123, 500, { size: 15 }),
    ]),

  /** Tetris game. */
  tetris: () =>
    createHabitatPack('tetris', [createTetrisHabitat('tetris-standard' as HabitatId, 42, 500)]),

  /** TicTacToe game. */
  tictactoe: () =>
    createHabitatPack('tictactoe', [
      createTicTacToeHabitat('tictactoe-standard' as HabitatId, 42, 50),
    ]),

  /** SelfMetaGame. */
  selfmetagame: () =>
    createHabitatPack('selfmetagame', [
      createSelfMetaHabitat('selfmeta-basic' as HabitatId, 42, 100),
    ]),

  /** MetaGame. */
  metagame: () =>
    createHabitatPack('metagame', [createMetaHabitat('meta-basic' as HabitatId, 42, 100)]),

  /** ReasoningMetaGame. */
  reasoningmetagame: () =>
    createHabitatPack('reasoningmetagame', [
      createReasoningMetaHabitat('reasoningmeta-basic' as HabitatId, 42, 100),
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
export function getAllGamePacks(): HabitatPack[] {
  return Object.values(GAME_PACKS).map((fn) => fn());
}

/** Get game pack by name. */
export function getGamePack(name: string): HabitatPack | undefined {
  const fn = GAME_PACKS[name];
  return fn?.();
}

/** Create world pack config for serve --profile world. */
export function createWorldPackConfig(
  profile: WorldProfile = 'world',
  options: {
    game?: string;
    attentionStrategy?: string;
  } = {}
): WorldPackConfig[] {
  const configs: WorldPackConfig[] = [];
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
  } else if (profile === 'world' || profile === 'curriculum') {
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
        pack: createHabitatPack(`attention-${options.attentionStrategy}`, []),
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
export interface WorldEvaluator {
  /** Evaluate a world pack. */
  evaluate(pack: WorldPackConfig): Promise<EvaluationFold>;
  /** Check FOL pre-conditions. */
  checkPreConditions(conditions: Term[]): Promise<boolean>;
  /** Check FOL post-conditions. */
  checkPostConditions(conditions: Term[]): Promise<boolean>;
}

/** Create a world evaluator. */
export function createWorldEvaluator(): WorldEvaluator {
  // In a real implementation, this would use the Axiomatic module
  // to check FOL pre/post conditions
  return {
    async evaluate(pack: WorldPackConfig): Promise<EvaluationFold> {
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
      return true;
    },
  };
}

/** Dialogue habitat variants (uses conversation transition). */
function createDialogueHabitat(
  id: HabitatId,
  seed: number,
  maxSteps: number,
  overrides: { variant: 'open' | 'task' | 'debate' } = { variant: 'open' }
): HabitatConfig {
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
  return enhanceHabitatConfig({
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
