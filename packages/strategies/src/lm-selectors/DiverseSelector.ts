import { groupBy, perPart, selectTopN } from '@senars/util/collections';
import type { ModelRule } from '@senars/rules/types';
import { Strategy } from '../base';
import type { ModelRuleSelectionContext, ModelRuleSelector } from '../types';

export class DiverseSelector extends Strategy implements ModelRuleSelector {
  constructor() {
    super('diverse', 'One per category, then round-robin');
  }

  select(rules: ModelRule[], ctx: ModelRuleSelectionContext): ModelRule[] {
    const byCat = groupBy(rules, (r) => r.category ?? 'general');
    const perCat = perPart(ctx.maxRules, byCat.size);
    return selectTopN(
      [...byCat.values()].flatMap((cat) => selectTopN(cat, perCat, (rule) => rule.priority)),
      ctx.maxRules,
      (rule) => rule.priority
    );
  }
}

export const diverseSelector = () => new DiverseSelector();