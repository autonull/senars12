import type { Game } from './Game';
import type { Game2048, Move2048 } from './impls/Game2048';
import type { Direction, SnakeGame } from './impls/SnakeGame';
import type { TetrisGame, TetrisPlacement } from './impls/TetrisGame';
import { minimax, type TicTacToeAction, type TicTacToeGame } from './impls/TicTacToe';

/** Corner/monotonicity greedy: empty cells + merge gain + max-tile-in-corner. */
export function game2048HeuristicAction(game: Game2048): Move2048 {
  const state = game.state();
  const legal = game.legalActions(state);
  if (legal.length === 0) throw new Error('2048: no legal actions');

  let best = legal[0]!;
  let bestScore = -Infinity;
  for (const action of legal) {
    const probe = game.clone();
    const outcome = probe.step(action);
    if (outcome.terminal) continue;
    const board = probe.state().board;
    const empty = board.flat().filter((v) => v === 0).length;
    const maxTile = Math.max(...board.flat());
    const corners = [board[0]![0]!, board[0]![3]!, board[3]![0]!, board[3]![3]!];
    const cornerBonus = corners.some((v) => v === maxTile) ? maxTile / 8 : 0;
    const gained = Number(outcome.info?.gained ?? 0);
    const score = empty + gained / 8 + cornerBonus;
    if (score > bestScore) {
      bestScore = score;
      best = action;
    }
  }
  return best;
}

function floodFill(game: SnakeGame, start: { r: number; c: number }): number {
  const snake = new Set(game.state().snake.map((s) => `${s.r},${s.c}`));
  const seen = new Set<string>([`${start.r},${start.c}`]);
  const queue = [start];
  let count = 0;
  while (queue.length > 0 && count < 256) {
    const cur = queue.pop()!;
    count++;
    for (const [dr, dc] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      const r = cur.r + dr;
      const c = cur.c + dc;
      const key = `${r},${c}`;
      if (r < 0 || c < 0 || r >= game.height || c >= game.width) continue;
      if (snake.has(key) || seen.has(key)) continue;
      seen.add(key);
      queue.push({ r, c });
    }
  }
  return count;
}

/** Flood-fill survival heuristic: prefer apple-catching moves that keep escape room. */
export function snakeHeuristicAction(game: SnakeGame): Direction {
  const state = game.state();
  const legal = game.legalActions(state);
  if (legal.length === 0) throw new Error('snake: no legal actions');

  let best = legal[0]!;
  let bestScore = -Infinity;
  for (const action of legal) {
    const probe = game.clone();
    const outcome = probe.step(action);
    if (outcome.terminal) continue;
    const s = probe.state();
    const head = s.snake[0]!;
    const dist = Math.abs(head.r - s.apple.r) + Math.abs(head.c - s.apple.c);
    const space = floodFill(probe, head);
    const score = outcome.reward * 100 + space * 0.01 - dist * 0.1;
    if (score > bestScore) {
      bestScore = score;
      best = action;
    }
  }
  return best;
}

function holes(game: TetrisGame): number {
  const grid = game.state().grid;
  let holes = 0;
  for (let c = 0; c < game.width; c++) {
    let seen = false;
    for (let r = 0; r < game.height; r++) {
      if (grid[r]![c]) seen = true;
      else if (seen) holes++;
    }
  }
  return holes;
}

function bumpiness(game: TetrisGame): number {
  const grid = game.state().grid;
  const heights: number[] = [];
  for (let c = 0; c < game.width; c++) {
    let h = 0;
    for (let r = 0; r < game.height; r++)
      if (grid[r]![c]) {
        h = game.height - r;
        break;
      }
    heights.push(h);
  }
  return heights.slice(1).reduce((sum, h, i) => sum + Math.abs(h - heights[i]!), 0);
}

/** Lines-cleared + holes weight (the classic heuristic the community baseline uses). */
export function tetrisHeuristicPlacement(game: TetrisGame): TetrisPlacement {
  const placements = game.legalPlacements();
  if (placements.length === 0) throw new Error('tetris: no legal placements');
  let best = placements[0]!;
  let bestScore = -Infinity;
  for (const placement of placements) {
    const probe = game.clone();
    const outcome = probe.step(placement);
    if (outcome.terminal) continue;
    const before = game.state().linesCleared;
    const after = probe.state().linesCleared;
    const score = (after - before) * 10 - holes(probe) * 2 - bumpiness(probe) * 0.3;
    if (score > bestScore) {
      bestScore = score;
      best = placement;
    }
  }
  return best;
}

/** Perfect play (the game-theoretic parity anchor). */
const ticTacToeCache = new Map<string, { action: number; score: number }>();
export function ticTacToeHeuristicAction(game: TicTacToeGame): TicTacToeAction {
  const legal = game.legalActions(game.state());
  if (legal.length === 0) throw new Error('tictactoe: no legal actions');
  return minimax([...game.state().board], 'X', ticTacToeCache).action;
}

export type HeuristicAction = string | number | unknown;

/** Games with a built-in heuristic baseline in the Arcade workbench. */
export const HEURISTIC_GAMES = ['snake', 'tetris', '2048', 'tictactoe'] as const;

const HEURISTICS: Readonly<Record<string, (game: Game) => unknown>> = {
  '2048': (game) => game2048HeuristicAction(game as Game2048),
  snake: (game) => snakeHeuristicAction(game as SnakeGame),
  tetris: (game) => tetrisHeuristicPlacement(game as TetrisGame),
  tictactoe: (game) => ticTacToeHeuristicAction(game as TicTacToeGame),
};

/** Look up the deterministic heuristic baseline for a game, if one exists. */
export const heuristicForGame = (name: string): ((game: Game) => unknown) | undefined =>
  HEURISTICS[name];
