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

export const KnowledgeContradictionsMsg = msg('knowledge.contradictions', {});
export const KnowledgeContradictionsListedMsg = msg('knowledge.contradictionsListed', {
  contradictions: z.array(KnowledgeContradictionSchema),
});
export const KnowledgeClaimMsg = msg('knowledge.claim', { term: z.string() });
export const KnowledgeClaimDetailMsg = msg('knowledge.claimDetail', {
  claim: KnowledgeClaimSchema,
});
