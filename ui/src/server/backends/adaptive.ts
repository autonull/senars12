import { ApprovalService } from '@senars/agent/ApprovalService';
import { ComponentWorkspace, createWorkspaceExec } from '@senars/agent/capabilities';
import type {
  AgentActivityEntry,
  AgentBackend,
  AgentCapabilities,
  AgentComponentOps,
  AgentRun,
  AgentStatus,
} from '@senars/protocol/index';
import { generateId } from '@senars/util/id';

export type AdaptiveBackendOptions = {
  readonly id?: string;
  readonly name?: string;
  readonly chat?: (input: string, emit: (chunk: string) => void, signal?: AbortSignal) => Promise<string>;
  readonly now?: () => number;
  readonly workspaceRoot?: string;
  readonly approval?: ApprovalService;
  readonly exec?: (command: string, args: string[]) => Promise<unknown>;
};

export function createAdaptiveBackend(options: AdaptiveBackendOptions = {}): AgentBackend {
  const id = options.id ?? 'adaptive';
  const name = options.name ?? 'Adaptive (skeleton)';
  const now = options.now ?? (() => Date.now());
  const workspace = options.workspaceRoot
    ? new ComponentWorkspace(options.workspaceRoot, {
        bridge: {
          workspaceRoot: options.workspaceRoot,
          approval: options.approval,
          exec: options.exec ?? createWorkspaceExec({ workspaceRoot: options.workspaceRoot }),
        },
      })
    : undefined;
  const capabilities: AgentCapabilities = {
    engine: 'adaptive',
    supports: {
      chat: true,
      beliefs: false,
      drives: false,
      skills: false,
      ltm: false,
      rlfp: false,
      selfReasoning: false,
      autonomyLoop: false,
      projection: false,
      control: false,
      runs: true,
      approvals: true,
      adaptiveStatus: true,
      sessions: false,
      components: !!workspace,
      memory: false,
      context: false,
      knowledge: false,
      channels: false,
    },
  };
  const entries: AgentActivityEntry[] = [];
  const runs: AgentRun[] = [];
  const pending: string[] = [];
  let state: AgentStatus['state'] = 'idle';

  const record = (kind: AgentActivityEntry['kind'], message: string, runId?: string): void => {
    entries.push({ id: generateId('act'), at: now(), kind, message, runId });
    if (entries.length > 200) entries.shift();
  };
  record('status', 'Adaptive backend ready');

  return {
    id,
    name,
    capabilities,
    status(): AgentStatus {
      return { id, name, engine: 'adaptive', capabilities, state, pendingInput: [...pending] };
    },
    activity(limit = 50): AgentActivityEntry[] {
      return entries.slice(-limit).reverse();
    },
    pendingInput(): string[] {
      return [...pending];
    },
    runs(): AgentRun[] {
      return [...runs].reverse();
    },
    components(): AgentComponentOps | undefined {
      if (!workspace) return undefined;
      const ops: AgentComponentOps = {
        list: async () => {
          const snapshot = await workspace.scan();
          return {
            components: snapshot.components.map((c) => ({
              id: c.id, role: c.role, name: c.name, hash: c.hash, version: c.version,
              enabled: c.enabled, description: c.description,
              declaredCapabilities: [...c.declaredCapabilities], error: c.error,
            })),
            errors: [...snapshot.errors],
          };
        },
        read: async (id) => {
          const history = await workspace.diff(id);
          const snapshot = await workspace.scan();
          const record = snapshot.components.find((c) => c.id === id);
          return record
            ? { id, source: history.current, js: record.js, previous: history.previous, history: record.history.map((v) => ({ version: v.version, hash: v.hash, at: v.at })) }
            : undefined;
        },
        setEnabled: (id, enabled) => workspace.setEnabled(id, enabled),
        diff: (id) => workspace.diff(id),
        rollback: async (id, version) => {
          await workspace.rollback(id, version);
        },
        test: async (id, input) => {
          try {
            const { value, truncated } = await workspace.test(id, input);
            return { ok: true, value, truncated };
          } catch (error) {
            return { ok: false, value: null, error: error instanceof Error ? error.message : String(error) };
          }
        },
      };
      const kindOf = (id: string): 'channel' | 'tool' => (id.startsWith('channels/') ? 'channel' : 'tool');
      return {
        ...ops,
        setEnabled: async (id, enabled) => {
          await ops.setEnabled(id, enabled);
          record(kindOf(id), `${enabled ? 'Enabled' : 'Disabled'} ${id}`);
        },
        rollback: async (id, version) => {
          await ops.rollback(id, version);
          record(kindOf(id), `Rolled back ${id} to v${version}`);
        },
        test: async (id, input) => {
          const result = await ops.test(id, input);
          record(kindOf(id), `Tested ${id}: ${result.ok ? 'ok' : result.error ?? 'failed'}`);
          return result;
        },
      };
    },
    async chat(input, emit, signal): Promise<string> {
      const at = now();
      const runId = generateId('run');
      runs.push({ id: runId, title: input.slice(0, 80), status: 'running', createdAt: at, updatedAt: at, steps: 1 });
      state = 'running';
      pending.push(input);
      record('run', 'Adaptive task received', runId);
      try {
        const response = options.chat
          ? await options.chat(input, emit, signal)
          : `[adaptive skeleton] ${input}`;
        if (!options.chat) emit(response);
        const run = runs.find((r) => r.id === runId);
        if (run) {
          run.status = 'complete';
          run.updatedAt = now();
        }
        state = 'idle';
        pending.length = 0;
        record('run', 'Adaptive task complete', runId);
        return response;
      } catch (error) {
        const run = runs.find((r) => r.id === runId);
        if (run) {
          run.status = 'failed';
          run.updatedAt = now();
        }
        state = 'error';
        pending.length = 0;
        record('error', error instanceof Error ? error.message : String(error), runId);
        throw error;
      }
    },
  };
}
