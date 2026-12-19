import type { Game } from '@senars/game/Game';
import type { HabitatState, HabitatAction, HabitatConfig } from '../habitat';

export interface GameEntityProps extends Map<string, unknown> {
  gameInstance: Game<any, any>;
  gameType: string;
  perception: unknown;
  gameState: unknown;
}

export interface TransitionFn {
  (state: HabitatState, action: HabitatAction, config: HabitatConfig): HabitatState;
}

export interface RewardFn {
  (state: HabitatState, action: HabitatAction, nextState: HabitatState, config: HabitatConfig): number;
}

export interface TerminationFn {
  (state: HabitatState): { terminated: boolean; reason: string };
}

export interface GameTransitionDef {
  name: string;
  transition: TransitionFn;
  reward: RewardFn;
  termination?: TerminationFn;
}