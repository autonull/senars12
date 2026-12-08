import type { Concept } from '@senars/memory/concept';
import type { MemoryView } from '@senars/memory/view';
import { Strategy } from '../base';
import type { SamplingStrategy } from '../types';

export class PrioritySampling extends Strategy implements SamplingStrategy {
  constructor() {
    super('priority', 'Priority-weighted sampling (current default)');
  }

  sample(memory: MemoryView, count: number): Concept[] {
    return memory.topConcepts(count);
  }
}

export const prioritySampling = () => new PrioritySampling();