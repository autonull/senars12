/**
 * Genome Enum Definitions — All const arrays (values only, types derived).
 */

import { ENGINE_ORIGINS } from '@senars/util/origins';
import {
  TASK_BAG_KINDS,
  TASK_PUNCTUATION,
  TASK_PUNCTUATIONS,
  TASK_TYPES,
  TOLERANT_PUNCTUATIONS,
  taskTypeForPunctuation,
} from '@senars/schemas/task';

export const enums = {
  SOURCE_QUALITY: [
    'PRIMARY',
    'SECONDARY',
    'GENERAL',
    'TERTIARY',
    'LLM_PRIOR',
    'PEER_AGENT',
    'SELF_METTA',
  ] as const,
  AMBIGUITY_TYPES: [
    'parse',
    'intent',
    'term',
    'reference',
    'quantifier',
    'modal',
    'temporal',
    'negation',
  ] as const,
  AMBIGUITY_SEVERITIES: ['low', 'medium', 'high'] as const,
  DETECTED_INTENTS: ['chat', 'command', 'reasoning', 'learning'] as const,
  STIMULUS_SOURCES: ['user', 'llm', 'derivation', 'reflex', 'sensor'] as const,
  AUTONOMY_MODES: [
    'observe-only',
    'propose-only',
    'sandbox-execute',
    'low-risk-auto-merge',
    'human-approved-production',
  ] as const,
  AUTONOMITY_AUTHORITIES: ['system', 'human', 'external-governance'] as const,
  RISK_LEVELS: ['LOW', 'MEDIUM', 'HIGH'] as const,
  CAPABILITY_RISKS: ['low', 'medium', 'high'] as const,
  GAME_DOMAINS: ['external', 'self'] as const,
  REWARD_DOMAINS: [
    'external-reflex',
    'self-scheduler',
    'self-config-proposal',
    'self-patch-score',
    'self-explanation-rank',
  ] as const,
  RULE_CATEGORIES: [
    'core',
    'logic',
    'propositional',
    'higher-order',
    'comparison',
    'classical',
    'structural',
    'temporal',
    'procedural',
    'meta-cognitive',
    'variable',
  ] as const,
  RULE_PROVENANCE_KINDS: ['builtin', 'proposal', 'import'] as const,
  ENGINE_ORIGINS,
  PROPOSAL_KINDS: ['content', 'rule'] as const,
  ARTIFACT_KINDS: [
    'belief',
    'skill',
    'faculty',
    'rule',
    'plan',
    'concept',
    'policy',
    'approval-logic',
    'sandbox-config',
    'reward-functions',
    'autonomy-mode',
    'kernel-gates',
    'capability-registry',
    'risk-thresholds',
    'mission-overlay',
    'head',
    'doc',
  ] as const,
  // Governance-owned kinds (S2d step 5): admissible/updatable only by
  // governance actors — protected repertoire rows (C24).
  ARTIFACT_PROTECTED_KINDS: [
    'policy',
    'approval-logic',
    'sandbox-config',
    'reward-functions',
    'autonomy-mode',
    'kernel-gates',
    'capability-registry',
    'risk-thresholds',
    'doc',
  ] as const,
  ARTIFACT_STATUSES: [
    'candidate',
    'validated',
    'admitted',
    'active',
    'review',
    'demoted',
    'retired',
    'quarantined',
  ] as const,
  PROPOSAL_REJECTIONS: [
    'schema-version',
    'stale-revision',
    'evicted-reference',
    'queue-overflow',
    'cancelled',
    'failed-schema',
    'effect-barred',
    'unknown-mutation-class',
    'trust-floor',
    'budget',
    'policy',
    'cosign-expired',
    'validation',
  ] as const,
  BUDGET_SCOPE_IDS: [
    'derivations',
    'premises',
    'candidate-derivations',
    'proposal-application',
    'control-work',
    'decision-derivations',
  ] as const,
  BUDGET_TYPES: ['cycles', 'depth', 'memory', 'llm'] as const,
  TERMINATION_REASONS: [
    'cycle-budget',
    'depth-budget',
    'memory-budget',
    'llm-budget',
    'deadline',
    'backpressure',
    'aborted',
    'completed',
  ] as const,
  BUDGET_OPERATIONS: [
    'nal-step',
    'lm-call',
    'memory-op',
    'derivation-depth',
    'systemone-judgment',
    'derivation',
    'premise-selection',
    'candidate-derivation',
    'proposal-application',
    'control-work',
    'decision-derivation',
  ] as const,
  GATE_NAMES: ['perception', 'action', 'reward', 'budget'] as const,
  REWARD_TYPES: [
    'extrinsic',
    'intrinsic',
    'derivation-depth-reduction',
    'self-model-accuracy',
    'contradiction-reduction',
  ] as const,
  REWARD_TARGET_TYPES: [
    'attention-priority',
    'policy-weights',
    'truth-frequency',
    'truth-confidence',
  ] as const,
  VIOLATION_TYPES: [
    'unauthorized-tool',
    'budget-exceeded',
    'epistemic-firewall',
    'sandbox-escape',
    'self-mod-unauthorized',
  ] as const,
  SEVERITY_LEVELS: ['warn', 'block', 'quarantine'] as const,
  SELF_IMPROVEMENT_KINDS: [
    'knob-tune',
    'focus-weight',
    'strategy-switch',
    'schema-promotion',
    'patch-apply',
    'test-generate',
    'schema-evolution',
    'metta-rule-adoption',
  ] as const,
  GOVERNANCE_ACTIONS: ['AUTO_MERGE', 'CREATE_PR', 'REQUIRE_HUMAN_REVIEW', 'REJECT'] as const,
  GOVERNANCE_DECISIONS: [
    'AUTO_MERGED',
    'PR_CREATED',
    'HUMAN_REVIEW_REQUIRED',
    'REJECTED',
  ] as const,
  GOVERNANCE_DECIDED_BY: ['governance-runner', 'human-reviewer', 'security-team'] as const,
  ACTIVATION_SOURCES: ['perception', 'goal', 'derivation', 'decay', 'associative'] as const,
  KERNEL_CONTROL_STATES: ['running', 'paused', 'stepping'] as const,
  CONFLICT_TYPES: ['frequency', 'semantic'] as const,
  HEALTH_STATUSES: ['healthy', 'degraded', 'stuck', 'crashed'] as const,
  SHADOW_SOURCES: ['llm', 'bridge-llm'] as const,
  STAMP_TYPES: ['standard', 'provisional'] as const,
  EGRESS_GATES: ['groundedness', 'risk'] as const,
  INDEPENDENCE: ['independent', 'dependent', 'unknown'] as const,
} as const;

export type Enums = typeof enums;

export {
  TASK_BAG_KINDS,
  TASK_PUNCTUATION,
  TASK_PUNCTUATIONS,
  TASK_TYPES,
  TOLERANT_PUNCTUATIONS,
  taskTypeForPunctuation,
};

/** Generate the enum section of the schema module. */
export function generateEnums(): string[] {
  const lines: string[] = [];
  lines.push('// ============================================================================');
  lines.push('// ENUMS');
  lines.push('// ============================================================================');
  lines.push('');

  // ENGINE_ORIGINS is imported from @senars/util/origins (canonical location)
  lines.push("import { ENGINE_ORIGINS, type EngineOrigin } from '@senars/util/origins';");
  // Task vocabulary imported from @senars/schemas/task (canonical location)
  lines.push(
    "import { TASK_TYPES, TASK_BAG_KINDS, TASK_PUNCTUATIONS, TOLERANT_PUNCTUATIONS, TASK_PUNCTUATION, taskTypeForPunctuation, TaskTypeSchema, TaskBagKindSchema, TaskPunctuationSchema, TolerantPunctuationSchema, type TaskType, type TaskBagKind, type TaskPunctuation, type TolerantPunctuation } from '@senars/schemas/task';"
  );
  lines.push('');

  for (const [name, values] of Object.entries(enums)) {
    if (name === 'ENGINE_ORIGINS') continue; // Imported from canonical location
    const typeName = name.replace(/S$/, '').replace(/_/g, '_');
    // Special case: AMBIGUITY_SEVERITIES -> AMBIGUITY_SEVERITY (not AMBIGUITY_SEVERITIE)
    const finalTypeName = name === 'AMBIGUITY_SEVERITIES' ? 'AMBIGUITY_SEVERITY' : typeName;
    lines.push(`export const ${name} = ${JSON.stringify(values, null, 2)} as const;`);
    lines.push(`export type ${finalTypeName} = (typeof ${name})[number];`);
    lines.push('');
  }

  // Re-export ENGINE_ORIGINS type for compatibility
  lines.push('export type ENGINE_ORIGIN = EngineOrigin;');
  // Re-export task vocabulary types for compatibility
  lines.push('export type TASK_TYPE = TaskType;');
  lines.push('export type TASK_BAG_KIND = TaskBagKind;');
  lines.push('export type TOLERANT_PUNCTUATION = TolerantPunctuation;');
  lines.push('');

  return lines;
}
