import type { Concept } from '@senars/memory/concept';
import type { MemoryView } from '@senars/memory/view';
import { Strategy } from '../base';
import type { SamplingStrategy } from '../types';
import { stratifiedSample } from './scored';

export class DiverseSampling extends Strategy implements SamplingStrategy {
  constructor() {
    super('diverse', 'Stratified sample across priority bands');
  }

  sample(memory: MemoryView, count: number): Concept[] {
    return stratifiedSample(memory.conceptValues(), count, (c) => c.priority);
  }
}

export const diverseSampling = () => new DiverseSampling();