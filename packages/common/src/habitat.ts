/**
 * Game Pack — definition for seeded, replayable game scenarios.
 *
 * A game is a self-contained scenario with deterministic initialization,
 * explicit state transitions, and verifiable outcomes.
 */

import { SenarsError } from '@senars/errors/senars-error';
import { KeyedRegistry } from '@senars/util/keyed-collection';

/** Game identifier. */
export type GameId = string & { readonly __brand: unique symbol };

/** Game kind. */
export const GAME_KINDS = [
  'gridworld',
  'bandit',
  'dialogue',
  'logic',
  'composite',
  'focus',
] as const;

export type GameKind = (typeof GAME_KINDS)[number];

/** Game configuration. */
export interface GameConfig {
  /** Unique game ID. */
  id: GameId;
  /** Human-readable name. */
  name: string;
  /** Kind of game. */
  kind: GameKind;
  /** Random seed for deterministic replay. */
  seed: number;
  /** Maximum steps per episode. */
  maxSteps: number;
  /** Initial state specification. */
  initialState: GameState;
  /** Transition function name (registered in registry). */
  transition: string;
  /** Reward function name (registered in registry). */
  reward: string;
  /** Termination condition. */
  termination: TerminationCondition;
  /** Metadata. */
  metadata: Record<string, unknown>;
}

/** Game state snapshot. */
export interface GameState {
  /** Step counter. */
  step: number;
  /** Episode counter. */
  episode: number;
  /** Grid/entities state (kind-specific). */
  entities: Map<string, EntityState>;
  /** Agent state. */
  agent: AgentState;
  /** Environment variables. */
  env: Map<string, unknown>;
  /** Random state for replay. */
  rngState: string;
}

/** Entity in the game. */
export interface EntityState {
  /** Entity type. */
  type: string;
  /** Position (for gridworlds). */
  position?: { x: number; y: number };
  /** Properties. */
  properties: Map<string, unknown>;
  /** Active flags. */
  active: boolean;
}

/** Agent state in game. */
export interface AgentState {
  /** Current position. */
  position?: { x: number; y: number };
  /** Inventory. */
  inventory: string[];
  /** Energy/health. */
  energy: number;
  /** Internal state. */
  internal: Map<string, unknown>;
}

/** Termination condition. */
export interface TerminationCondition {
  /** Max steps reached. */
  maxSteps?: boolean;
  /** Goal achieved. */
  goalAchieved?: boolean;
  /** Energy depleted. */
  energyDepleted?: boolean;
  /** Custom condition function name. */
  custom?: string;
}

/** Game step result. */
export interface GameStepResult {
  /** Next state. */
  state: GameState;
  /** Reward received. */
  reward: number;
  /** Whether episode terminated. */
  terminated: boolean;
  /** Termination reason. */
  reason?: string;
  /** Info for debugging. */
  info: Record<string, unknown>;
}

/** Game action. */
export interface GameAction {
  /** Action type. */
  type: string;
  /** Parameters. */
  params: Record<string, unknown>;
  /** Source task ID (for tracing). */
  taskId?: string;
}

/** Transition function signature. */
export type TransitionFn = (
  state: GameState,
  action: GameAction,
  config: GameConfig
) => GameState;

/** Reward function signature. */
export type RewardFn = (
  state: GameState,
  action: GameAction,
  nextState: GameState,
  config: GameConfig
) => number;

/** Termination function signature. */
export type TerminationFn = (
  state: GameState,
  config: GameConfig
) => { terminated: boolean; reason?: string };

/** Function registration with metadata. */
interface FunctionRegistration<Fn> {
  readonly name: string;
  readonly fn: Fn;
}

/** Game registry using KeyedRegistry for each function type. */
export class GameRegistry {
  readonly transitions: KeyedRegistry<FunctionRegistration<TransitionFn>>;
  readonly rewards: KeyedRegistry<FunctionRegistration<RewardFn>>;
  readonly terminations: KeyedRegistry<FunctionRegistration<TerminationFn>>;

  constructor() {
    this.transitions = new KeyedRegistry<FunctionRegistration<TransitionFn>>({
      keyOf: (r) => r.name,
      onDuplicate: (name) => {
        throw new SenarsError(`Transition '${name}' already registered`, 'VALIDATION_ERROR');
      },
    });
    this.rewards = new KeyedRegistry<FunctionRegistration<RewardFn>>({
      keyOf: (r) => r.name,
      onDuplicate: (name) => {
        throw new SenarsError(`Reward '${name}' already registered`, 'VALIDATION_ERROR');
      },
    });
    this.terminations = new KeyedRegistry<FunctionRegistration<TerminationFn>>({
      keyOf: (r) => r.name,
      onDuplicate: (name) => {
        throw new SenarsError(`Termination '${name}' already registered`, 'VALIDATION_ERROR');
      },
    });
  }

  /** Register a transition function. */
  registerTransition(name: string, fn: TransitionFn): void {
    this.transitions.register({ name, fn });
  }

  /** Register a reward function. */
  registerReward(name: string, fn: RewardFn): void {
    this.rewards.register({ name, fn });
  }

  /** Register a termination function. */
  registerTermination(name: string, fn: TerminationFn): void {
    this.terminations.register({ name, fn });
  }

  /** Get a transition function by name. */
  getTransition(name: string): TransitionFn | undefined {
    return this.transitions.get(name)?.fn;
  }

  /** Get a reward function by name. */
  getReward(name: string): RewardFn | undefined {
    return this.rewards.get(name)?.fn;
  }

  /** Get a termination function by name. */
  getTermination(name: string): TerminationFn | undefined {
    return this.terminations.get(name)?.fn;
  }

  /** Get all registered transition names. */
  getTransitionNames(): string[] {
    return this.transitions.keys();
  }

  /** Get all registered reward names. */
  getRewardNames(): string[] {
    return this.rewards.keys();
  }

  /** Get all registered termination names. */
  getTerminationNames(): string[] {
    return this.terminations.keys();
  }

  /** Clear all registrations. */
  clear(): void {
    this.transitions.clear();
    this.rewards.clear();
    this.terminations.clear();
  }
}

/** Create a game registry instance. */
export function createGameRegistry(): GameRegistry {
  return new GameRegistry();
}

/** Create initial game state from config. */
export function createInitialState(config: GameConfig): GameState {
  return {
    step: 0,
    episode: 0,
    entities: new Map(config.initialState.entities),
    agent: { ...config.initialState.agent },
    env: new Map(config.initialState.env),
    rngState: config.seed.toString(),
  };
}

/** Execute one game step. */
export function stepGame(
  config: GameConfig,
  state: GameState,
  action: GameAction,
  registry: GameRegistry
): GameStepResult {
  const transition = registry.getTransition(config.transition);
  const rewardFn = registry.getReward(config.reward);
  const termination = registry.getTermination(config.termination.custom ?? 'default');

  if (!transition) {
    throw new SenarsError(
      `Transition function not found: ${config.transition}`,
      'CONFIGURATION_ERROR'
    );
  }
  if (!rewardFn) {
    throw new SenarsError(`Reward function not found: ${config.reward}`, 'CONFIGURATION_ERROR');
  }

  const nextState = transition(state, action, config);
  nextState.step = state.step + 1;

  const reward = rewardFn(state, action, nextState, config);

  let terminated = false;
  let reason: string | undefined;

  if (config.termination.maxSteps && nextState.step >= config.maxSteps) {
    terminated = true;
    reason = 'maxSteps';
  }

  if (!terminated && termination) {
    const termResult = termination(nextState, config);
    terminated = termResult.terminated;
    reason = termResult.reason;
  }

  if (terminated) {
    nextState.episode = state.episode + 1;
    nextState.step = 0;
  }

  return {
    state: nextState,
    reward,
    terminated,
    reason,
    info: { action: action.type },
  };
}

/** Serialize game state for logging/replay. */
export function serializeState(state: GameState): string {
  return JSON.stringify({
    step: state.step,
    episode: state.episode,
    entities: Object.fromEntries(state.entities),
    agent: state.agent,
    env: Object.fromEntries(state.env),
    rngState: state.rngState,
  });
}

/** Deserialize game state. */
export function deserializeState(data: string): GameState {
  const obj = JSON.parse(data);
  return {
    step: obj.step,
    episode: obj.episode,
    entities: new Map(
      Object.entries(obj.entities).map(([k, v]: [string, any]) => [
        k,
        { ...v, properties: new Map(Object.entries(v.properties ?? {})) },
      ])
    ),
    agent: { ...obj.agent, internal: new Map(Object.entries(obj.agent.internal ?? {})) },
    env: new Map(Object.entries(obj.env)),
    rngState: obj.rngState,
  };
}

/** Game pack — collection of games for a curriculum. */
export interface GamePack {
  /** Pack identifier. */
  id: string;
  /** Games in this pack. */
  games: GameConfig[];
  /** Ordering for curriculum. */
  order: GameId[];
  /** Pack metadata. */
  metadata: Record<string, unknown>;
}

/** Create a game pack. */
export function createGamePack(
  id: string,
  games: GameConfig[],
  order?: GameId[]
): GamePack {
  return {
    id,
    games,
    order: order ?? games.map((g) => g.id),
    metadata: {},
  };
}