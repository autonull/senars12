import {
  parseChannelEvent,
  type ChannelEvent,
  type ComponentWorkspace,
} from '@senars/agent/capabilities';
import type { AgentActivityEntry, AgentRun } from '@senars/protocol/index';
import type { AdaptiveChannel } from './adaptive-runtime-support';

export interface CollectAdaptiveChannelsOptions {
  readonly enabled: boolean;
  readonly injected: readonly AdaptiveChannel[];
  readonly workspace?: ComponentWorkspace;
}

export async function collectAdaptiveChannels(
  options: CollectAdaptiveChannelsOptions
): Promise<readonly AdaptiveChannel[]> {
  if (!options.enabled) return [];
  const workspace = options.workspace;
  const workspaceChannels = workspace
    ? (await workspace.channels()).map((record) => ({
        name: record.name,
        description: record.description,
        receive: async () => workspace.callChannel(record.id, 'receive', {}),
        send: async (message: Parameters<AdaptiveChannel['send']>[0]) =>
          workspace.callChannel(record.id, 'send', message),
      }))
    : [];
  return [...options.injected, ...workspaceChannels].sort((a, b) => a.name.localeCompare(b.name));
}

export interface AdaptiveChannelDeps {
  readonly now: () => number;
  readonly slowStepDelayMs: number;
  readonly sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
  readonly channels: () => Promise<readonly AdaptiveChannel[]>;
  readonly waitControllers: Map<string, AbortController>;
  readonly wakes: Set<() => void>;
  readonly record: (
    kind: AgentActivityEntry['kind'],
    message: string,
    runId?: string,
    detail?: Record<string, unknown>
  ) => void;
}

export async function pollAdaptiveChannels(
  deps: Pick<AdaptiveChannelDeps, 'channels' | 'record'>,
  run: AgentRun
): Promise<ChannelEvent | null> {
  for (const channel of await deps.channels()) {
    try {
      const event = parseChannelEvent(await channel.receive());
      if (event) {
        deps.record('channel', `Woke on channel '${channel.name}'`, run.id);
        return event;
      }
    } catch (error) {
      deps.record(
        'error',
        `Channel '${channel.name}' receive failed: ${error instanceof Error ? error.message : String(error)}`,
        run.id
      );
    }
  }
  return null;
}

export async function waitForAdaptiveDeadline(
  deps: AdaptiveChannelDeps,
  run: AgentRun,
  signal: AbortSignal
): Promise<ChannelEvent | null> {
  const until = run.waitUntil ?? deps.now() + deps.slowStepDelayMs;
  const controller = new AbortController();
  deps.waitControllers.set(run.id, controller);
  signal.addEventListener('abort', () => controller.abort(), { once: true });
  const onWake = () => controller.abort();
  deps.wakes.add(onWake);
  try {
    while (!controller.signal.aborted && deps.now() < until) {
      const event = await pollAdaptiveChannels(deps, run);
      if (event) return event;
      const slice = Math.max(1, Math.min(deps.slowStepDelayMs, until - deps.now()));
      try {
        await deps.sleep(slice, controller.signal);
      } catch {
        return null;
      }
    }
    return controller.signal.aborted ? null : await pollAdaptiveChannels(deps, run);
  } finally {
    deps.wakes.delete(onWake);
    deps.waitControllers.delete(run.id);
  }
}
