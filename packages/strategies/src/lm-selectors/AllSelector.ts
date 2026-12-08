import type { ModelRule } from '@senars/rules/types';
import { Strategy } from '../base';
import type { ModelRuleSelectionContext, ModelRuleSelector } from '../types';

export class AllSelector extends Strategy implements ModelRuleSelector {
  constructor() {
    super('all', 'Fire all eligible LM rules');
  }

  select(rules: ModelRule[], _ctx: ModelRuleSelectionContext): ModelRule[] {
    return rules;
  }
}

export const allSelector = () => new AllSelector();