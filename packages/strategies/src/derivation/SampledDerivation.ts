import { shareOf } from '@senars/util/collections';
import { ambientRng, shuffleInPlace } from '@senars/util/random';
import type { RuleEngine } from '@senars/rules/types';
import type { Task } from '@senars/types';
import type { RandomSource } from '@senars/util/primitives';
import type { DerivationContext } from '../types';
import { DefaultDerivation } from './DefaultDerivation';

export class SampledDerivation extends DefaultDerivation {
  override readonly metadata = { name: 'sampled', description: 'Random subset of secondaries' };

  constructor(
    private readonly rng: RandomSource = ambientRng,
    /** Fraction of secondaries to draw; the rest is the budget the slot gives back. */
    private readonly fraction = 0.3
  ) {
    super();
  }

  override async *derive(
    primary: Task,
    secondaries: Task[],
    processor: RuleEngine,
    ctx: DerivationContext
  ): AsyncGenerator<Task> {
    const pool = shuffleInPlace([...secondaries], this.rng);
    yield* super.derive(primary, shareOf(pool, this.fraction, 1), processor, ctx);
  }
}

export const sampledDerivation = (fraction = 0.3, rng = ambientRng) => new SampledDerivation(rng, fraction);