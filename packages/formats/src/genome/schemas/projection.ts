/**
 * ProjectionSpec schema generator for the genome (TODO15 §1.4/S2e).
 *
 * A projection spec is declarative admitted data: condition AST, truth
 * parameters, fragment, and (for handler-backed transforms) a handler id
 * pinned by digest at load. No closure-as-authority: a spec the schema
 * refuses does not exist.
 */

export function generateProjectionSchemas(): string[] {
  const lines: string[] = [];
  lines.push('// --- Projection specs ---');
  lines.push('export const ProjectionConditionSchema = z.discriminatedUnion("kind", [');
  lines.push('  z.object({ kind: z.literal("always") }),');
  lines.push('  z.object({ kind: z.literal("term-op"), op: nonEmpty() }),');
  lines.push('  z.object({ kind: z.literal("formula"), connective: nonEmpty(), atoms: z.boolean() }),');
  lines.push('  z.object({ kind: z.literal("arity"), count: z.union([z.literal(1), z.literal(2)]) }),');
  lines.push(']);');
  lines.push('export type ProjectionCondition = z.infer<typeof ProjectionConditionSchema>;');
  lines.push('');

  lines.push('export const ProjectionTruthParamsSchema = z.object({');
  lines.push('  ceiling: unitInterval(),');
  lines.push('  fnName: nonEmpty().optional(),');
  lines.push('  tableRef: nonEmpty().optional(),');
  lines.push('  truthMap: z.object({ scale: z.number(), shift: z.number() }).optional(),');
  lines.push('});');
  lines.push('export type ProjectionTruthParams = z.infer<typeof ProjectionTruthParamsSchema>;');
  lines.push('');

  lines.push('export const ProjectionSpecSchema = z.object({');
  lines.push('  from: nonEmpty(),');
  lines.push('  to: nonEmpty(),');
  lines.push('  conditionAST: ProjectionConditionSchema,');
  lines.push('  truthParams: ProjectionTruthParamsSchema,');
  lines.push('  certificateRequired: z.boolean().optional(),');
  lines.push('  fragment: nonEmpty(),');
  lines.push('  version: positiveInt(),');
  lines.push('  digest: z.string().optional(),');
  lines.push('  handler: nonEmpty().optional(),');
  lines.push('  inverseOf: nonEmpty().optional(),');
  lines.push('  transform: z.object({');
  lines.push("    kind: z.enum(['binary-term', 'binary-formula', 'conjunction-fold', 'truth-to-fuzzy', 'and-to-conjunction']),");
  lines.push('    predicate: z.string().optional(),');
  lines.push('    certificate: z.string(),');
  lines.push('  }).optional(),');
  lines.push('  premiseTemplate: nonEmpty().optional(),');
  lines.push('  conclusionTemplate: nonEmpty().optional(),');
  lines.push('});');
  lines.push('export type ProjectionSpec = z.infer<typeof ProjectionSpecSchema>;');
  lines.push('');

  lines.push('export const PROJECTION_SPEC_IDS = Object.keys(PROJECTION_SPECS) as string[];');
  lines.push('');

  return lines;
}
