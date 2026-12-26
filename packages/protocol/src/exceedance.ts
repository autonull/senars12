import { z } from 'zod';

export const FeedbackRatingSchema = z.enum(['up', 'down']);
export type FeedbackRating = z.infer<typeof FeedbackRatingSchema>;

export const LearningFeedbackSchema = z.object({
  id: z.string(),
  at: z.number(),
  runId: z.string().optional(),
  rating: FeedbackRatingSchema,
  note: z.string().optional(),
});
export type LearningFeedback = z.infer<typeof LearningFeedbackSchema>;

export const SourcePatchSchema = z.object({
  file: z.string(),
  contents: z.string(),
});
export type SourcePatch = z.infer<typeof SourcePatchSchema>;

export const ShadowCiResultSchema = z.object({
  ok: z.boolean(),
  diff: z.string().optional(),
  passed: z.number().optional(),
  failed: z.number().optional(),
  total: z.number().optional(),
  typecheckPassed: z.boolean().optional(),
  lintPassed: z.boolean().optional(),
  error: z.string().optional(),
});
export type ShadowCiResult = z.infer<typeof ShadowCiResultSchema>;

export const ImprovementProposalSchema = z.object({
  id: z.string(),
  at: z.number(),
  kind: z.enum(['prompt', 'config', 'component']),
  title: z.string(),
  rationale: z.string(),
  confidence: z.number(),
  status: z.enum(['proposed', 'applied', 'rejected']),
  evidence: z.array(z.string()),
  patch: SourcePatchSchema.optional(),
  shadow: ShadowCiResultSchema.optional(),
});
export type ImprovementProposal = z.infer<typeof ImprovementProposalSchema>;

export const LearningStatsSchema = z.object({
  feedback: z.number(),
  proposed: z.number(),
  applied: z.number(),
  rejected: z.number(),
});
export type LearningStats = z.infer<typeof LearningStatsSchema>;

export const DelegationRoleSchema = z.enum(['researcher', 'critic', 'executor']);
export type DelegationRole = z.infer<typeof DelegationRoleSchema>;

export const DelegationPlanSchema = z.object({
  parentId: z.string(),
  childId: z.string(),
  role: DelegationRoleSchema,
  task: z.string(),
  depth: z.number(),
  maxSteps: z.number(),
  instruction: z.string(),
});
export type DelegationPlan = z.infer<typeof DelegationPlanSchema>;

export const NalTransformResultSchema = z.object({
  rule: z.enum(['deduce', 'revise']),
  derived: z.string(),
  truth: z.object({ f: z.number(), c: z.number() }),
  evidence: z.array(z.string()),
});
export type NalTransformResult = z.infer<typeof NalTransformResultSchema>;

export const RunBudgetSchema = z.object({
  maxSteps: z.number(),
  maxTokens: z.number(),
  usedSteps: z.number(),
  usedTokens: z.number(),
  pressure: z.number(),
});
export type RunBudget = z.infer<typeof RunBudgetSchema>;

export const BudgetDecisionSchema = z.object({
  at: z.number(),
  runId: z.string(),
  kind: z.enum(['budget.allow', 'budget.warn', 'budget.deny']),
  reason: z.string(),
});
export type BudgetDecision = z.infer<typeof BudgetDecisionSchema>;

export interface AgentExceedanceOps {
  learning: {
    feedback(input: { runId?: string; rating: FeedbackRating; note?: string }): Promise<{
      feedback: LearningFeedback;
      proposal?: ImprovementProposal;
      stats: LearningStats;
    }>;
    proposals(): Promise<{ proposals: readonly ImprovementProposal[]; stats: LearningStats }>;
    decide(id: string, decision: 'apply' | 'reject'): Promise<ImprovementProposal | undefined>;
  };
  delegation: {
    roles(): readonly DelegationRole[];
    list(): readonly { plan: DelegationPlan; status: string }[];
    dispatch(input: { parentId?: string; role: DelegationRole; task: string }): Promise<DelegationPlan>;
  };
  cognition: {
    evalMetta(query: string): Promise<{ query: string; result?: string; error?: string }>;
    transformNal(
      premises: readonly string[],
      rule?: 'deduce' | 'revise'
    ): Promise<NalTransformResult>;
  };
  governance: {
    budget(runId?: string): Promise<{ runId: string; budget: RunBudget; decisions: readonly BudgetDecision[] }>;
    decisions(): Promise<readonly BudgetDecision[]>;
  };
  selfMod: {
    propose(input: { file: string; contents: string; rationale?: string }): Promise<ImprovementProposal>;
    status(): { enabled: boolean; allowedPaths: readonly string[] };
  };
}
