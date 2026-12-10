import { createDerivedTask, toRuleInput } from '@senars/reason/inference-utils';
import type { RuleEngine } from '@senars/rules/types';
import type { Task } from '@senars/types';
import { Strategy } from '../base';
import type { DerivationContext, DerivationStrategy } from '../types';

export class DefaultDerivation extends Strategy implements DerivationStrategy {
  constructor(
    name = 'default',
    description = 'Iterate all secondaries, fire sync rules per pair, stage model-backed work'
  ) {
    super(name, description);
  }

  async *derive(
    primary: Task,
    secondaries: Task[],
    processor: RuleEngine,
    ctx: DerivationContext
  ): AsyncGenerator<Task> {
    const p1 = toRuleInput(primary);
    // The cycle deadline is checked between pairs and between yields, and
    // threaded into each pair's rule sweep (checked between rules): a
    // concept whose pairs all derive nothing never reaches the cycle's own
    // check, so without this the step bound was advisory (TODO17 S4/S5).
    const outOfTime = () => ctx.deadlineMs !== undefined && Date.now() > ctx.deadlineMs;

    if (secondaries.length > 0) {
      for (const secondary of secondaries) {
        if (ctx.signal?.aborted || outOfTime()) return;
        const p2 = toRuleInput(secondary);

        for (const result of processor.processSync(p1, p2, ctx.deadlineMs)) {
          if (outOfTime()) return;
          yield createDerivedTask(result);
        }
        processor.stageModelRuleWork(p1, p2);
      }
    } else if (ctx.singlePremiseEnabled) {
      processor.stageModelRuleWork(p1);
    }
  }
}

export const defaultDerivation = () => new DefaultDerivation();
