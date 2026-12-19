import type { HabitatState } from '../habitat';

export const defaultTermination = (state: HabitatState): { terminated: boolean; reason: string } => ({
  terminated: state.step >= 1000,
  reason: 'maxSteps',
});