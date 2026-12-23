import type { GameState } from '../habitat';

export const defaultTermination = (state: GameState): { terminated: boolean; reason: string } => ({
  terminated: state.step >= 1000,
  reason: 'maxSteps',
});