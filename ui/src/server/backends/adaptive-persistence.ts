import { mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
  createInitialLoopState,
  parseLoopState,
  type ExperienceMessage,
  type LoopState,
} from '@senars/agent/capabilities';
import type { AgentActivityEntry, AgentCheckpointSummary, AgentRun } from '@senars/protocol/index';
import { atomicWrite, readJson } from './adaptive-runtime-support';

export const MAX_CHECKPOINTS = 32;
export const MAX_ACTIVITY_ENTRIES = 200;

export interface StoredCheckpoint {
  summary: AgentCheckpointSummary;
  state: LoopState;
  experience: ExperienceMessage[];
}

export interface PersistedAdaptiveData {
  state: LoopState;
  experience: ExperienceMessage[];
  entries: AgentActivityEntry[];
  runs: AgentRun[];
  checkpoints: StoredCheckpoint[];
}

export async function loadAdaptivePersistence(root: string): Promise<PersistedAdaptiveData> {
  await Promise.all([
    mkdir(join(root, 'runs'), { recursive: true }),
    mkdir(join(root, 'checkpoints'), { recursive: true }),
  ]);
  const [state, experience, entries, files, checkpoints] = await Promise.all([
    readJson<unknown>(join(root, 'loop_state.json'), undefined),
    readJson<ExperienceMessage[]>(join(root, 'experience.json'), []),
    readJson<AgentActivityEntry[]>(join(root, 'activity.json'), []),
    readdir(join(root, 'runs')).catch(() => [] as string[]),
    readdir(join(root, 'checkpoints')).catch(() => [] as string[]),
  ]);
  const runs: AgentRun[] = [];
  for (const file of files.filter((f) => f.endsWith('.json')).sort()) {
    const run = await readJson<AgentRun | undefined>(join(root, 'runs', file), undefined);
    if (!run) continue;
    if (run.status === 'running') {
      run.status = 'waiting';
      run.uncertain = true;
    }
    runs.push(run);
  }
  const stored: StoredCheckpoint[] = [];
  for (const file of checkpoints.filter((f) => f.endsWith('.json')).sort()) {
    const checkpoint = await readJson<StoredCheckpoint | undefined>(
      join(root, 'checkpoints', file),
      undefined
    );
    if (checkpoint?.summary) stored.push(checkpoint);
  }
  stored.sort((a, b) => a.summary.at - b.summary.at);
  if (stored.length > MAX_CHECKPOINTS) stored.splice(0, stored.length - MAX_CHECKPOINTS);
  return {
    state: state ? parseLoopState(state) : createInitialLoopState(),
    experience: Array.isArray(experience) ? experience : [],
    entries: Array.isArray(entries) ? entries.slice(-MAX_ACTIVITY_ENTRIES) : [],
    runs,
    checkpoints: stored,
  };
}

export const persistAdaptiveActivity = (
  root: string,
  entries: readonly AgentActivityEntry[]
): Promise<void> => atomicWrite(join(root, 'activity.json'), JSON.stringify(entries, null, 2));

export const persistAdaptiveState = (root: string, state: LoopState): Promise<void> =>
  atomicWrite(join(root, 'loop_state.json'), JSON.stringify(state, null, 2));

export const persistAdaptiveExperience = (
  root: string,
  experience: readonly ExperienceMessage[]
): Promise<void> => atomicWrite(join(root, 'experience.json'), JSON.stringify(experience));

export const persistAdaptiveRun = (root: string, run: AgentRun): Promise<void> =>
  atomicWrite(join(root, 'runs', `${run.id}.json`), JSON.stringify(run, null, 2));

export const persistAdaptiveCheckpoint = (root: string, checkpoint: StoredCheckpoint): Promise<void> =>
  atomicWrite(
    join(root, 'checkpoints', `${checkpoint.summary.id}.json`),
    JSON.stringify(checkpoint, null, 2)
  );
