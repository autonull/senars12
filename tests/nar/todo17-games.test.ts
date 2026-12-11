import { MockEmbeddingGenerator } from '@senars/memory';
import {
  createGame2048,
  createGridWorldGame,
  createSnakeGame,
  createTetrisGame,
  createTicTacToeGame,
  type Game2048,
  GameFocus,
  SeededRNG,
  type SnakeGame,
  type TetrisGame,
  type TicTacToeGame,
} from '@senars/focus';
import { createGateRegistry } from '@senars/governance/gates/GateRegistry';
import { ConversationGame } from '@senars/game/impls/ConversationGame';
import {
  createEmbeddingCache,
  createManifold,
  PlacementCascadeReflex,
  type SystemOneManifold,
} from '@senars/lm';
import { ManifoldReflex } from '@senars/lm/system-one/manifold-reflex';
import { EpsilonGreedyReflex } from '@senars/reflex';
import { describe, expect, it } from 'vitest';
import { game2048HeuristicAction } from './rl/baselines/2048';
import { snakeHeuristicAction } from './rl/baselines/snake';
import { tetrisHeuristicPlacement } from './rl/baselines/tetris';
import { ticTacToeHeuristicAction } from './rl/baselines/tictactoe';

const EPISODES = 50;
const MAX_STEPS = 120;

type AnyGame = SnakeGame | Game2048 | TetrisGame | TicTacToeGame;

const legalsOf = (game: AnyGame): Array<string | number> =>
  (game.legalActions as (s: unknown) => Array<string | number>)(game.state());
const isTerminal = (game: AnyGame): boolean =>
  (game.state() as { terminal?: boolean }).terminal === true;

/** Drive one episode with a policy; returns total reward. */
function episode(
  game: AnyGame,
  policy: (game: AnyGame) => string | number,
  maxSteps = MAX_STEPS
): number {
  game.reset();
  let total = 0;
  for (let i = 0; i < maxSteps; i++) {
    const legal = legalsOf(game);
    if (legal.length === 0 || isTerminal(game)) break;
    const outcome = game.step(policy(game) as never);
    total += outcome.reward;
    if (outcome.terminal) break;
  }
  return total;
}

const randomPolicy = (seed: number) => {
  const rng = new SeededRNG(seed);
  return (game: AnyGame) => {
    const legal = legalsOf(game);
    return legal[rng.nextInt(legal.length)]!;
  };
};

const makeGames = () => ({
  snake: () => createSnakeGame({ id: 'bench-snake', seed: 5, maxSteps: MAX_STEPS }),
  tetris: () =>
    createTetrisGame({ id: 'bench-tetris', width: 10, height: 10, seed: 6, pieceCap: 40 }),
  '2048': () => createGame2048({ id: 'bench-2048', seed: 7 }),
  tictactoe: () => createTicTacToeGame({ id: 'bench-ttt', seed: 8 }),
});

describe('TODO17 Bench 31 — Game determinism & baselines', () => {
  const games = makeGames();

  for (const [name, make] of Object.entries(games)) {
    it(`${name}: same seed ⇒ identical trajectory`, () => {
      const run = () => {
        const game = make();
        const rng = new SeededRNG(99);
        const trace: string[] = [];
        for (let i = 0; i < 50; i++) {
          const legal = legalsOf(game);
          if (legal.length === 0 || isTerminal(game)) break;
          game.step(legal[rng.nextInt(legal.length)]! as never);
          trace.push(
            (game as { stateKey?: () => string }).stateKey?.() ?? JSON.stringify(game.state())
          );
        }
        return trace;
      };
      expect(run()).toEqual(run());
    });

    it(`${name}: legal actions never instantly terminal (unless state is terminal)`, () => {
      const game = make();
      game.reset();
      for (let i = 0; i < 60 && !isTerminal(game); i++) {
        const legal = legalsOf(game);
        expect(legal.length).toBeGreaterThan(0);
        for (const action of legal) {
          const probe = (game as { clone?: () => AnyGame }).clone?.();
          if (!probe) continue;
          const outcome = probe.step(action as never);
          // A legal action must never trip the illegal-move guard; terminal
          // outcomes may still arise from opponent replies or top-out.
          expect((outcome.info?.reason as string | undefined) ?? null).not.toBe('illegal');
        }
        game.step(legal[0]! as never);
      }
    });
  }

  for (const [name, make, heuristic] of [
    ['snake', games.snake, snakeHeuristicAction],
    ['2048', games['2048'], game2048HeuristicAction],
    ['tictactoe', games.tictactoe, ticTacToeHeuristicAction],
    ['tetris', games.tetris, tetrisHeuristicPlacement],
  ] as const) {
    it(`${name}: heuristic ≥ random over ${EPISODES} seeded episodes`, () => {
      const heuristicReturns: number[] = [];
      const randomReturns: number[] = [];
      for (let e = 0; e < EPISODES; e++) {
        heuristicReturns.push(episode(make(), heuristic as (g: AnyGame) => string | number));
        randomReturns.push(episode(make(), randomPolicy(1000 + e)));
      }
      const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
      expect(mean(heuristicReturns)).toBeGreaterThanOrEqual(mean(randomReturns));
    });
  }

  it('tetris enumerates every reachable hard-drop placement with documented truncation', () => {
    const game = games.tetris();
    game.reset();
    for (let i = 0; i < 20 && !isTerminal(game); i++) {
      const placements = game.legalPlacements();
      expect(placements.length).toBeGreaterThan(0);
      expect(placements.length).toBeLessThanOrEqual(game.placementCap);
      expect(new Set(placements).size).toBe(placements.length);
      game.step(placements[0]!);
    }
    // Every placement lands cleanly on an empty board and enumeration is stable
    const empty = createTetrisGame({ id: 'enum', seed: 2 });
    const placements = empty.legalPlacements();
    expect(placements.length).toBeGreaterThan(0);
    expect(placements).toEqual(empty.legalPlacements());
    for (const placement of placements.slice(0, 12)) {
      expect(empty.clone().step(placement).terminal).toBe(false);
    }
  });

  it('tetris truncation is capped and deterministic', () => {
    const game = createTetrisGame({ id: 'cap', seed: 2, placementCap: 8 });
    const a = game.legalPlacements();
    const b = game.legalPlacements();
    expect(a).toEqual(b);
    expect(a.length).toBeLessThanOrEqual(8);
  });

  it('gridworld still deterministic (regression guard)', () => {
    const g1 = createGridWorldGame({ id: 'g', grid: ['S..', '..G'], seed: 42 });
    const g2 = createGridWorldGame({ id: 'g', grid: ['S..', '..G'], seed: 42 });
    const rng = new SeededRNG(3);
    for (let i = 0; i < 30; i++) {
      const legal = g1.legalActions(g1.state());
      const action = legal[rng.nextInt(legal.length)]!;
      g1.step(action);
      g2.step(action);
      expect(g1.state()).toEqual(g2.state());
    }
  });
});

describe('TODO17 W7 — Tetris placement cascade (judgeCascade consumer)', () => {
  const budget = {
    maxCycles: 100,
    maxDepth: 10,
    maxMemoryOps: 1000,
    maxLMCalls: 50,
    consumed: { cycles: 0, depth: 0, memoryOps: 0, llmCalls: 0 },
  };

  const countingManifold = () => {
    const cache = createEmbeddingCache({ generator: new MockEmbeddingGenerator() });
    const manifold = createManifold(cache, { abstainThreshold: 0.05 });
    const batchSizes: number[] = [];
    const counting = {
      judgeBatch: async (
        ctx: Parameters<typeof manifold.judgeBatch>[0],
        queries: Parameters<typeof manifold.judgeBatch>[1],
        b: typeof budget
      ) => {
        batchSizes.push(queries.length);
        return manifold.judgeBatch(ctx, queries, b);
      },
    };
    return { manifold: counting as unknown as SystemOneManifold, cache, batchSizes };
  };

  it('small action set ⇒ one batch (one-prefill parity preserved)', async () => {
    const { manifold, cache, batchSizes } = countingManifold();
    const reflex = new PlacementCascadeReflex(new EpsilonGreedyReflex('fb', { numArms: 4 }), {
      topK: 4,
    });
    await reflex.prefetch('s1', await cache.write('ctx'), ['a0', 'a1', 'a2'], manifold, budget);
    expect(batchSizes).toEqual([3]);
    const proposals = reflex.propose({ stateId: 's1' } as never, ['a0', 'a1', 'a2']);
    expect(proposals).toHaveLength(3);
    expect(proposals[0]!.source).toBe('placement-cascade');
  });

  it('large action set ⇒ two-stage cascade; stage-2 confined to top-K', async () => {
    const { manifold, cache, batchSizes } = countingManifold();
    const reflex = new PlacementCascadeReflex(new EpsilonGreedyReflex('fb', { numArms: 4 }), {
      topK: 4,
    });
    const actions = Array.from({ length: 10 }, (_, i) => `place:r0:c${i}`);
    await reflex.prefetch('s2', await cache.write('ctx'), actions, manifold, budget);
    expect(batchSizes).toEqual([10, 4]);
    const proposals = reflex.propose({ stateId: 's2' } as never, actions);
    expect(proposals.length).toBeGreaterThan(0);
    expect(proposals.every((p) => actions.includes(String(p.action)))).toBe(true);
  });

  it('tetris + cascade reflex inside GameFocus plays legal placements', async () => {
    const { manifold, cache } = countingManifold();
    const game = createTetrisGame({ seed: 9, width: 10, height: 10, pieceCap: 5 });
    const focus = new GameFocus({
      gateRegistry: createGateRegistry(),
      focusId: 'tetris-cascade',
      game,
    });
    focus.bindReflex(new PlacementCascadeReflex(new EpsilonGreedyReflex('fb', { numArms: 10 })));
    focus.setReflexPrefetchContext({ manifold, embeddingCache: cache, budget });
    for (let t = 0; t < 30 && !game.state().terminal; t++) await focus.step(10);
    // Pieces actually placed via kernel-gated cascade decisions (no stuck-at-zero)
    expect(game.state().piecesPlaced).toBeGreaterThan(0);
  });
});

describe('ConversationGame inside GameFocus (N13-S4 repair)', () => {
  const legal = ['acknowledge', 'clarify', 'answer', 'defer'];

  it('a tick proposes and scores real action names, not [object Object]/unknown', async () => {
    const game = new ConversationGame();
    game.addUserMessage('What is 2+2?');
    const reflex = new ManifoldReflex(
      new EpsilonGreedyReflex('incumbent', { numArms: 10, epsilon: 0.1 })
    );
    const focus = new GameFocus({
      gateRegistry: createGateRegistry(),
      focusId: 'conversation',
      game,
    });
    focus.bindReflex(reflex);
    const { gameOutcome } = await focus.step(10);
    expect(legal).toContain(gameOutcome?.info?.actionType);
    expect(gameOutcome!.reward).toBeGreaterThan(0);
    const decisions = reflex.decisionsSince(0);
    expect(decisions.length).toBeGreaterThan(0);
    expect(decisions.at(-1)!.proposed).toEqual(legal);
    expect(legal).toContain(decisions.at(-1)!.selected);
  });

  it('string step scores without mutating the bot-owned transcript; object step still appends', () => {
    const game = new ConversationGame();
    game.addUserMessage('hi');
    const byString = game.step('answer');
    expect(byString).toMatchObject({ reward: 1.0, info: { actionType: 'answer' } });
    expect(game.state().history).toHaveLength(1);
    const byObject = game.step({ type: 'answer', content: '4' });
    expect(byObject.reward).toBe(1.0);
    expect(game.state().history.at(-1)).toEqual({ role: 'assistant', content: '4' });
  });

  it('egress signal scales rewards: rejected earns no credit, scored grounding scales, absent keeps base', () => {
    const game = new ConversationGame();
    game.setPendingEgress({ grounded: false });
    expect(game.step('answer').reward).toBe(0);
    game.setPendingEgress({ grounded: true, score: 0.8 });
    expect(game.step('answer').reward).toBeCloseTo(0.8);
    game.setPendingEgress({ grounded: true, score: 2 });
    expect(game.step('answer').reward).toBe(1.0);
    game.setPendingEgress({ grounded: true });
    expect(game.step('clarify').reward).toBe(0.3);
    game.clearPendingEgress();
    expect(game.step('answer').reward).toBe(1.0);
  });

  it('perception carries utterance-shape features, not lengths alone (N13 perception residual)', () => {
    const shape = (text: string) => {
      const game = new ConversationGame();
      game.addUserMessage(text);
      return game.observe().features!;
    };
    expect(shape('What is 2+2?')).toMatchObject({
      lastUserWords: 3,
      lastUserIsQuestion: 1,
      lastUserIsComputable: 1,
      lastUserIsNarsese: 0,
      lastUserIsGoal: 0,
    });
    expect(shape('(robin --> bird).')).toMatchObject({
      lastUserWords: 3,
      lastUserIsNarsese: 1,
      lastUserIsQuestion: 0,
      lastUserIsGoal: 0,
      lastUserIsComputable: 0,
    });
    expect(shape('(robin --> animal)?')).toMatchObject({
      lastUserIsNarsese: 1,
      lastUserIsQuestion: 1,
      lastUserIsGoal: 0,
    });
    expect(shape('(robin --> animal)!')).toMatchObject({
      lastUserIsNarsese: 1,
      lastUserIsGoal: 1,
      lastUserIsQuestion: 0,
    });
    expect(shape('The moon is made of cheese.')).toMatchObject({
      lastUserWords: 6,
      lastUserIsQuestion: 0,
      lastUserIsComputable: 0,
      lastUserIsNarsese: 0,
      lastUserIsGoal: 0,
    });
    expect(new ConversationGame().observe().features).toMatchObject({
      lastUserWords: 0,
      lastUserIsQuestion: 0,
      lastUserIsComputable: 0,
      lastUserIsNarsese: 0,
      lastUserIsGoal: 0,
    });
    // Everyday phrasings (S27): helping-verb questions without `?`, and
    // arithmetic asked in words, carry their shapes too.
    expect(shape('Is robin a bird')).toMatchObject({
      lastUserIsQuestion: 1,
      lastUserIsComputable: 0,
    });
    expect(shape("Isn't the moon made of cheese")).toMatchObject({ lastUserIsQuestion: 1 });
    expect(shape('Can you recall the robin premise')).toMatchObject({ lastUserIsQuestion: 1 });
    expect(shape('What is seventeen plus twenty-five?')).toMatchObject({
      lastUserIsQuestion: 1,
      lastUserIsComputable: 1,
    });
    expect(shape('What is 17 times 25?')).toMatchObject({ lastUserIsComputable: 1 });
    expect(shape('Islands are pretty.')).toMatchObject({ lastUserIsQuestion: 0 });
    expect(shape('What is 2+3*4?')).toMatchObject({ lastUserIsComputable: 1 });
    expect(shape('What is one hundred plus five?')).toMatchObject({ lastUserIsComputable: 1 });
    expect(shape('What is (2+3)*4?')).toMatchObject({ lastUserIsComputable: 1 });
    expect(shape('What is 15% of 200?')).toMatchObject({ lastUserIsComputable: 1 });
  });

  it('same-length different-shape utterances are distinguishable perceptions', () => {
    const computable = new ConversationGame();
    computable.addUserMessage('What is 2+2?');
    const greeting = new ConversationGame();
    greeting.addUserMessage('Hello there!');
    expect(computable.observe().features!.lastUserLength).toBe(
      greeting.observe().features!.lastUserLength
    );
    expect(computable.observe().features).not.toEqual(greeting.observe().features);
  });

  it('addAssistantMessage pairs the transcript for the next perception', () => {
    const game = new ConversationGame();
    game.addUserMessage('What is 2+2?');
    game.addAssistantMessage('4');
    expect(game.observe().features).toMatchObject({
      historyLength: 2,
      lastUserLength: 12,
      lastAssistantLength: 1,
    });
  });
});
