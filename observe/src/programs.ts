import { promises as fs } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ScenarioProfile, ScenarioSpec } from '@senars/tools/adapters';
import { SCENARIO_PROFILES } from '@senars/tools/adapters';

const __dirname = dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = join(__dirname, '..', 'programs.json');

export type ObserveProgram = ScenarioSpec & {
  observe: {
    surfaces: ('console' | 'ui')[];
    keyframeMarks: string[];
    maxFrames: number;
    reviewerPrompt?: string;
    lane: 'hermetic' | 'live';
    uiUrl?: string;
  };
};

interface ProgramConfig {
  baseObserve: {
    surfaces: ('console' | 'ui')[];
    maxFrames: number;
    lane: 'hermetic' | 'live';
  };
  programs: Array<{
    name: ScenarioProfile;
    description: string;
    duration_steps: number;
    inject: ScenarioSpec['inject'];
    success_criteria: ScenarioSpec['success_criteria'];
    keyframeMarks: string[];
  }>;
  /** Spawned-surface programs (TODO17 §1.1): one declaration, three executors. */
  spawnedPrograms?: SpawnedProgramSpec[];
}

export interface SpawnedProgramSpec {
  name: string;
  description: string;
  surface: Exclude<ScenarioSpec['surface'], undefined | 'in-process'>;
  /** Senars argv (resolved per lane), or a full argv when argv[0] is pnpm/node. */
  command: string[];
  stdin?: string[];
  httpPath?: string;
  env?: Record<string, string>;
  /** Declared model need (TODO17 P6): spawned-test/journey consumers skip or guard honestly when absent. */
  requiresModel?: boolean;
  success_criteria: ScenarioSpec['success_criteria'];
  observe: {
    surfaces: ('console' | 'ui')[];
    keyframeMarks: string[];
    maxFrames: number;
    lane: 'hermetic' | 'live' | 'tarball';
    timeoutMs?: number;
  };
}

export type SpawnedProgram = ScenarioSpec & SpawnedProgramSpec;

let configCache: ProgramConfig | null = null;

async function loadConfig(): Promise<ProgramConfig> {
  if (configCache) return configCache;
  const content = await fs.readFile(CONFIG_PATH, 'utf-8');
  configCache = JSON.parse(content);
  return configCache!;
}

function createProgram(
  baseObserve: ProgramConfig['baseObserve'],
  spec: ProgramConfig['programs'][0]
): ObserveProgram {
  return {
    name: spec.name,
    description: spec.description,
    duration_steps: spec.duration_steps,
    inject: spec.inject,
    success_criteria: spec.success_criteria,
    metadata: { seed: '', generated_at: '', profile: spec.name },
    observe: { ...baseObserve, keyframeMarks: spec.keyframeMarks },
  };
}

let seedPrograms: Record<ScenarioProfile, ObserveProgram> | null = null;

async function initPrograms(): Promise<Record<ScenarioProfile, ObserveProgram>> {
  if (seedPrograms) return seedPrograms;
  const config = await loadConfig();
  seedPrograms = Object.fromEntries(
    config.programs.map((spec) => [spec.name, createProgram(config.baseObserve, spec)])
  ) as Record<ScenarioProfile, ObserveProgram>;
  return seedPrograms;
}

export async function getObserveProgram(
  profile: ScenarioProfile,
  seed: string
): Promise<ObserveProgram> {
  const programs = await initPrograms();
  const base = programs[profile] ?? programs.contradictory_sensors;
  return { ...base, metadata: { ...base.metadata, seed, generated_at: new Date().toISOString() } };
}

export async function listObservePrograms(): Promise<ObserveProgram[]> {
  const programs = await initPrograms();
  return Promise.all(
    SCENARIO_PROFILES.map((p: ScenarioProfile) => getObserveProgram(p, 'default-seed'))
  );
}

export async function listSpawnedPrograms(): Promise<SpawnedProgram[]> {
  const config = await loadConfig();
  return (config.spawnedPrograms ?? []).map((spec) => ({
    name: spec.name,
    description: spec.description,
    duration_steps: 0,
    inject: [],
    success_criteria: spec.success_criteria,
    metadata: { seed: '', generated_at: '', profile: spec.name as unknown as ScenarioProfile },
    surface: spec.surface,
    command: spec.command,
    stdin: spec.stdin,
    httpPath: spec.httpPath,
    env: spec.env,
    requiresModel: spec.requiresModel,
    observe: spec.observe,
  }));
}

export async function getSpawnedProgram(name: string): Promise<SpawnedProgram | undefined> {
  return (await listSpawnedPrograms()).find((p) => p.name === name);
}

export type { ScenarioProfile };
export { SCENARIO_PROFILES };
