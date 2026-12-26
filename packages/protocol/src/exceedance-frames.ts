import { nonEmpty } from '@senars/config/boundary';
import { z } from 'zod';
import {
  BudgetDecisionSchema,
  DelegationPlanSchema,
  DelegationRoleSchema,
  FeedbackRatingSchema,
  ImprovementProposalSchema,
  LearningFeedbackSchema,
  LearningStatsSchema,
  NalTransformResultSchema,
  RunBudgetSchema,
  SourcePatchSchema,
} from './exceedance';

const strict = <K extends string, S extends z.ZodRawShape>(type: K, shape: S) =>
  z.object({ type: z.literal(type), ...shape }).strict();

export const LearningFeedbackMsg = strict('learning.feedback', {
  runId: z.string().optional(),
  rating: FeedbackRatingSchema,
  note: z.string().max(500).optional(),
});
export type LearningFeedbackMsg = z.infer<typeof LearningFeedbackMsg>;

export const LearningProposalsMsg = strict('learning.proposals', {});
export type LearningProposalsMsg = z.infer<typeof LearningProposalsMsg>;

export const LearningDecideMsg = strict('learning.decide', {
  id: z.string(),
  decision: z.enum(['apply', 'reject']),
});
export type LearningDecideMsg = z.infer<typeof LearningDecideMsg>;

export const DelegationRolesMsg = strict('delegation.roles', {});
export type DelegationRolesMsg = z.infer<typeof DelegationRolesMsg>;

export const DelegationListMsg = strict('delegation.list', {});
export type DelegationListMsg = z.infer<typeof DelegationListMsg>;

export const DelegationDispatchMsg = strict('delegation.dispatch', {
  parentId: z.string().optional(),
  role: DelegationRoleSchema,
  task: nonEmpty.max(1000),
});
export type DelegationDispatchMsg = z.infer<typeof DelegationDispatchMsg>;

export const CognitionMettaEvalMsg = strict('cognition.metta.eval', {
  query: nonEmpty.max(2000),
});
export type CognitionMettaEvalMsg = z.infer<typeof CognitionMettaEvalMsg>;

export const CognitionNalTransformMsg = strict('cognition.nal.transform', {
  premises: z.array(nonEmpty.max(500)).length(2),
  rule: z.enum(['deduce', 'revise']).default('deduce'),
});
export type CognitionNalTransformMsg = z.infer<typeof CognitionNalTransformMsg>;

export const GovernanceBudgetMsg = strict('governance.budget', { runId: z.string().optional() });
export type GovernanceBudgetMsg = z.infer<typeof GovernanceBudgetMsg>;

export const GovernanceDecisionsMsg = strict('governance.decisions', {});
export type GovernanceDecisionsMsg = z.infer<typeof GovernanceDecisionsMsg>;

export const SelfModProposeMsg = strict('selfmod.propose', {
  patch: SourcePatchSchema,
  rationale: z.string().max(500).optional(),
});
export type SelfModProposeMsg = z.infer<typeof SelfModProposeMsg>;

export const SelfModStatusMsg = strict('selfmod.status', {});
export type SelfModStatusMsg = z.infer<typeof SelfModStatusMsg>;

export const LearningFeedbackRecordedMsg = strict('learning.feedbackRecorded', {
  feedback: LearningFeedbackSchema,
  proposal: ImprovementProposalSchema.optional(),
  stats: LearningStatsSchema,
});
export type LearningFeedbackRecordedMsg = z.infer<typeof LearningFeedbackRecordedMsg>;

export const LearningProposalsListedMsg = strict('learning.proposalsListed', {
  proposals: z.array(ImprovementProposalSchema),
  stats: LearningStatsSchema,
});
export type LearningProposalsListedMsg = z.infer<typeof LearningProposalsListedMsg>;

export const LearningDecidedMsg = strict('learning.decided', {
  proposal: ImprovementProposalSchema.optional(),
});
export type LearningDecidedMsg = z.infer<typeof LearningDecidedMsg>;

export const DelegationRolesListedMsg = strict('delegation.rolesListed', {
  roles: z.array(DelegationRoleSchema),
});
export type DelegationRolesListedMsg = z.infer<typeof DelegationRolesListedMsg>;

export const DelegationListedMsg = strict('delegation.listed', {
  delegations: z.array(z.object({ plan: DelegationPlanSchema, status: z.string() })),
});
export type DelegationListedMsg = z.infer<typeof DelegationListedMsg>;

export const DelegationDispatchedMsg = strict('delegation.dispatched', {
  plan: DelegationPlanSchema,
});
export type DelegationDispatchedMsg = z.infer<typeof DelegationDispatchedMsg>;

export const CognitionMettaEvaluatedMsg = strict('cognition.mettaEvaluated', {
  query: z.string(),
  result: z.string().optional(),
  error: z.string().optional(),
});
export type CognitionMettaEvaluatedMsg = z.infer<typeof CognitionMettaEvaluatedMsg>;

export const CognitionNalTransformedMsg = strict('cognition.nalTransformed', {
  result: NalTransformResultSchema,
});
export type CognitionNalTransformedMsg = z.infer<typeof CognitionNalTransformedMsg>;

export const GovernanceBudgetedMsg = strict('governance.budgeted', {
  runId: z.string(),
  budget: RunBudgetSchema,
  decisions: z.array(BudgetDecisionSchema),
});
export type GovernanceBudgetedMsg = z.infer<typeof GovernanceBudgetedMsg>;

export const GovernanceDecisionsListedMsg = strict('governance.decisionsListed', {
  decisions: z.array(BudgetDecisionSchema),
});
export type GovernanceDecisionsListedMsg = z.infer<typeof GovernanceDecisionsListedMsg>;

export const SelfModProposedMsg = strict('selfmod.proposed', {
  proposal: ImprovementProposalSchema,
});
export type SelfModProposedMsg = z.infer<typeof SelfModProposedMsg>;

export const SelfModStatusListedMsg = strict('selfmod.statusListed', {
  enabled: z.boolean(),
  allowedPaths: z.array(z.string()),
});
export type SelfModStatusListedMsg = z.infer<typeof SelfModStatusListedMsg>;
