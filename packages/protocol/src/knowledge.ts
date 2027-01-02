import { z } from 'zod';
import { msg } from './envelope';

export const KnowledgeClaimSchema = z.object({
  term: z.string(),
  truth: z.object({ f: z.number(), c: z.number() }).optional(),
  evidenceCount: z.number().default(0),
  sources: z.array(z.string()).default([]),
  derivations: z.array(z.string()).default([]),
  related: z.array(z.string()).default([]),
  contradictions: z.array(z.string()).default([]),
});
export type KnowledgeClaimFrame = z.infer<typeof KnowledgeClaimSchema>;

export const KnowledgeContradictionSchema = z.object({
  term: z.string(),
  claims: z.array(z.string()).default([]),
  reason: z.string().default('Conflicting truth values'),
});
export type KnowledgeContradictionFrame = z.infer<typeof KnowledgeContradictionSchema>;

export const KnowledgeClaimsMsg = msg('knowledge.claims', {});
export const KnowledgeClaimsListedMsg = msg('knowledge.claimsListed', {
  claims: z.array(KnowledgeClaimSchema),
});
export const KnowledgeContradictionsMsg = msg('knowledge.contradictions', {});
export const KnowledgeContradictionsListedMsg = msg('knowledge.contradictionsListed', {
  contradictions: z.array(KnowledgeContradictionSchema),
});
export const KnowledgeClaimMsg = msg('knowledge.claim', { term: z.string() });
export const KnowledgeClaimDetailMsg = msg('knowledge.claimDetail', {
  claim: KnowledgeClaimSchema,
});

export const KnowledgeActionSchema = z.enum(['ask', 'revise', 'retract', 'promote']);
export type KnowledgeAction = z.infer<typeof KnowledgeActionSchema>;
export const KnowledgeAuditEntrySchema = z.object({
  id: z.string(),
  at: z.number(),
  term: z.string(),
  action: KnowledgeActionSchema,
  ok: z.boolean(),
  detail: z.string().optional(),
  undoable: z.boolean(),
  undone: z.boolean().default(false),
});
export type KnowledgeAuditEntry = z.infer<typeof KnowledgeAuditEntrySchema>;

export const KnowledgeActMsg = msg('knowledge.act', {
  term: z.string(),
  action: KnowledgeActionSchema,
  frequency: z.number().min(0).max(1).optional(),
  confidence: z.number().min(0).max(1).optional(),
});
export const KnowledgeActedMsg = msg('knowledge.acted', {
  entry: KnowledgeAuditEntrySchema,
});
export const KnowledgeAuditMsg = msg('knowledge.audit', {});
export const KnowledgeAuditedMsg = msg('knowledge.audited', {
  entries: z.array(KnowledgeAuditEntrySchema),
});
export const KnowledgeUndoMsg = msg('knowledge.undo', { id: z.string() });
export const KnowledgeUndoneMsg = msg('knowledge.undone', {
  id: z.string(),
  ok: z.boolean(),
  detail: z.string().optional(),
});
export const KnowledgeRedoMsg = msg('knowledge.redo', { id: z.string() });
export const KnowledgeRedoneMsg = msg('knowledge.redone', {
  id: z.string(),
  ok: z.boolean(),
  detail: z.string().optional(),
});
export const KnowledgeMettaModeSchema = z.enum(['auto', 'filter', 'eval', 'define', 'reset']);
export type KnowledgeMettaMode = z.infer<typeof KnowledgeMettaModeSchema>;
export const KnowledgeMettaResultFormatSchema = z.enum([
  'list',
  'eval',
  'define',
  'reset',
  'error',
]);
export type KnowledgeMettaResultFormat = z.infer<typeof KnowledgeMettaResultFormatSchema>;
export const KnowledgeMettaAvailabilitySchema = z.object({
  available: z.boolean(),
  reason: z.string().optional(),
});
export type KnowledgeMettaAvailability = z.infer<typeof KnowledgeMettaAvailabilitySchema>;
export const KnowledgeMettaEngineSchema = z.object({
  id: z.literal('engine.metta'),
  provider: z.string(),
  status: z.enum(['available', 'unavailable', 'misconfigured', 'offline']),
  reason: z.string().optional(),
});
export type KnowledgeMettaEngine = z.infer<typeof KnowledgeMettaEngineSchema>;
export const KnowledgeMettaSpaceSchema = z.object({
  id: z.string(),
  source: z.enum(['nar-beliefs', 'runtime']),
  atomCount: z.number().int().nonnegative(),
  availability: KnowledgeMettaAvailabilitySchema,
});
export type KnowledgeMettaSpace = z.infer<typeof KnowledgeMettaSpaceSchema>;
export const KnowledgeMettaOperationIdSchema = z.enum(['filter', 'eval', 'define', 'rewrite']);
export type KnowledgeMettaOperationId = z.infer<typeof KnowledgeMettaOperationIdSchema>;
export const KnowledgeMettaOperationSchema = z.object({
  id: KnowledgeMettaOperationIdSchema,
  availability: KnowledgeMettaAvailabilitySchema,
  stateless: z.boolean().optional(),
});
export type KnowledgeMettaOperation = z.infer<typeof KnowledgeMettaOperationSchema>;
export const KnowledgeMettaStatusSchema = z.object({
  availability: KnowledgeMettaAvailabilitySchema,
  engine: KnowledgeMettaEngineSchema,
  spaces: z.array(KnowledgeMettaSpaceSchema),
  operations: z.array(KnowledgeMettaOperationSchema),
  rules: z.array(z.string()),
  maxAtoms: z.number().int().positive(),
});
export type KnowledgeMettaStatus = z.infer<typeof KnowledgeMettaStatusSchema>;
export const KnowledgeMettaStatusMsg = msg('knowledge.metta.status', {});
export const KnowledgeMettaStatusListedMsg = msg('knowledge.mettaStatus', {
  status: KnowledgeMettaStatusSchema,
});
export const KnowledgeMettaQueryMsg = msg('knowledge.metta.query', {
  query: z.string().default(''),
  mode: KnowledgeMettaModeSchema.default('auto'),
  space: z.string().optional(),
});
export const KnowledgeMettaResultMsg = msg('knowledge.mettaResult', {
  query: z.string(),
  atoms: z.array(z.string()),
  result: z.string().optional(),
  error: z.string().optional(),
  mode: KnowledgeMettaModeSchema.optional(),
  format: KnowledgeMettaResultFormatSchema.optional(),
  space: z.string().optional(),
  trace: z.array(z.string()).optional(),
  unavailable: z.boolean().optional(),
});
