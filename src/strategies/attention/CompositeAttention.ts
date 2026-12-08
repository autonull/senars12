import { safeRatio, sumBy } from '@senars/util/numeric';
import type { Concept } from '@senars/memory/concept';
import type { MemoryView } from '@senars/memory/view';
import { ConfigurationError } from '@senars/types';
import { ConfigurableStrategy } from '../base';
import { type Composable, createWeightedMeanComposite } from '../composite';
import type { AttentionContext, AttentionModel } from '../types';

export interface WeightedAttention {
  model: AttentionModel;
  weight: number;
}

export interface CompositeAttentionConfig {
  models: WeightedAttention[];
}

/**
 * A composite attention model using the generic weighted-mean composite
 * for `prime` and `decay`, and delegating `tick` to all members.
 */
export class CompositeAttention
  extends ConfigurableStrategy<CompositeAttentionConfig>
  implements AttentionModel
{
  private readonly primeComposite: Composable<[Concept, AttentionContext], number>;
  private readonly decayComposite: Composable<[Concept, number, number], number>;
  private readonly members: AttentionModel[];

  constructor(models: WeightedAttention[]) {
    if (models.length === 0) {
      throw new ConfigurationError('CompositeAttention needs at least one model');
    }
    const total = sumBy(models, (m) => m.weight);
    if (!(total > 0)) {
      throw new ConfigurationError('CompositeAttention needs at least one positive weight');
    }

    const config = { models };
    super('composite', 'Weighted mean of several attention models', config);

    this.members = models.map((m) => m.model);

    // Build weighted-mean composites for prime and decay
    const weightedMembers: Array<
      Composable<[Concept, AttentionContext], number> & { weight: number }
    > = models.map((m) => ({
      weight: m.weight,
      execute: ([concept, ctx]) => m.model.prime(concept, ctx),
      metadata: {
        name: m.model.metadata?.name ?? 'unknown',
        description: m.model.metadata?.description ?? '',
      },
    }));

    const weightedDecayMembers: Array<
      Composable<[Concept, number, number], number> & { weight: number }
    > = models.map((m) => ({
      weight: m.weight,
      execute: ([concept, cycles, rate]) => m.model.decay(concept, cycles, rate),
      metadata: {
        name: m.model.metadata?.name ?? 'unknown',
        description: m.model.metadata?.description ?? '',
      },
    }));

    this.primeComposite = createWeightedMeanComposite(weightedMembers, {
      name: 'composite-prime',
      description: 'Weighted mean of attention prime',
    });

    this.decayComposite = createWeightedMeanComposite(weightedDecayMembers, {
      name: 'composite-decay',
      description: 'Weighted mean of attention decay',
    });
  }

  prime(concept: Concept, ctx: AttentionContext): number {
    return this.primeComposite.execute([concept, ctx]);
  }

  decay(concept: Concept, cycles: number, rate: number): number {
    return this.decayComposite.execute([concept, cycles, rate]);
  }

  tick(memory: MemoryView, cycleCount: number): void {
    for (const model of this.members) model.tick(memory, cycleCount);
  }
}

export const compositeAttention = (models: WeightedAttention[]) => new CompositeAttention(models);