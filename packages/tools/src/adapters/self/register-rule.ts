import { tool, type Tool } from 'ai';
import { z } from 'zod';
import { type SelfToolsContext, unavailable, writeAndValidate } from './context';

export const registerRuleTool = (ctx: SelfToolsContext): Tool => {
  const { deps } = ctx;
  return tool({
    description:
      'Register a new inference rule in the NAR rule processor. Takes a schema ID and promotes it to an active rule. Supports worktree reuse.',
    inputSchema: z.strictObject({
      schemaId: z.string().describe('Schema identifier to promote (e.g., "schema_42")'),
      ruleCode: z
        .string()
        .optional()
        .describe('Optional custom rule implementation as TypeScript code'),
      worktreeId: z.string().optional().describe('Existing worktree ID to reuse'),
    }),
    execute: async ({ schemaId, ruleCode, worktreeId: existingId }) => {
      if (!deps.nar || !deps.ruleProcessor) return unavailable('NAR', 'RuleProcessor');
      // D6 honesty: schema-to-rule compilation is not implemented — no
      // simulated success. Shadow validation still runs for the provided
      // code, but nothing is registered into the RuleProcessor.
      const ruleId = `promoted_${schemaId}`;

      // If ruleCode provided, validate it (in shadow context only)
      if (ruleCode) {
        const outcome = await writeAndValidate(ctx, 'rule', existingId, {
          file: `rules/${ruleId}.ts`,
          contents: ruleCode,
          validationError: 'Rule validation failed',
        });
        if (!outcome.success) return outcome;

        // D6 honesty (mirrors register_tool): validated in shadow, but the
        // code-compilation step that would register it into the
        // RuleProcessor is not implemented — report validation, never a
        // registration that did not happen.
        return {
          success: false,
          error:
            'not-supported: shadow-validated rule code was not registered (compilation step not implemented)',
          ruleId,
          diff: outcome.diff,
          worktreeId: outcome.worktreeId,
        };
      }

      return {
        success: false,
        error: `not-supported: schema-to-rule compilation (${ruleId}) is not implemented; rule was not registered`,
        ruleId,
      };
    },
  });
};
