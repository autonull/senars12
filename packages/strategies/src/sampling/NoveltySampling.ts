import type { Concept } from '@senars/memory/concept';
import type { MemoryView } from '@senars/memory/view';
import { Strategy } from '../base';
import type { SamplingStrategy } from '../types';
import { rankedSample } from './scored';

export class NoveltySampling extends Strategy implements SamplingStrategy {
  constructor() {
    super('novelty', 'Bias toward least-recently-accessed concepts');
  }

  sample(memory: MemoryView, count: number): Concept[] {
    return rankedSample(memory.conceptValues(), count, (c) => -(c.lastAccessedAt ?? 0));
  }
}

export const noveltySampling = () => new NoveltySampling();