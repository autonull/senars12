import {
  ADAPTIVE_TOOL_NAMES,
  DELEGATION_ROLES,
  type createDelegationPlanner,
  type DelegationPlan,
} from '@senars/agent/capabilities';
import type { AgentActivityEntry, AgentRun, ToolSchema, ToolSpec } from '@senars/protocol/index';
import type { AdaptiveToolCall } from './adaptive-stream';
import { validateToolArgs } from './adaptive-runtime-support';

export interface BuiltinToolOptions {
  readonly delegationEnabled: boolean;
  readonly sendDescription?: string;
  readonly nopDescription?: string;
}

export function createBuiltinTools(options: BuiltinToolOptions): ToolSpec[] {
  const tools: ToolSpec[] = [
    {
      name: ADAPTIVE_TOOL_NAMES.send,
      description: options.sendDescription ?? 'Deliver a message to the user and enabled channels.',
      parameters: { type: 'object', properties: { message: { type: 'string' } }, required: ['message'] },
      execute: async () => ({ ok: true }) as never,
    },
    {
      name: ADAPTIVE_TOOL_NAMES.nop,
      description:
        options.nopDescription ?? 'Signal task completion and enter a slow wait for the next event.',
      parameters: { type: 'object', properties: {} },
      execute: async () => ({ ok: true }) as never,
    },
  ];
  if (options.delegationEnabled) {
    tools.push({
      name: 'delegate',
      description: 'Delegate a bounded task to a named role (researcher, critic, executor).',
      parameters: {
        type: 'object',
        properties: {
          role: { type: 'string', enum: [...DELEGATION_ROLES] },
          task: { type: 'string' },
        },
        required: ['role', 'task'],
      },
      execute: async () => ({ ok: true }) as never,
    });
  }
  return tools;
}

export interface AdaptiveToolDeps {
  readonly delegationEnabled: boolean;
  readonly delegation: ReturnType<typeof createDelegationPlanner>;
  readonly delegations: Map<string, { plan: DelegationPlan; status: string }>;
  readonly depthOf: (run: AgentRun) => number;
  readonly createChildRun: (parent: AgentRun, plan: DelegationPlan) => Promise<AgentRun>;
  readonly executeChildRun: (child: AgentRun, plan: DelegationPlan) => Promise<string>;
  readonly toolSnapshot: () => Promise<readonly ToolSpec[]>;
  readonly deliver: (
    run: AgentRun,
    content: string,
    emit: (chunk: string) => void,
    delivered: string[]
  ) => Promise<void>;
  readonly record: (
    kind: AgentActivityEntry['kind'],
    message: string,
    runId?: string,
    detail?: Record<string, unknown>
  ) => void;
}

export async function runAdaptiveTool(
  deps: AdaptiveToolDeps,
  run: AgentRun,
  call: AdaptiveToolCall,
  text: string,
  emit: (chunk: string) => void,
  delivered: string[],
  signal: AbortSignal
): Promise<unknown> {
  const args = call.args && typeof call.args === 'object' ? call.args : {};
  if (call.name === ADAPTIVE_TOOL_NAMES.send) {
    const content =
      typeof args.message === 'string'
        ? args.message
        : typeof args.content === 'string'
          ? args.content
          : text;
    const message = content.trim() ? content : text;
    await deps.deliver(run, message, emit, delivered);
    return { ok: true, delivered: message };
  }
  if (call.name === ADAPTIVE_TOOL_NAMES.nop) {
    deps.record('tool', 'nop: entering slow wait', run.id);
    return { ok: true };
  }
  if (call.name === 'delegate' && deps.delegationEnabled) {
    try {
      const plan = deps.delegation.plan({
        parentId: run.id,
        role: String(args.role ?? ''),
        task: String(args.task ?? ''),
        depth: deps.depthOf(run),
        childCount: run.children?.length ?? 0,
      });
      const child = await deps.createChildRun(run, plan);
      const result = await deps.executeChildRun(child, plan);
      deps.delegations.set(child.id, { plan, status: child.status });
      return { ok: true, childId: child.id, role: plan.role, status: child.status, result };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      deps.record('error', `delegate: ${message}`, run.id);
      return { error: message };
    }
  }
  const tools = await deps.toolSnapshot();
  const tool = tools.find((t) => t.name === call.name);
  if (!tool) {
    const error = `Unknown tool '${call.name}'`;
    deps.record('error', error, run.id);
    return { error };
  }
  const invalid = validateToolArgs(tool.parameters as ToolSchema | undefined, args);
  if (invalid) {
    deps.record('error', invalid, run.id);
    return { error: invalid };
  }
  try {
    const value = await tool.execute(args as never);
    deps.record('tool', `Called ${call.name}`, run.id);
    return { value };
  } catch (error) {
    if (signal.aborted) run.uncertain = true;
    const message = error instanceof Error ? error.message : String(error);
    deps.record('error', `${call.name}: ${message}`, run.id);
    return { error: message };
  }
}
