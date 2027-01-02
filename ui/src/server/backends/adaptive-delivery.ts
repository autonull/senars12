import type { AgentActivityEntry, AgentRun } from '@senars/protocol/index';
import type { AdaptiveChannel } from './adaptive-runtime-support';

export interface AdaptiveDeliveryDeps {
  readonly channels: () => Promise<readonly AdaptiveChannel[]>;
  readonly record: (
    kind: AgentActivityEntry['kind'],
    message: string,
    runId?: string,
    detail?: Record<string, unknown>
  ) => void;
  readonly emitListeners: ReadonlySet<(chunk: string) => void>;
}

export interface AdaptiveDelivery {
  deliver(
    run: AgentRun,
    content: string,
    emit: (chunk: string) => void,
    delivered: string[]
  ): Promise<void>;
  deliverText(chunk: string): void;
}

export const createAdaptiveDelivery = (deps: AdaptiveDeliveryDeps): AdaptiveDelivery => ({
  deliver: async (run, content, emit, delivered) => {
    delivered.push(content);
    emit(content);
    deps.record('channel', `Delivered via send: ${content.slice(0, 120)}`, run.id);
    for (const channel of await deps.channels()) {
      try {
        await channel.send({ role: 'assistant', content });
      } catch (error) {
        deps.record(
          'error',
          `Channel '${channel.name}' send failed: ${error instanceof Error ? error.message : String(error)}`,
          run.id
        );
      }
    }
  },
  deliverText: (chunk) => {
    for (const listener of deps.emitListeners) listener(chunk);
  },
});
