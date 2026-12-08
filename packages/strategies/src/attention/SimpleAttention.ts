import { forget } from '@senars/util/numeric';
import type { Concept } from '@senars/memory/concept';
import type { MemoryView } from '@senars/memory/view';
import { ConfigurableStrategy } from '../base';
import type { AttentionContext, AttentionModel } from '../types';

export class SimpleAttention
  extends ConfigurableStrategy<{ boost: number }>
  implements AttentionModel
{
  constructor(
    boost = 0.3,
    name = 'simple',
    description = 'Fixed boost on prime, exponential decay'
  ) {
    super(name, description, { boost });
  }

  prime(_concept: Concept, _ctx: AttentionContext): number {
    return this.config.boost;
  }

  decay(concept: Concept, _cycles: number, baseDecayRate: number): number {
    return forget(concept.priority, baseDecayRate);
  }

  tick(_memory: MemoryView, _cycleCount: number): void {}
}

export const simpleAttention = (boost = 0.3) => new SimpleAttention(boost);