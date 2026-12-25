import type { Agent } from '@senars/core';
import type {
  AgentActivityEntry,
  AgentBackend,
  AgentCapabilities,
  AgentStatus,
} from '@senars/protocol/index';
import type { NarLike } from '../server-utils';

export function createNarBackend(
  agent: Agent,
  nar: () => NarLike | undefined
): AgentBackend {
  const supports = agent.capabilities().supports;
  const capabilities: AgentCapabilities = {
    engine: 'nar',
    supports: {
      ...supports,
      projection: true,
      control: true,
      runs: true,
      approvals: true,
      adaptiveStatus: false,
      sessions: false,
      components: false,
      memory: false,
      context: false,
      knowledge: false,
      channels: false,
    },
  };
  const entries: AgentActivityEntry[] = [];
  const onEvent = (event: { type?: string }): void => {
    entries.push({
      id: `nar-${entries.length + 1}`,
      at: Date.now(),
      kind: event.type === 'error' ? 'error' : 'status',
      message: event.type ?? 'event',
    });
    if (entries.length > 100) entries.shift();
  };
  const unsubscribe = agent.on('*', onEvent);

  return {
    id: 'nar',
    name: 'SeNARS NAR',
    capabilities,
    status(): AgentStatus {
      const client = nar()?.getLMClient?.();
      return {
        id: 'nar',
        name: 'SeNARS NAR',
        engine: 'nar',
        capabilities,
        state: nar()?.getControlState?.() === 'paused' ? 'waiting' : 'idle',
        model: { provider: client?.provider, model: client?.model },
        pendingInput: [],
      };
    },
    activity(limit = 50): AgentActivityEntry[] {
      return entries.slice(-limit).reverse();
    },
    pendingInput(): string[] {
      return [];
    },
    dispose(): void {
      unsubscribe();
    },
  };
}
