import type { RuleId } from '@senars/kernel/step';
import { NAL_RULES, RULE_TABLE } from './table';

/** Rule IDs required for a complete rule table. */
export const EXPECTED_RULE_IDS: readonly RuleId[] = [
  'deduction',
  'induction',
  'abduction',
  'revision',
  'comparison',
  'analogy',
  'resemblance',
  'negation',
  'conversion_inheritance',
  'conversion_similarity',
  'structural_deduction',
  'prediction',
  'postdiction',
  'higher_order_deduction',
  'variable_introduction',
  'introspection',
];

/** Check a rule table and rule list for missing or duplicate rule IDs. */
export function checkRuleTable<T extends { id: string }>(
  table: Map<string, T>,
  rules: readonly T[],
  expectedIds: readonly string[] = EXPECTED_RULE_IDS
): { complete: boolean; missing: string[]; duplicates: string[] } {
  const missing = expectedIds.filter((id) => !table.has(id));
  const seen = new Set<string>();
  const duplicates: string[] = [];
  for (const rule of rules) {
    if (seen.has(rule.id)) duplicates.push(rule.id);
    seen.add(rule.id);
  }
  return { complete: missing.length === 0 && duplicates.length === 0, missing, duplicates };
}

/** Verify rule table completeness. */
export function verifyRuleTable(): { complete: boolean; missing: RuleId[]; duplicates: RuleId[] } {
  return checkRuleTable(RULE_TABLE, NAL_RULES);
}
