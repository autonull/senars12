import { SenarsError } from '@senars/errors/senars-error';
import { type Term, TermBuilder } from '@senars/index';

export type RewardLevel = 'high' | 'neutral' | 'low';

export const rewardLevel = (reward: number): RewardLevel =>
  reward > 0 ? 'high' : reward < 0 ? 'low' : 'neutral';

/** `reward_<level> --> achieved` — the epistemic representation of a realized reward. */
export const rewardBeliefTerm = (reward: number): Term => {
  const level = rewardLevel(reward);
  const term = TermBuilder.inheritance(
    TermBuilder.atom(`reward_${level}`),
    TermBuilder.atom('achieved')
  );
  if (!term)
    throw new SenarsError(`Invalid inheritance: reward_${level} --> achieved`, 'VALIDATION_ERROR');
  return term;
};
