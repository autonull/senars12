import { maxScore, minScore } from '@senars/util/collections';
import { clamp01 } from '@senars/util/numeric';
import { SeededRNG, shuffleInPlace } from '@senars/util/random';
import type { Game, GameOutcome, Perception } from '../Game';
import { GameBase, type GameConfig } from '../GameBase';

/** Placement action: 'place:r<rotation>:c<column>' (hard drop). */
export type TetrisPlacement = string;

export interface TetrisPiece {
  type: number;
  rot: number;
  col: number;
  row: number;
}

export interface TetrisState {
  grid: number[][];
  piece: TetrisPiece | null;
  piecesPlaced: number;
  linesCleared: number;
  terminal: boolean;
}

export interface TetrisGameConfig extends GameConfig {
  width?: number;
  height?: number;
  /** Enumeration cap for legalPlacements; truncation is deterministic (row-major). */
  placementCap?: number;
  pieceCap?: number;
}

/** 7 tetrominoes as base matrices; rotations generated deterministically (CW). */
const SHAPES: number[][][] = [
  [[1, 1, 1, 1]], // I
  [
    [1, 1],
    [1, 1],
  ], // O
  [
    [0, 1, 0],
    [1, 1, 1],
  ], // T
  [
    [0, 1, 1],
    [1, 1, 0],
  ], // S
  [
    [1, 1, 0],
    [0, 1, 1],
  ], // Z
  [
    [1, 0, 0],
    [1, 1, 1],
  ], // J
  [
    [0, 0, 1],
    [1, 1, 1],
  ], // L
];

const rotateCW = (m: number[][]): number[][] =>
  m[0]!.map((_, i) => m.map((row) => row[i]!).reverse());

const cellsOf = (type: number, rot: number): Array<[number, number]> => {
  let m = SHAPES[type]!;
  for (let i = 0; i < rot % 4; i++) m = rotateCW(m);
  const cells: Array<[number, number]> = [];
  for (let r = 0; r < m.length; r++)
    for (let c = 0; c < m[r]!.length; c++) if (m[r]![c]) cells.push([r, c]);
  return cells;
};

const rotationCount = (type: number): number => (type === 1 ? 1 : type === 0 ? 2 : 4);

export class TetrisGame extends GameBase<TetrisState, TetrisPlacement> {
  readonly width: number;
  readonly height: number;
  readonly placementCap: number;
  private readonly pieceCap: number;
  private readonly bag: number[] = [];
  private grid: number[][];
  private piece: TetrisPiece | null = null;
  private piecesPlaced = 0;
  private linesCleared = 0;
  private terminal_ = false;

  constructor(config: TetrisGameConfig = {}) {
    super(config.id ?? 'tetris', config);
    this.width = config.width ?? 10;
    this.height = config.height ?? 10;
    this.placementCap = config.placementCap ?? 64;
    this.pieceCap = config.pieceCap ?? 100;
    this.grid = this.emptyGrid();
    this.spawn();
  }

  private emptyGrid(): number[][] {
    return Array.from({ length: this.height }, () => Array(this.width).fill(0));
  }

  protected override getInitialState(): TetrisState {
    return {
      grid: this.emptyGrid(),
      piece: null,
      piecesPlaced: 0,
      linesCleared: 0,
      terminal: false,
    };
  }

  protected override getStateId(state: TetrisState): string {
    return state.grid.map((row) => row.join('')).join('|') + `#${state.piece?.type ?? 'x'}`;
  }

  /** Bag-7 piece generator. */
  private nextType(): number {
    if (this.bag.length === 0) {
      this.bag.push(...shuffleInPlace([0, 1, 2, 3, 4, 5, 6], this.rng.source));
    }
    return this.bag.shift()!;
  }

  private collides(
    cells: Array<[number, number]>,
    row: number,
    col: number,
    grid: number[][]
  ): boolean {
    for (const [dr, dc] of cells) {
      const r = row + dr;
      const c = col + dc;
      if (c < 0 || c >= this.width || r >= this.height) return true;
      if (r >= 0 && grid[r]![c]) return true;
    }
    return false;
  }

  private landingRow(cells: Array<[number, number]>, col: number, grid: number[][]): number {
    let row = -this.height;
    while (!this.collides(cells, row + 1, col, grid)) row++;
    return row;
  }

  private spawn(): void {
    const type = this.nextType();
    const col = Math.floor((this.width - 1) / 2) - 1;
    const piece: TetrisPiece = { type, rot: 0, col, row: 0 };
    if (this.collides(cellsOf(type, 0), 0, col, this.grid)) {
      this.terminal_ = true;
      this.piece = null;
      return;
    }
    this.piece = piece;
  }

  /**
   * Deterministic placement enumeration (hard drop from every rotation × entry
   * column). Truncated at `placementCap` in enumeration order — documented
   * truncation (tuck/soft-drop placements under overhangs beyond one-step
   * lateral slides are not enumerated).
   */
  legalPlacements(state: TetrisState = this.state()): TetrisPlacement[] {
    if (state.terminal || !state.piece) return [];
    const { type } = state.piece;
    const placements: TetrisPlacement[] = [];
    for (let rot = 0; rot < rotationCount(type); rot++) {
      const cells = cellsOf(type, rot);
      const maxCol = maxScore(cells, ([, c]) => c);
      const minCol = minScore(cells, ([, c]) => c);
      for (let col = -minCol; col < this.width - maxCol; col++) {
        const row = this.landingRow(cells, col, state.grid);
        if (this.collides(cells, row, col, state.grid)) continue;
        placements.push(`place:r${rot}:c${col}`);
        if (placements.length >= this.placementCap) return placements;
      }
    }
    return placements;
  }

  override step(action: TetrisPlacement): GameOutcome {
    const state = this.state();
    const match = /^place:r(\d+):c(-?\d+)$/.exec(action);
    if (state.terminal || !state.piece || !match)
      return { reward: -1, terminal: true, info: { reason: 'illegal' } };
    const rot = Number(match[1]);
    const col = Number(match[2]);
    const cells = cellsOf(state.piece.type, rot);
    if (this.collides(cells, this.landingRow(cells, col, state.grid), col, state.grid))
      return { reward: -1, terminal: true, info: { reason: 'illegal' } };

    const row = this.landingRow(cells, col, state.grid);
    for (const [dr, dc] of cells) {
      const r = row + dr;
      const c = col + dc;
      if (r >= 0) this.grid[r]![c] = 1;
    }

    let cleared = 0;
    for (let r = this.height - 1; r >= 0; r--) {
      if (this.grid[r]!.every((v) => v === 1)) {
        this.grid.splice(r, 1);
        this.grid.unshift(Array(this.width).fill(0));
        cleared++;
        r++;
      }
    }
    this.linesCleared += cleared;
    this.piecesPlaced++;
    this.incrementStep();

    const lineReward = [0, 1, 3, 5, 8][cleared] ?? 8;
    const reward = clamp01(lineReward / 8);
    if (this.piecesPlaced >= this.pieceCap) {
      this.terminal_ = true;
      this.piece = null;
      return { reward, terminal: true, info: { pieceCap: true } };
    }
    this.spawn();
    return { reward, terminal: this.terminal_, info: { cleared } };
  }

  override isTerminal(state: TetrisState): boolean {
    return state.terminal;
  }

  override legalActions(state: TetrisState): TetrisPlacement[] {
    return this.legalPlacements(state);
  }

  override state(): TetrisState {
    return {
      grid: this.grid.map((row) => [...row]),
      piece: this.piece ? { ...this.piece } : null,
      piecesPlaced: this.piecesPlaced,
      linesCleared: this.linesCleared,
      terminal: this.terminal_,
    };
  }

  override observe(): Perception {
    return {
      stateId: this.getStateId(this.state()),
      features: {
        stackHeight: this.stackHeight(),
        holes: this.holes(),
        linesCleared: this.linesCleared,
        piecesPlaced: this.piecesPlaced,
      },
      confidence: 1,
      terminal: this.terminal_,
    };
  }

  override reset(): TetrisState {
    this.bag.length = 0;
    this.grid = this.emptyGrid();
    this.piece = null;
    this.piecesPlaced = 0;
    this.linesCleared = 0;
    this.terminal_ = false;
    this.stepCount = 0;
    this.spawn();
    return this.getInitialState();
  }

  private stackHeight(): number {
    for (let r = 0; r < this.height; r++)
      if (this.grid[r]!.some((v) => v === 1)) return this.height - r;
    return 0;
  }

  private holes(): number {
    let holes = 0;
    for (let c = 0; c < this.width; c++) {
      let seen = false;
      for (let r = 0; r < this.height; r++) {
        if (this.grid[r]![c]) seen = true;
        else if (seen) holes++;
      }
    }
    return holes;
  }

  stateKey(): string {
    return this.grid.map((row) => row.join('')).join('|') + `#${this.piece?.type ?? 'x'}`;
  }

  render(): string {
    const grid = this.grid.map((row) => [...row]);
    const piece = this.piece;
    if (piece) {
      const cells = cellsOf(piece.type, piece.rot);
      let row = piece.row;
      while (!this.collides(cells, row + 1, piece.col, this.grid)) row++;
      for (const [dr, dc] of cells) {
        const r = row + dr;
        const c = piece.col + dc;
        if (r >= 0 && r < this.height && !grid[r]![c]) grid[r]![c] = 2;
      }
    }
    return grid
      .map((row) => row.map((v) => (v === 1 ? '#' : v === 2 ? '>' : '.')).join(' '))
      .join('\n');
  }

  /** Deep copy for baseline lookahead. */
  clone(): TetrisGame {
    const copy = new TetrisGame({
      id: this.id,
      width: this.width,
      height: this.height,
      seed: 1,
      placementCap: this.placementCap,
      pieceCap: this.pieceCap,
    });
    copy.grid = this.grid.map((row) => [...row]);
    copy.piece = this.piece ? { ...this.piece } : null;
    copy.piecesPlaced = this.piecesPlaced;
    copy.linesCleared = this.linesCleared;
    copy.terminal_ = this.terminal_;
    copy.stepCount = this.stepCount;
    copy.bag.push(...this.bag);
    copy.rng = new SeededRNG(this.seed);
    for (let i = 0; i < this.stepCount; i++) copy.rng.next();
    return copy;
  }
}

export function createTetrisGame(config: TetrisGameConfig = {}): TetrisGame {
  return new TetrisGame(config);
}
