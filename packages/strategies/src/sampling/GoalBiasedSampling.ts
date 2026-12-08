import type { Concept } from '@senars/memory/concept';
import type { MemoryView } from '@senars/memory/view';
import { containsSubterm, type Term } from '@senars/terms';
import { Strategy } from '../base';
import type { SamplingStrategy } from '../types';
import { rankedSample } from './scored';

export class GoalBiasedSampling extends Strategy implements SamplingStrategy {
  constructor() {
    super('goal-biased', 'Boost concepts related to active goals');
  }

  sample(memory: MemoryView, count: number): Concept[] {
    return rankedSample(memory.conceptValues(), count, this.goalBiasScore(memory.getGoals()));
  }

  private goalBiasScore(goals: readonly { term: Term }[]): (c: Concept) => number {
    return (c: Concept) =>
      c.priority *
      (goals.some((g) => containsSubterm(c.term, g.term) || containsSubterm(g.term, c.term))
        ? 1.5
        : 1.0);
  }
}

export const goalBiasedSampling = () => new GoalBiasedSampling();