import { generateId } from '@senars/util/id';
import type {
  AgentActivityEntry,
  AgentBackend,
  AgentCapabilities,
  AgentRun,
  AgentStatus,
} from '@senars/protocol/index';

export type AdaptiveBackendOptions = {
  readonly id?: string;
  readonly name?: string;
  readonly chat?: (input: string, emit: (chunk: string) => void, signal?: AbortSignal) => Promise<string>;
  readonly now?: () => number;
};

export function createAdaptiveBackend(options: AdaptiveBackendOptions = {}): AgentBackend {
  const id = options.id ?? 'adaptive';
  const name = options.name ?? 'Adaptive (skeleton)';
  const now = options.now ?? (() => Date.now());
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
      components: false,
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
