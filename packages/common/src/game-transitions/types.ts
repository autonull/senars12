import type { Game } from '@senars/game/Game';
import type { GameState, GameAction, GameConfig } from '../habitat';

export interface GameEntityProps extends Map<string, unknown> {
  gameInstance: Game<any, any>;
  gameType: string;
  perception: unknown;
  gameState: unknown;
}

export interface TransitionFn {
  (state: GameState, action: GameAction, config: GameConfig): GameState;
}

export interface RewardFn {
  (state: GameState, action: GameAction, nextState: GameState, config: GameConfig): number;
}

export interface TerminationFn {
  (state: GameState): { terminated: boolean; reason: string };
}

export interface GameTransitionDef {
  name: string;
  transition: TransitionFn;
  reward: RewardFn;
  termination?: TerminationFn;
}