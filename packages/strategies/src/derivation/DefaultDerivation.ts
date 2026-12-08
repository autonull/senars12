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

    if (secondaries.length > 0) {
      for (const secondary of secondaries) {
        if (ctx.signal?.aborted) return;
        const p2 = toRuleInput(secondary);

        for (const result of processor.processSync(p1, p2)) yield createDerivedTask(result);
        processor.stageModelRuleWork(p1, p2);
      }
    } else if (ctx.singlePremiseEnabled) {
      processor.stageModelRuleWork(p1);
    }
  }
}

export const defaultDerivation = () => new DefaultDerivation();