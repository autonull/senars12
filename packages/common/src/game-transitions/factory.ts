import type { Game } from '@senars/game/Game';
import { createArithmeticGame } from '@senars/game/impls/ArithmeticGame';
import { createBanditGame } from '@senars/game/impls/BanditGame';
import { createCatchGame } from '@senars/game/impls/CatchGame';
import { createConversationGame } from '@senars/game/impls/ConversationGame';
import { createGame2048 } from '@senars/game/impls/Game2048';
import { createGridWorldGame } from '@senars/game/impls/GridWorldGame';
import { createMetaGame, type MetaGameConfig } from '@senars/game/impls/MetaGame';
import { createReasoningGame } from '@senars/game/impls/ReasoningGame';
import { createRPSGame } from '@senars/game/impls/RPSGame';
import { createSelfMetaGame, type SelfMetaGameConfig } from '@senars/game/impls/SelfMetaGame';
import { createSnakeGame } from '@senars/game/impls/SnakeGame';
import { createTetrisGame } from '@senars/game/impls/TetrisGame';
import { createTicTacToeGame } from '@senars/game/impls/TicTacToe';
import { SeededRNG } from '@senars/util/random';
import type { HabitatConfig, HabitatState, HabitatRegistry } from '../habitat';
import { createHabitatRegistry } from '../habitat';
import { GameEntityProps } from './types';
import { FocusBag } from '@senars/focus';
import { GateRegistry } from '@senars/governance/gates';
import { ParameterTable, ParameterScope } from '@senars/config';
import {
  arithmeticTransition,
  banditTransition,
  catchTransition,
  game2048Transition,
  gridworldTransition,
  reasoningTransition,
  rpsTransition,
  snakeTransition,
  tetrisTransition,
  tictactoeTransition,
  conversationTransition,
  focusTransition,
  metagameTransition,
  selfmetagameTransition,
  reasoningmetagameTransition,
} from './transitions';
import {
  arithmeticReward,
  banditReward,
  catchReward,
  game2048Reward,
  gridworldReward,
  reasoningReward,
  rpsReward,
  snakeReward,
  tetrisReward,
  tictactoeReward,
  conversationReward,
  focusReward,
  metagameReward,
  selfmetagameReward,
  reasoningmetagameReward,
} from './rewards';
import { defaultTermination } from './terminations';

export function createGameFromConfig(config: HabitatConfig): Game<any, any> {
  const gameType = config.metadata.game as string;
  const seed = config.seed;
  const rng = new SeededRNG(seed);

  switch (gameType) {
    case 'arithmetic':
      return createArithmeticGame({ rng, difficulty: config.initialState.env.get('difficulty') as number ?? 1, seed });
    case 'bandit': {
      const nArms = config.initialState.env.get('nArms') as number ?? 3;
      return createBanditGame({ numArms: nArms, armMeans: config.initialState.env.get('armMeans') as number[] ?? Array(nArms).fill(0.5), seed });
    }
    case 'catch':
      return createCatchGame({ rng, width: config.initialState.env.get('width') as number ?? 10, seed });
    case '2048':
      return createGame2048({ rng, size: config.initialState.env.get('size') as number ?? 4, seed });
    case 'gridworld': {
      const size = config.initialState.env.get('size') as number ?? 5;
      const grid = Array(size).fill('.'.repeat(size));
      return createGridWorldGame({ grid, seed });
    }
    case 'reasoning': {
      const spec = {
        id: 'reasoning',
        tier: 1 as const,
        rewardWeights: { validity: 1, coherence: 0.5, efficiency: 0.1 },
        tasksPerEpisode: 10,
        askLMTokenCost: 0.01,
        taskGenerator: config.initialState.env.get('taskGenerator') as (() => any) ?? (() => ({ prompt: '', answer: '' })),
      };
      return createReasoningGame(spec, seed);
    }
    case 'rps':
      return createRPSGame({ rng, seed });
    case 'snake':
      return createSnakeGame({ rng, size: config.initialState.env.get('size') as number ?? 10, seed });
    case 'tetris':
      return createTetrisGame({ rng, width: config.initialState.env.get('width') as number ?? 10, seed });
    case 'tictactoe':
      return createTicTacToeGame({ rng, seed });
    case 'conversation':
      return createConversationGame({ rng, seed });
    case 'focus': {
      const metaConfig: MetaGameConfig = { id: 'focus', observesFocuses: [] };
      return createMetaGame(metaConfig);
    }
    case 'metagame': {
      const metaConfig: MetaGameConfig = { id: 'metagame', observesFocuses: [] };
      return createMetaGame(metaConfig);
    }
    case 'selfmeta': {
      const focusBag = new FocusBag({ capacity: 100, id: 'selfmeta-focus-bag' });
      const gateRegistry = new GateRegistry();
      const paramTable = new ParameterTable();
      const selfMetaConfig: SelfMetaGameConfig = {
        id: 'selfmeta',
        observesFocuses: [],
        focusBag,
        gameFocuses: new Map(),
        gates: gateRegistry,
        knobs: [],
        drainBudget: 4,
        proposalRouter: undefined,
      };
      return createSelfMetaGame(selfMetaConfig);
    }
    case 'reasoningmeta': {
      const metaConfig: MetaGameConfig = { id: 'reasoningmeta', observesFocuses: [] };
      return createMetaGame(metaConfig);
    }
    default:
      throw new Error(`Unknown game type: ${gameType}`);
  }
}

export function createGameInitialState(config: HabitatConfig, game: Game<any, any>): HabitatState {
  const perception = game.observe();
  const gameState = game.state();

  const props = new Map<string, unknown>([
    ['gameInstance', game],
    ['gameType', config.metadata.game],
    ['perception', perception],
    ['gameState', gameState],
    ['prevQuestionIndex', 0],
  ]) as GameEntityProps;

  const entity = {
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

export function enhanceHabitatConfig(config: HabitatConfig): HabitatConfig {
  const game = createGameFromConfig(config);
  const initialState = createGameInitialState(config, game);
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

export function registerGameTransitions(registry: HabitatRegistry): void {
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

  registry.registerTermination('default', defaultTermination);
}

export function createGameHabitatRegistry(): HabitatRegistry {
  const registry = createHabitatRegistry();
  registerGameTransitions(registry);
  return registry;
}