import { maxScore } from '@senars/util/collections';
import { pearson, safeRatio } from '@senars/util/numeric';
import { SeededRNG } from '@senars/util/random';
import { BrierHarness, type ArcadeTickRecord } from '@senars/eval/brier-harness';
import { ensureDir } from '@senars/util/fs';
import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';

/**
 * Main harness for running RL parity experiments
 */
export interface RLParityHarnessConfig {
  seed: number;
  maxEpisodes: number;
  maxStepsPerEpisode: number;
  narConfig?: any;
}

export interface ParityMetrics {
  baselineRewards: number[];
  senarsRewards: number[];
  avgBaselineReward: number;
  avgSenarsReward: number;
  policyAgreement: number;
  valueCorrelation: number;
}

interface SteppableEnv {
  step(action: any): { reward: number; terminal: boolean };
  reset(): void;
}

/** Configuration for recorded run output. */
export interface RecordedRunConfig {
  /** Environment identifier (e.g., "bandit", "gridworld"). */
  env: string;
  /** Baseline algorithm identifier (e.g., "epsilon-greedy", "qlearning"). */
  baseline: string;
  /** Mode identifier (e.g., "native", "adapter", "direct"). */
  mode: string;
  /** Output directory for JSONL files. */
  outputDir?: string;
}

export class RLParityHarness {
  private readonly config: RLParityHarnessConfig;
  private readonly rng: SeededRNG;
  private readonly brierHarness: BrierHarness;

  constructor(config: RLParityHarnessConfig) {
    this.config = config;
    this.rng = new SeededRNG(config.seed);
    this.brierHarness = new BrierHarness();
  }

  /** Get the BrierHarness for recording. */
  getBrierHarness(): BrierHarness {
    return this.brierHarness;
  }

  /** Run baseline algorithm on environment */
  async runBaseline<Env, Agent>(
    env: Env,
    agent: Agent,
    runEpisode: (env: Env, agent: Agent) => number
  ): Promise<number[]> {
    const rewards: number[] = [];
    for (let ep = 0; ep < this.config.maxEpisodes; ep++) {
      const reward = runEpisode(env, agent);
      rewards.push(reward);
    }
    return rewards;
  }

  /**
   * Run episodes with step-by-step recording to BrierHarness.
   * The stepFn is called for each step and should return the action taken.
   * The recordFn is called after each step to record the ArcadeTickRecord.
   */
  async runRecorded<Env extends SteppableEnv, Agent>(
    env: Env,
    agent: Agent,
    maxEpisodes: number,
    maxStepsPerEpisode: number,
    stepFn: (env: Env, agent: Agent, episode: number, step: number) => { action: any; stateId: string; predicted: number },
    recordFn: (base: { arm: string; game: string; stateId: string; action: string; predicted: number; reward: number; terminal: boolean; latencyMs: number }) => void
  ): Promise<number[]> {
    const rewards: number[] = [];
    const gameId = `${this.config.seed}`;

    for (let ep = 0; ep < maxEpisodes; ep++) {
      let episodeReward = 0;
      const episodeGameId = `${gameId}-ep${ep}`;

      for (let step = 0; step < maxStepsPerEpisode; step++) {
        const startTime = performance.now();
        const { action, stateId, predicted } = stepFn(env, agent, ep, step);
        const { reward, terminal } = env.step(action);
        const latencyMs = performance.now() - startTime;

        episodeReward += reward;

        // Record to BrierHarness
        recordFn({
          arm: 'baseline',
          game: episodeGameId,
          stateId,
          action: String(action),
          predicted,
          reward,
          terminal,
          latencyMs,
        });

        if (terminal) break;
      }
      rewards.push(episodeReward);
    }
    return rewards;
  }

  /**
   * Write recorded data as JSONL to the arcade-runs directory.
   * Each run gets its own file: {env}-{baseline}-{mode}-{seed}.jsonl
   */
  async writeRecordedRun(recordConfig: RecordedRunConfig): Promise<string> {
    const outputDir = recordConfig.outputDir ?? join('.reports', 'arcade-runs');
    await ensureDir(outputDir);

    const fileName = `${recordConfig.env}-${recordConfig.baseline}-${recordConfig.mode}-${this.config.seed}.jsonl`;
    const filePath = join(outputDir, fileName);

    const records = this.brierHarness.all();
    const lines = records.map((r) => JSON.stringify(r)).join('\n');
    await writeFile(filePath, lines + (lines ? '\n' : ''));

    return filePath;
  }

  /** Compute policy agreement between two agents */
  computePolicyAgreement(baselineQ: Map<string, number[]>, senarsQ: Map<string, number[]>): number {
    let agreements = 0;
    let total = 0;

    for (const [stateKey, baselineQVals] of baselineQ) {
      const senarsQVals = senarsQ.get(stateKey);
      if (!senarsQVals) continue;

      const baselineAction = baselineQVals.indexOf(maxScore(baselineQVals, (q) => q));
      const senarsAction = senarsQVals.indexOf(maxScore(senarsQVals, (q) => q));

      if (baselineAction === senarsAction) agreements++;
      total++;
    }

    return safeRatio(agreements, total);
  }

  /** Compute value correlation between two Q-tables */
  computeValueCorrelation(
    baselineQ: Map<string, number[]>,
    senarsQ: Map<string, number[]>
  ): number {
    const baselineVals: number[] = [];
    const senarsVals: number[] = [];

    for (const [stateKey, baselineQVals] of baselineQ) {
      const senarsQVals = senarsQ.get(stateKey);
      if (!senarsQVals) continue;

      for (let i = 0; i < baselineQVals.length; i++) {
        const bv = baselineQVals[i];
        const sv = senarsQVals[i];
        if (bv === undefined || sv === undefined) continue;
        baselineVals.push(bv);
        senarsVals.push(sv);
      }
    }

    if (baselineVals.length < 2) return 0;

    return pearson(baselineVals, senarsVals);
  }

  getRNG(): SeededRNG {
    return this.rng;
  }
}