/**
 * Game Transitions & Rewards — Habitat registry entries for all 14 games.
 *
 * Bridges the `Game` interface to the `Habitat` interface by mapping:
 * - Game state → Habitat entities/agent/env
 * - Game actions → Habitat actions
 * - Game rewards → Habitat rewards
 */

import { SenarsError } from '@senars/errors/senars-error';
import type { Game, GameOutcome, Perception } from '@senars/game/Game';
import { type ArithmeticState, createArithmeticGame } from '@senars/game/impls/ArithmeticGame';
import { createBanditGame } from '@senars/game/impls/BanditGame';
import { type CatchState, createCatchGame } from '@senars/game/impls/CatchGame';
import {
  type ConversationState,
  createConversationGame,
} from '@senars/game/impls/ConversationGame';
import { createGame2048, type Game2048State } from '@senars/game/impls/Game2048';
import { createGridWorldGame, type GridWorldState } from '@senars/game/impls/GridWorldGame';
import { createMetaGame, type MetaGameState } from '@senars/game/impls/MetaGame';
import {
  createReasoningGame,
  generateEvalTasks,
  type ReasoningState,
} from '@senars/game/impls/ReasoningGame';
import { createRPSGame, type RPSState } from '@senars/game/impls/RPSGame';
import { createSelfMetaGame, type SelfMetaGameConfig } from '@senars/game/impls/SelfMetaGame';
import { createSnakeGame, type SnakeState } from '@senars/game/impls/SnakeGame';
import { createTetrisGame, type TetrisState } from '@senars/game/impls/TetrisGame';
import { createTicTacToeGame, type TicTacToeState } from '@senars/game/impls/TicTacToe';
import { flooredRatio } from '@senars/util/numeric';
import { SeededRNG } from '@senars/util/random';
import {
  type AgentState,
  createHabitatRegistry,
  type EntityState,
  type HabitatAction,
  type HabitatConfig,
  type HabitatRegistry,
  type HabitatState,
} from './habitat';

/** Internal game instance stored in habitat entities. */
interface GameEntity extends EntityState {
  properties: Map<string, unknown> & {
    gameInstance: Game<any, any>;
    gameType: string;
  };
}

type GameEntityProps = Map<string, unknown> & { gameInstance: Game<any, any>; gameType: string };

/** Get or create game instance from habitat state. */
function getGameInstance(state: HabitatState, habitatId: string): Game<any, any> {
  const entity = state.entities.get(habitatId);
  if (!entity || !entity.properties) {
    throw new SenarsError(`Game entity not found: ${habitatId}`, 'OPERATION_ERROR', { habitatId });
  }
  const props = entity.properties as GameEntityProps;
  return props.gameInstance;
}

/** Create initial habitat state for a game. */
function createGameInitialState(config: HabitatConfig, game: Game<any, any>): HabitatState {
  const perception = game.observe();
  const gameState = game.state();

  const props = new Map<string, unknown>([
    ['gameInstance', game],
    ['gameType', config.metadata.game],
    ['perception', perception],
    ['gameState', gameState],
  ]) as GameEntityProps;

  const entity: GameEntity = {
    type: 'game',
    position: { x: 0, y: 0 },
    properties: props,
    active: true,
  };

  return {
    step: 0,
    episode: 0,
    entities: new Map([[config.id, entity]]),
    agent: { inventory: [], energy: 100, internal: new Map() },
    env: new Map(Object.entries(config.initialState.env)),
    rngState: config.seed.toString(),
  };
}

/** Arithmetic transition. */
function arithmeticTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id) as Game<ArithmeticState, number>;
  const outcome = game.step(action.params.action as number);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** Arithmetic reward. */
function arithmeticReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const gameState = props.get('gameState') as ArithmeticState;
  return gameState.questionIndex > (props.get('prevQuestionIndex') as number) ? 1 : 0;
}

/** Bandit transition. */
function banditTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id);
  const outcome = game.step(action.params.action as number);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** Bandit reward (regret = optimal - actual). */
function banditReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const gameState = props.get('gameState') as {
    stepCount: number;
    pulls: number[];
    rewardSum: number[];
    armMeans?: number[];
  };
  const armMeans = props.get('armMeans') as number[];
  if (!armMeans) return 0;
  const optimal = Math.max(...armMeans);
  const actionIdx = action.params.action as number;
  const actual = armMeans[actionIdx] ?? 0;
  return optimal - actual; // regret
}

/** Catch transition. */
function catchTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id) as Game<CatchState, 0 | 1 | 2>;
  const outcome = game.step(action.params.action as 0 | 1 | 2);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** Catch reward (caught = +1, missed = -1). */
function catchReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const gameState = props.get('gameState') as CatchState;
  // Reward is determined by whether target was caught at bottom row
  return gameState.targetR === gameState.step ? 1 : -1;
}

/** 2048 transition. */
function game2048Transition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id) as Game<Game2048State, 0 | 1 | 2 | 3>;
  const outcome = game.step(action.params.action as 0 | 1 | 2 | 3);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** 2048 reward (score based on merges). */
function game2048Reward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const gameState = props.get('gameState') as Game2048State;
  // Reward based on max tile achieved
  const maxTile = Math.max(...gameState.board.flat());
  return Math.log2(maxTile) / 11; // normalize to ~1 at 2048
}

/** GridWorld transition. */
function gridworldTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id) as Game<GridWorldState, 0 | 1 | 2 | 3>;
  const outcome = game.step(action.params.action as 0 | 1 | 2 | 3);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** GridWorld reward (sparse: +1 at goal, -0.01 per step). */
function gridworldReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const gameState = props.get('gameState') as GridWorldState;
  if (gameState.terminal) {
    return gameState.row === gameState.goalRow && gameState.col === gameState.goalCol ? 1 : 0;
  }
  return -0.01;
}

/** Reasoning transition. */
function reasoningTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id) as Game<ReasoningState, string>;
  const outcome = game.step(action.params.action as string);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** Reasoning reward (validity = composed reward). */
function reasoningReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const gameState = props.get('gameState') as ReasoningState;
  return flooredRatio(gameState.settled, gameState.taskIndex);
}

/** RPS transition. */
function rpsTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id) as Game<RPSState, number>;
  const outcome = game.step(action.params.action as number);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);
  props.set('rpsRounds', ((props.get('rpsRounds') as number) ?? 0) + 1);
  if (outcome.reward > 0)
    props.set('rpsWins', ((props.get('rpsWins') as number) ?? 0) + 1);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** RPS reward: winrate over rounds played (accumulated in the transition). */
function rpsReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const rounds = (props.get('rpsRounds') as number) ?? 0;
  return rounds > 0 ? flooredRatio((props.get('rpsWins') as number) ?? 0, rounds) : 0;
}

/** Snake transition. */
function snakeTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id) as Game<SnakeState, 0 | 1 | 2 | 3>;
  const outcome = game.step(action.params.action as 0 | 1 | 2 | 3);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** Snake reward (length: +1 per apple). */
function snakeReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const gameState = props.get('gameState') as SnakeState;
  return gameState.snake.length > (props.get('prevLength') as number) ? 1 : 0;
}

/** Tetris transition. */
function tetrisTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id) as Game<TetrisState, string>;
  const outcome = game.step(action.params.action as string);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** Tetris reward (lines: per lines cleared). */
function tetrisReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const gameState = props.get('gameState') as TetrisState;
  return gameState.linesCleared / 10; // normalize
}

/** TicTacToe transition. */
function tictactoeTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id) as Game<TicTacToeState, number>;
  const outcome = game.step(action.params.action as number);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** TicTacToe reward (win: +1 win, 0 draw, -1 loss). */
function tictactoeReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const gameState = props.get('gameState') as TicTacToeState;
  if (gameState.terminal) {
    return gameState.winner === 'X' ? 1 : gameState.winner === 'draw' ? 0 : -1;
  }
  return 0;
}

/** Conversation transition. */
function conversationTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id) as Game<ConversationState, any>;
  const outcome = game.step(action.params.action);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** Conversation reward (coherence). */
function conversationReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const gameState = props.get('gameState') as ConversationState;
  // Reward based on history coherence
  return Math.min(1, gameState.history.length * 0.1);
}

/** Focus transition — attention allocation with focus trees. */
function focusTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  // Focus habitat doesn't use a game instance; it simulates attention allocation
  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const treeType = config.initialState.env.get('treeType') as string;
  const budget = config.initialState.env.get('budget') as number;

  // Simulate focus allocation step
  const focusAllocated = Math.min(budget, state.step + 1);
  props.set('focusAllocated', focusAllocated);
  props.set('treeType', treeType);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** Focus reward (attention efficiency). */
function focusReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  const entity = nextState.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  const focusAllocated = props.get('focusAllocated') as number;
  const budget = config.initialState.env.get('budget') as number;
  // Reward based on focus efficiency (allocated / budget)
  return budget > 0 ? Math.min(1, focusAllocated / budget) : 0;
}

/** MetaGame transition. */
function metagameTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id) as Game<MetaGameState, string>;
  const outcome = game.step(action.params.action as string);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** MetaGame reward (parameter_quality). */
function metagameReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  // MetaGame rewards are 0 by default; quality is assessed externally
  return 0;
}

/** SelfMetaGame transition. */
function selfmetagameTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  const game = getGameInstance(state, config.id) as Game<MetaGameState, string>;
  const outcome = game.step(action.params.action as string);
  const perception = game.observe();
  const gameState = game.state();

  const entity = state.entities.get(config.id)!;
  const props = entity.properties as GameEntityProps;
  props.set('perception', perception);
  props.set('gameState', gameState);

  return {
    ...state,
    step: state.step + 1,
    entities: new Map(state.entities).set(config.id, entity),
  };
}

/** SelfMetaGame reward (coherence). */
function selfmetagameReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  return 0;
}

/** ReasoningMetaGame transition (same as MetaGame). */
function reasoningmetagameTransition(
  state: HabitatState,
  action: HabitatAction,
  config: HabitatConfig
): HabitatState {
  return metagameTransition(state, action, config);
}

/** ReasoningMetaGame reward. */
function reasoningmetagameReward(
  state: HabitatState,
  action: HabitatAction,
  nextState: HabitatState,
  config: HabitatConfig
): number {
  return 0;
}

/** Create a game instance from habitat config. */
function createGameFromConfig(config: HabitatConfig): Game<any, any> {
  const gameType = config.metadata.game as string;
  const seed = config.seed;

  switch (gameType) {
    case 'arithmetic':
      return createArithmeticGame({ seed, id: config.id });
    case 'bandit': {
      const env = config.initialState.env;
      return createBanditGame({
        seed,
        id: config.id,
        numArms: (env.get('numArms') as number) ?? 3,
        armMeans: (env.get('armMeans') as number[]) ?? [0.2, 0.5, 0.8],
      });
    }
    case 'catch':
      return createCatchGame({ seed, id: config.id });
    case 'game2048':
      return createGame2048({ seed, id: config.id });
    case 'gridworld': {
      const env = config.initialState.env;
      const grid = (env.get('grid') as string[]) ?? ['S..', '..G'];
      return createGridWorldGame({ id: config.id, grid, seed });
    }
    case 'reasoning': {
      const env = config.initialState.env;
      const specId = (env.get('specId') as string) ?? 'reasoning:conversation';
      const spec = (globalThis as any).REASONING_SPECS?.[specId];
      if (!spec)
        throw new SenarsError(`Reasoning spec not found: ${specId}`, 'CONFIGURATION_ERROR', {
          specId,
        });
      const tasks = generateEvalTasks(spec, seed);
      return createReasoningGame(spec, seed, tasks);
    }
    case 'rps':
      return createRPSGame({ seed, id: config.id });
    case 'snake':
      return createSnakeGame({ seed, id: config.id });
    case 'tetris':
      return createTetrisGame({ seed, id: config.id });
    case 'tictactoe':
      return createTicTacToeGame({ seed, id: config.id });
    case 'conversation':
      return createConversationGame();
    case 'metagame': {
      const env = config.initialState.env;
      const observesFocuses = (env.get('observesFocuses') as string[]) ?? [];
      return createMetaGame({ id: config.id, observesFocuses });
    }
    case 'selfmetagame': {
      // SelfMetaGame requires focusBag, gameFocuses, gates - use minimal config for habitat
      const env = config.initialState.env;
      const observesFocuses = (env.get('observesFocuses') as string[]) ?? [];
      return createMetaGame({ id: config.id, observesFocuses }); // Fallback to MetaGame
    }
    case 'reasoningmetagame': {
      const env = config.initialState.env;
      const observesFocuses = (env.get('observesFocuses') as string[]) ?? [];
      return createMetaGame({ id: config.id, observesFocuses });
    }
    default:
      throw new SenarsError(`Unknown game type: ${gameType}`, 'CONFIGURATION_ERROR', { gameType });
  }
}

/** Register all game transitions and rewards. */
export function registerGameTransitions(registry: HabitatRegistry): void {
  // Transitions
  registry.registerTransition('arithmetic', arithmeticTransition);
  registry.registerTransition('bandit', banditTransition);
  registry.registerTransition('catch', catchTransition);
  registry.registerTransition('2048', game2048Transition);
  registry.registerTransition('gridworld', gridworldTransition);
  registry.registerTransition('reasoning', reasoningTransition);
  registry.registerTransition('rps', rpsTransition);
  registry.registerTransition('snake', snakeTransition);
  registry.registerTransition('tetris', tetrisTransition);
  registry.registerTransition('tictactoe', tictactoeTransition);
  registry.registerTransition('conversation', conversationTransition);
  registry.registerTransition('focus', focusTransition);
  registry.registerTransition('metagame', metagameTransition);
  registry.registerTransition('selfmeta', selfmetagameTransition);
  registry.registerTransition('reasoningmeta', reasoningmetagameTransition);

  // Rewards
  registry.registerReward('accuracy', arithmeticReward);
  registry.registerReward('regret', banditReward);
  registry.registerReward('caught', catchReward);
  registry.registerReward('score', game2048Reward);
  registry.registerReward('sparse', gridworldReward);
  registry.registerReward('validity', reasoningReward);
  registry.registerReward('winrate', rpsReward);
  registry.registerReward('length', snakeReward);
  registry.registerReward('lines', tetrisReward);
  registry.registerReward('win', tictactoeReward);
  registry.registerReward('coherence', conversationReward);
  registry.registerReward('attention-efficiency', focusReward);
  registry.registerReward('parameter_quality', metagameReward);
  registry.registerReward('coherence', selfmetagameReward);
  registry.registerReward('parameter_quality', reasoningmetagameReward);

  // Terminations (use default)
  registry.registerTermination('default', (state: HabitatState) => ({
    terminated: state.step >= 1000,
    reason: 'maxSteps',
  }));
}

/** Create a habitat registry with all game transitions registered. */
export function createGameHabitatRegistry(): HabitatRegistry {
  const registry = createHabitatRegistry();
  registerGameTransitions(registry);
  return registry;
}

/** Enhance habitat config with game instance. */
export function enhanceHabitatConfig(config: HabitatConfig): HabitatConfig {
  const game = createGameFromConfig(config);
  const initialState = createGameInitialState(config, game);

  // Store armMeans for bandit reward
  if (config.metadata.game === 'bandit') {
    const entity = initialState.entities.get(config.id);
    if (entity) {
      const props = entity.properties as GameEntityProps;
      const env = config.initialState.env;
      props.set('armMeans', (env.get('armMeans') as number[]) ?? [0.2, 0.5, 0.8]);
    }
  }

  return {
    ...config,
    initialState,
  };
}
