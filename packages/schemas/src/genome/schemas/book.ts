/**
 * .sbook wire-format schema generator for the genome (S2d follow-up).
 *
 * The wire shape is declared here so the format is genome vocabulary like
 * every other contract: manifest + entries + optional logSlice (the §1.11
 * federation event slice) under a sha256 integrity hash. Entry truth uses
 * the kernel `{f, c}` pair — the wire form `wireBookEntry` emits — not the
 * generated `{frequency, confidence}` schema pair.
 */

export function generateBookSchemas(): string[] {
  const lines: string[] = [];
  lines.push('// --- .sbook wire format (Book exchange, §1.6/§1.11) ---');
  lines.push('export const SbookEvidenceRefSchema = z.object({');
  lines.push('  kind: z.string(),');
  lines.push('  originId: z.string(),');
  lines.push('  via: z.string().optional(),');
  lines.push('});');
  lines.push('export type SbookEvidenceRef = z.infer<typeof SbookEvidenceRefSchema>;');
  lines.push('');
  lines.push('export const SbookStampSchema = z.object({');
  lines.push('  id: z.string(),');
  lines.push('  ts: z.number(),');
  lines.push('  parents: z.array(z.string()),');
  lines.push('  derivation: z.array(z.string()),');
  lines.push('  height: z.number().int().nonnegative(),');
  lines.push('  evidenceRefs: z.array(SbookEvidenceRefSchema),');
  lines.push('});');
  lines.push('export type SbookStamp = z.infer<typeof SbookStampSchema>;');
  lines.push('');
  lines.push('export const SbookTruthSchema = z.object({');
  lines.push('  f: z.number(),');
  lines.push('  c: z.number(),');
  lines.push('});');
  lines.push('export type SbookTruth = z.infer<typeof SbookTruthSchema>;');
  lines.push('');
  lines.push('export const SbookEntrySchema = z.object({');
  lines.push('  artifactId: z.string(),');
  lines.push('  kind: z.enum(ARTIFACT_KINDS),');
  lines.push('  term: z.string(),');
  lines.push('  truth: SbookTruthSchema,');
  lines.push('  standing: SbookTruthSchema.optional(),');
  lines.push('  stamps: z.array(SbookStampSchema).optional(),');
  lines.push('  status: z.enum(ARTIFACT_STATUSES),');
  lines.push('  includedAt: z.number(),');
  lines.push('  tags: z.array(z.string()),');
  lines.push('});');
  lines.push('export type SbookEntry = z.infer<typeof SbookEntrySchema>;');
  lines.push('');
  lines.push('export const SbookManifestSchema = z.object({');
  lines.push('  id: z.string(),');
  lines.push('  title: z.string(),');
  lines.push('  description: z.string(),');
  lines.push('  version: z.string(),');
  lines.push('  author: z.string(),');
  lines.push('  createdAt: z.number(),');
  lines.push('  updatedAt: z.number(),');
  lines.push('  tags: z.array(z.string()),');
  lines.push('  parentId: z.string().optional(),');
  lines.push('  hash: z.string(),');
  lines.push('  sourceInstanceId: z.string(),');
  lines.push('  createdHeight: z.number().int().nonnegative(),');
  lines.push('  sourceManifestRef: z.string().optional(),');
  lines.push('});');
  lines.push('export type SbookManifest = z.infer<typeof SbookManifestSchema>;');
  lines.push('');
  lines.push('export const SbookSchema = z.object({');
  lines.push("  format: z.literal('senars-book/1'),");
  lines.push('  manifest: SbookManifestSchema,');
  lines.push('  entries: z.array(SbookEntrySchema),');
  lines.push('  logSlice: z.array(CognitiveEventSchema).optional(),');
  lines.push('  hash: z.string(),');
  lines.push('});');
  lines.push('export type Sbook = z.infer<typeof SbookSchema>;');
  lines.push('');
  lines.push('export const validateSbook = (data: unknown) => SbookSchema.parse(data);');
  lines.push('');
  return lines;
}
