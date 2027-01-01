/**
 * Arcade protocol — deterministic seeded game episodes, scorecards and
 * reasoner-only cognitive explanations (NAL veto justifications, proposals
 * and schema-induction advisories).
 */
import { z } from 'zod';
import { msg } from './envelope';

export const ArcadeArmIdSchema = z.enum(['random', 'heuristic', 'nal', 'manifold', 'lm']);
export type ArcadeArmId = z.infer<typeof ArcadeArmIdSchema>;

export const ArcadeArmSchema = z.object({
  id: ArcadeArmIdSchema,
  label: z.string(),
  available: z.boolean(),
  reason: z.string().optional(),
  supportedGames: z.array(z.string()).optional(),
});
export type ArcadeArm = z.infer<typeof ArcadeArmSchema>;

export const ArcadeGameSchema = z.object({
  name: z.string(),
  description: z.string(),
  actionLegend: z.string(),
  heuristic: z.boolean(),
});
export type ArcadeGame = z.infer<typeof ArcadeGameSchema>;

export const ArcadeCatalogMsg = msg('arcade.catalog', {});

export const ArcadeCatalogListedMsg = msg('arcade.catalogListed', {
  games: z.array(ArcadeGameSchema),
  arms: z.array(ArcadeArmSchema),
});

const requestId = z.string().min(1).optional();

export const ArcadeRunMsg = msg('arcade.run', {
  id: requestId,
  game: z.string().min(1),
  arm: ArcadeArmIdSchema,
  seed: z.number().int().nonnegative().optional(),
  episodes: z.number().int().positive().max(5).optional(),
  maxSteps: z.number().int().positive().max(300).optional(),
});
export type ArcadeRunRequest = z.infer<typeof ArcadeRunMsg>;

export const ArcadeErrorSchema = z.object({
  code: z.enum(['unknown_game', 'arm_unavailable', 'invalid_input', 'internal']),
  message: z.string(),
  remedy: z.string().optional(),
});
export type ArcadeErrorFrame = z.infer<typeof ArcadeErrorSchema>;

export const ArcadeFrameSchema = z.object({
  step: z.number().int().nonnegative(),
  action: z.string(),
  reward: z.number(),
  terminal: z.boolean(),
  board: z.string(),
});
export type ArcadeFrame = z.infer<typeof ArcadeFrameSchema>;

export const ArcadeEpisodeSchema = z.object({
  index: z.number().int().nonnegative(),
  seed: z.number().int(),
  steps: z.number().int().nonnegative(),
  totalReward: z.number(),
  terminal: z.boolean(),
  reason: z.string(),
  board: z.string(),
  frames: z.array(ArcadeFrameSchema),
});
export type ArcadeEpisode = z.infer<typeof ArcadeEpisodeSchema>;

export const ArcadeScorecardSchema = z.object({
  episodes: z.number().int().nonnegative(),
  meanReward: z.number(),
  stdReward: z.number(),
  totalReward: z.number(),
  minReward: z.number(),
  maxReward: z.number(),
  meanSteps: z.number(),
  /** Fraction of episodes whose total reward is strictly positive. */
  successRate: z.number(),
  terminationReasons: z.record(z.string(), z.number().int().nonnegative()),
});
export type ArcadeScorecard = z.infer<typeof ArcadeScorecardSchema>;

const ArcadeTruthSchema = z.object({
  frequency: z.number(),
  confidence: z.number(),
});

export const ArcadeVetoJustificationSchema = z.object({
  derivationId: z.string(),
  goalTerm: z.string(),
  action: z.string(),
  ruleId: z.string().optional(),
  premise: z.string().optional(),
  conclusion: z.string().optional(),
  truth: ArcadeTruthSchema.optional(),
  timestamp: z.number().optional(),
});
export type ArcadeVetoJustification = z.infer<typeof ArcadeVetoJustificationSchema>;

export const ArcadeProposalSchema = z.object({
  episode: z.number().int().nonnegative(),
  cycle: z.number().int().nonnegative(),
  action: z.string(),
  value: z.number(),
  confidence: z.number(),
  source: z.string(),
  selected: z.boolean(),
});
export type ArcadeProposal = z.infer<typeof ArcadeProposalSchema>;

export const ArcadeAdvisorySchema = z.object({
  episode: z.number().int().nonnegative(),
  action: z.string(),
  kind: z.enum(['good', 'bad']),
  meanReward: z.number(),
});
export type ArcadeAdvisory = z.infer<typeof ArcadeAdvisorySchema>;

export const ArcadePanelEntrySchema = z.object({
  episode: z.number().int().nonnegative(),
  cycle: z.number().int().nonnegative(),
  proposalActions: z.array(z.string()),
  selected: z.string().nullable(),
  executed: z.string().nullable(),
  vetoedBy: z.string().nullable(),
  source: z.string(),
  handover: z.boolean(),
  reward: z.number(),
  terminal: z.boolean(),
});
export type ArcadePanelEntry = z.infer<typeof ArcadePanelEntrySchema>;

export const ArcadeCognitiveSchema = z.object({
  mode: z.literal('nal'),
  reasonerOnly: z.literal(true),
  vetoStats: z.object({
    totalVetos: z.number().int().nonnegative(),
    vetoRate: z.number(),
    episodeVetoCounts: z.array(z.number().int().nonnegative()),
  }),
  vetoJustifications: z.array(ArcadeVetoJustificationSchema),
  actionProposals: z.array(ArcadeProposalSchema),
  schemaAdvisories: z.array(ArcadeAdvisorySchema),
  panel: z.array(ArcadePanelEntrySchema),
});
export type ArcadeCognitive = z.infer<typeof ArcadeCognitiveSchema>;

export const ArcadeResultMsg = msg('arcade.result', {
  id: requestId,
  game: z.string(),
  arm: ArcadeArmIdSchema,
  seed: z.number().int(),
  ok: z.boolean(),
  error: ArcadeErrorSchema.optional(),
  episodes: z.array(ArcadeEpisodeSchema),
  scorecard: ArcadeScorecardSchema.optional(),
  cognitive: ArcadeCognitiveSchema.optional(),
  durationMs: z.number().nonnegative(),
});
export type ArcadeResultFrame = z.infer<typeof ArcadeResultMsg>;
