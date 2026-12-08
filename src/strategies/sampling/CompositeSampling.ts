import type { Concept } from '@senars/memory/concept';
import type { MemoryView } from '@senars/memory/view';
import { ConfigurableStrategy } from '../base';
import { type Composable, createCappedUnionByTerm } from '../composite';
import type { ComponentMetadata, SamplingStrategy } from '../types';

interface CompositeSamplingConfig {
  samplers: SamplingStrategy[];
}

/**
 * Union of several sampling strategies: each proposes `count` concepts, the
 * union is deduped by term identity and the highest-priority claim per term
 * wins, then the whole union is cut back to `count`.
 */
export class CompositeSampling
  extends ConfigurableStrategy<CompositeSamplingConfig>
  implements SamplingStrategy
{
  constructor(samplers: SamplingStrategy[]) {
    super('composite', 'Union of several sampling strategies', { samplers });
  }

  sample(memory: MemoryView, count: number): Concept[] {
    if (count <= 0) return [];
    const composables: Composable<[MemoryView, number], Concept[]>[] = this.config.samplers.map(
      (sampler) => ({
        metadata: { name: sampler.metadata.name, description: sampler.metadata.description },
        execute([mem, cnt]) {
          if (cnt <= 0) return [];
          return sampler.sample(mem, cnt);
        },
      })
    );
    const composite = createCappedUnionByTerm(composables, (c) => c.priority, count, {
      name: 'composite',
      description: 'Capped union of sampling strategies',
    });
    return composite.execute([memory, count]);
  }
}

export const compositeSampling = (samplers: SamplingStrategy[]) => new CompositeSampling(samplers);