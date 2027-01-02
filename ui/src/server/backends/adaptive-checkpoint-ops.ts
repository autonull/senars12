import type { ExperienceMessage, LoopState } from '@senars/agent/capabilities';
import type {
  AgentActivityEntry,
  AgentCheckpointSummary,
  AgentReplayResult,
  AgentStatus,
} from '@senars/protocol/index';
import {
  buildCheckpointSummary,
  checkpointIsUnchanged,
  diffCheckpointSummaries,
  replayTimeline,
} from './adaptive-checkpoints';
import { MAX_CHECKPOINTS, type StoredCheckpoint } from './adaptive-persistence';

export interface AdaptiveCheckpointDeps {
  readonly now: () => number;
  readonly checkpoints: StoredCheckpoint[];
  readonly getState: () => LoopState;
  readonly setState: (state: LoopState) => void;
  readonly getExperience: () => ExperienceMessage[];
  readonly setExperience: (experience: ExperienceMessage[]) => void;
  readonly memoryFiles: () => Promise<readonly string[]>;
  readonly entries: () => readonly AgentActivityEntry[];
  readonly canPersist: () => boolean;
  readonly persistCheckpoint: (checkpoint: StoredCheckpoint) => Promise<void>;
  readonly persistState: () => Promise<void>;
  readonly persistExperience: () => Promise<void>;
  readonly awaitReady: () => Promise<void>;
  readonly record: (
    kind: AgentActivityEntry['kind'],
    message: string,
    runId?: string,
    detail?: Record<string, unknown>
  ) => void;
  readonly deriveStatus: () => AgentStatus['state'];
  readonly setStatusState: (state: AgentStatus['state']) => void;
  readonly notify: () => void;
}

export interface AdaptiveCheckpointOps {
  summary(reason: string, runId?: string): Promise<AgentCheckpointSummary>;
  capture(reason?: string, runId?: string): Promise<void>;
  replay(input?: { checkpointId?: string; runId?: string }): Promise<AgentReplayResult>;
  restore(checkpointId: string): Promise<boolean>;
}

export const createAdaptiveCheckpointOps = (deps: AdaptiveCheckpointDeps): AdaptiveCheckpointOps => {
  const summary = async (reason: string, runId?: string): Promise<AgentCheckpointSummary> => {
    const at = deps.now();
    return buildCheckpointSummary({
      id: `cp-${deps.checkpoints.length + 1}-${at}`,
      at,
      runId,
      reason,
      state: deps.getState(),
      experienceCount: deps.getExperience().length,
      memoryFiles: await deps.memoryFiles(),
    });
  };

  const capture = async (reason = 'state persisted', runId?: string): Promise<void> => {
    if (!deps.canPersist()) return;
    const state = deps.getState();
    const experience = deps.getExperience();
    const last = deps.checkpoints.at(-1);
    if (checkpointIsUnchanged(last, state, experience, reason)) return;
    const checkpoint: StoredCheckpoint = {
      summary: await summary(reason, runId),
      state: structuredClone(state),
      experience: structuredClone(experience),
    };
    deps.checkpoints.push(checkpoint);
    if (deps.checkpoints.length > MAX_CHECKPOINTS) deps.checkpoints.shift();
    await deps.persistCheckpoint(checkpoint);
  };

  const replay = async (
    input?: { checkpointId?: string; runId?: string }
  ): Promise<AgentReplayResult> => {
    const checkpoint = input?.checkpointId
      ? deps.checkpoints.find((candidate) => candidate.summary.id === input.checkpointId)
      : deps.checkpoints.at(-1);
    if (!checkpoint) throw new Error(`Unknown checkpoint '${input?.checkpointId ?? ''}'`);
    const current = await summary('current');
    return {
      checkpoint: checkpoint.summary,
      current,
      diff: diffCheckpointSummaries(checkpoint.summary, current),
      timeline: replayTimeline(deps.entries(), input?.runId),
    };
  };

  const restore = async (checkpointId: string): Promise<boolean> => {
    const checkpoint = deps.checkpoints.find((candidate) => candidate.summary.id === checkpointId);
    if (!checkpoint) return false;
    await deps.awaitReady();
    deps.setState(structuredClone(checkpoint.state));
    deps.setExperience(structuredClone(checkpoint.experience));
    await Promise.all([deps.persistState(), deps.persistExperience()]);
    deps.record('status', `Restored checkpoint ${checkpointId}`);
    deps.setStatusState(deps.deriveStatus());
    deps.notify();
    return true;
  };

  return { summary, capture, replay, restore };
};
