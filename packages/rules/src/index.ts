// Meta-rules with AIKR bounds

// The loaded table (TODO29.a §5.10)
export { loadBuiltinTable } from './impls/builtin-table';
export {
  buildMetaRules,
  getMetaBudgetStatus,
  initializeMetaReasoning,
  META_AIKR_BOUNDS,
  META_REASONING_BELIEFS,
  META_RULES_NARSESE,
  registerMetaRules,
  shouldActivateMetaReasoning,
} from './impls/meta-rules';
export { NALRuleEngine, createNALRuleEngine } from '@senars/logics/nal/rules/engine';
export { RuleProcessor } from './impls/processor';
export { RuleIndex } from './impls/RuleIndex';
export { rankDerivations } from './impls/ranking';
export type { RecorderOptions } from './impls/recorder';
export { DerivationRecorder, inferRuleCategory, ProofStreamRing } from './impls/recorder';
export type { RuleBodies, RuleLoadFault } from './impls/rule-table';
export {
  builtinEntries,
  diffArtifacts,
  RuleTableError,
  RuleTableStore,
  resolveTable,
  tableArtifact,
} from './impls/rule-table';
// Rule sets
export {
  BUILTIN_DECLARATIONS,
  DISABLED_RULES,
  NAL_EXTENDED_RULES,
  NALExtendedRules,
  NALRules,
  RULE_BODIES,
} from './impls/rules-dsl';
// Rule contract
export type {
  InferenceTable,
  RegisteredRule,
  RuleDef,
  RuleEngine,
  RuleFn,
  RuleInput,
  RulePattern,
  RuleResult,
  TruthFn,
} from './types';
export { createRulePattern } from './types';
// Verifier truth table (independent of engine)
export {
  BINARY_TRUTH,
  resolveTruthFn,
  UNARY_TRUTH,
  VERIFIER_TRUTH_TABLE,
} from './verifier-truth-table';
