import { tool, type Tool } from 'ai';
import { createWorkspaceBridge, createWorkspaceExec } from '@senars/agent/capabilities';
import { ALLOWED_CAPABILITIES, runBoundedCode, validateComponent, type CapabilityBridge } from '@senars/capability';
import { toolError, toolOk } from '@senars/types/engine';
import type { ToolSchema } from '@senars/types/tools';
import { z } from 'zod';
import { type SelfToolsContext, unavailable, writeAndValidate } from './context';

export const registerToolTool = (ctx: SelfToolsContext): Tool => {
  const { deps } = ctx;
  return tool({
    description:
      'Register a new tool in the ToolManager. Tool implementation is validated in shadow worktree, compiled, and executed in a bounded sandbox.',
    inputSchema: z.strictObject({
      toolName: z.string().describe('Name of the tool to register'),
      toolCode: z.string().describe('Tool implementation as TypeScript code'),
      schema: z.record(z.string(), z.unknown()).describe('JSON Schema for tool input'),
      description: z.string().describe('Tool description'),
      worktreeId: z.string().optional().describe('Existing worktree ID to reuse'),
    }),
    execute: async ({ toolName, toolCode, schema, description, worktreeId: existingId }) => {
      if (!deps.nar || !deps.toolManager) return unavailable('NAR', 'ToolManager');
      const outcome = await writeAndValidate(ctx, 'tool', existingId, {
        file: `tools/${toolName}.ts`,
        contents: toolCode,
        validationError: 'Tool validation failed',
      });
      if (!outcome.success) return outcome;

      if (deps.approval) {
        const verdict = await deps.approval.requestApproval({
          action: 'register_tool',
          payload: JSON.stringify({ toolName, description }),
          risk: 'high',
        });
        if (!verdict.approved) {
          return { success: false, error: verdict.feedback ?? 'Approval denied', toolName };
        }
      }

      const validation = await validateComponent('tools', toolName, toolCode);
      if (validation.error) {
        return { success: false, error: validation.error, toolName, diff: outcome.diff, worktreeId: outcome.worktreeId };
      }
      const params = (validation.descriptor.parameters ?? schema) as ToolSchema;
      const declared = Array.isArray(validation.descriptor.capabilities)
        ? validation.descriptor.capabilities.filter(
            (c): c is string => typeof c === 'string' && ALLOWED_CAPABILITIES.has(c)
          )
        : [];
      const fullBridge = deps.workspaceRoot && declared.length
        ? createWorkspaceBridge({
            workspaceRoot: deps.workspaceRoot,
            approval: deps.approval,
            exec: createWorkspaceExec({ workspaceRoot: deps.workspaceRoot }),
          })
        : undefined;
      const bridge: CapabilityBridge = fullBridge
        ? (Object.fromEntries(
            Object.entries(fullBridge).filter(([key, value]) => declared.includes(key) && typeof value === 'function')
          ) as CapabilityBridge)
        : {};
      deps.toolManager.register({
        name: toolName,
        description,
        parameters: params,
        execute: async (args) => {
          try {
            const result = await runBoundedCode(validation.js, args, { bridge });
            return toolOk(result.value);
          } catch (error) {
            return toolError(error);
          }
        },
      });
      return {
        success: true,
        registered: true,
        toolName,
        diff: outcome.diff,
        worktreeId: outcome.worktreeId,
      };
    },
  });
};
