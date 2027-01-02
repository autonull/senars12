import { appendChannelEvent, type ChannelEvent, type LoopState } from '@senars/agent/capabilities';
import type { AgentActivityEntry, AgentRun, AgentStatus } from '@senars/protocol/index';
import {
  pollAdaptiveChannels,
  waitForAdaptiveDeadline,
  type AdaptiveChannelDeps,
} from './adaptive-channels';
import type { AdaptiveChannel } from './adaptive-runtime-support';

export interface AdaptiveWakeDeps {
  readonly disposed: () => boolean;
  readonly now: () => number;
  readonly slowStepDelayMs: number;
  readonly sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
  readonly channels: () => Promise<readonly AdaptiveChannel[]>;
  readonly waitControllers: Map<string, AbortController>;
  readonly wakes: Set<() => void>;
  readonly controllers: Map<string, AbortController>;
  readonly getState: () => LoopState;
  readonly setState: (state: LoopState) => void;
  readonly persistState: () => Promise<void>;
  readonly persistRun: (run: AgentRun) => Promise<void>;
  readonly executeLoop: (
    run: AgentRun,
    input: string | undefined,
    emit: (chunk: string) => void,
    signal: AbortSignal
  ) => Promise<string>;
  readonly deliverText: (chunk: string) => void;
  readonly deriveStatus: () => AgentStatus['state'];
  readonly setStatusState: (state: AgentStatus['state']) => void;
  readonly notify: () => void;
  readonly record: (
    kind: AgentActivityEntry['kind'],
    message: string,
    runId?: string,
    detail?: Record<string, unknown>
  ) => void;
}

export interface AdaptiveWake {
  channelDeps(): AdaptiveChannelDeps;
  waitForDeadline(run: AgentRun, signal: AbortSignal): Promise<ChannelEvent | null>;
  pollChannels(run: AgentRun): Promise<ChannelEvent | null>;
  scheduleWake(run: AgentRun, delay?: number): void;
  interruptWait(id: string): void;
}

export const createAdaptiveWake = (deps: AdaptiveWakeDeps): AdaptiveWake => {
  const channelDeps = (): AdaptiveChannelDeps => ({
    now: () => deps.now(),
    slowStepDelayMs: deps.slowStepDelayMs,
    sleep: deps.sleep,
    channels: () => deps.channels(),
    waitControllers: deps.waitControllers,
    wakes: deps.wakes,
    record: deps.record,
  });

  const waitForDeadline = (run: AgentRun, signal: AbortSignal): Promise<ChannelEvent | null> =>
    waitForAdaptiveDeadline(channelDeps(), run, signal);

  const pollChannels = (run: AgentRun): Promise<ChannelEvent | null> =>
    pollAdaptiveChannels(channelDeps(), run);

  const scheduleWake = (run: AgentRun, delay?: number): void => {
    if (deps.disposed() || run.paused || run.status !== 'waiting' || deps.controllers.has(run.id)) return;
    const controller = new AbortController();
    deps.controllers.set(run.id, controller);
    if (delay !== undefined) run.waitUntil = deps.now() + delay;
    void (async () => {
      try {
        const event = await waitForDeadline(run, controller.signal);
        if (controller.signal.aborted || run.paused || run.status === 'aborted') return;
        if (event) {
          deps.setState(appendChannelEvent(deps.getState(), event));
          await deps.persistState();
        }
        run.status = 'running';
        await deps.executeLoop(run, undefined, (chunk) => deps.deliverText(chunk), controller.signal);
        run.updatedAt = deps.now();
        await deps.persistRun(run);
      } catch (error) {
        if (run.status !== 'aborted') run.status = 'failed';
        deps.record('error', error instanceof Error ? error.message : String(error), run.id);
        await deps.persistRun(run);
      } finally {
        deps.controllers.delete(run.id);
        if (run.status === 'waiting' && !run.paused) scheduleWake(run);
        deps.setStatusState(deps.deriveStatus());
        deps.notify();
      }
    })();
  };

  const interruptWait = (id: string): void => {
    deps.waitControllers.get(id)?.abort();
    for (const wake of deps.wakes) wake();
  };

  return { channelDeps, waitForDeadline, pollChannels, scheduleWake, interruptWait };
};
