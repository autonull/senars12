import { rankBy } from '@senars/util/collections';
import type { RuleEngine } from '@senars/rules/types';
import { sharesSymbol } from '@senars/terms';
import type { Task } from '@senars/types';
import type { DerivationContext } from '../types';
import { DefaultDerivation } from './DefaultDerivation';

export class FocusedDerivation extends DefaultDerivation {
  constructor() {
    super('focused', 'Prioritize high-relevance secondaries');
  }

  override async *derive(
    primary: Task,
    secondaries: Task[],
    processor: RuleEngine,
    ctx: DerivationContext
  ): AsyncGenerator<Task> {
    // Scored once each, not once per comparison: `sharesSymbol` walks both term
    // trees. rankBy is stable, so equal scores keep the order they arrived in.
    const ranked = rankBy(
      secondaries,
      (task) => task.budget.priority + this.sharedAtomScore(primary, task)
    );
    yield* super.derive(primary, ranked, processor, ctx);
  }

  private sharedAtomScore(a: Task, b: Task): number {
    return sharesSymbol(a.term, b.term) ? 1 : 0;
  }
}

export const focusedDerivation = () => new FocusedDerivation();