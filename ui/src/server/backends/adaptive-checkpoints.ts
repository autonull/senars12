import type { ExperienceMessage, LoopState } from '@senars/agent/capabilities';
import type { AgentActivityEntry, AgentCheckpointSummary } from '@senars/protocol/index';
import type { StoredCheckpoint } from './adaptive-persistence';

export interface CheckpointSummaryInput {
  readonly id: string;
  readonly at: number;
  readonly runId?: string;
  readonly reason: string;
  readonly state: LoopState;
  readonly experienceCount: number;
  readonly memoryFiles: readonly string[];
}

export const buildCheckpointSummary = (input: CheckpointSummaryInput): AgentCheckpointSummary => ({
  id: input.id,
  at: input.at,
  runId: input.runId,
  reason: input.reason,
  mode: input.state.post_task_mode ? 'autonomous' : input.state.wait ? 'selection' : 'task',
  steps: input.state.autonomous_steps,
  experienceCount: input.experienceCount,
  memoryFiles: [...input.memoryFiles],
});

export const checkpointIsUnchanged = (
  last: StoredCheckpoint | undefined,
  state: LoopState,
  experience: readonly ExperienceMessage[],
  reason: string
): boolean =>
  !!last &&
  last.summary.reason === reason &&
  last.summary.steps === state.autonomous_steps &&
  last.summary.experienceCount === experience.length &&
  last.state.post_task_mode === state.post_task_mode &&
  last.state.wait?.until === state.wait?.until;

export interface CheckpointDiffEntry {
  readonly path: string;
  readonly before: unknown;
  readonly after: unknown;
}

export const diffCheckpointSummaries = (
  before: AgentCheckpointSummary,
  after: AgentCheckpointSummary
): CheckpointDiffEntry[] => {
  const diff: CheckpointDiffEntry[] = [];
  for (const field of ['mode', 'steps', 'experienceCount', 'memoryFiles'] as const) {
    if (JSON.stringify(before[field]) !== JSON.stringify(after[field])) {
      diff.push({ path: field, before: before[field], after: after[field] });
    }
  }
  return diff;
};

export const replayTimeline = (
  entries: readonly AgentActivityEntry[],
  runId?: string
): AgentActivityEntry[] => entries.filter((entry) => !runId || entry.runId === runId).slice(-50);
