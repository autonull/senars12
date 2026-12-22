/**
 * Arena Lanes — A–D × fast/balanced/deliberate symmetric arms.
 *
 * Four lanes with identical seeds/models/tools/schemas; only the
 * deliberation budget differs. Publishes cost/quality surface.
 */

import {
  BASELINE_ARM_CONFIGS,
  type BaselineAlgorithm,
  type BaselineArmConfig,
  createBaselineAlgorithm,
  runBaselineArm,
} from '@senars/rl/baselines';
import { SenarsError } from '@senars/errors/senars-error';
import type { ArenaAgent, ArenaMatch, ArenaTournament } from './arena';
import { createArenaAgent } from './arena';
import type { HabitatConfig, HabitatRegistry } from './habitat';
import { createHabitatRegistry } from './habitat';
import type { EpisodeResult, LaneId } from './pack';
import { createBaselineHabitat } from './habitat-factory';

/** Lane identifier. */
export type ArenaLaneId = 'A' | 'B' | 'C' | 'D';

/** Deliberation tier. */
export type DeliberationTier = 'fast' | 'balanced' | 'deliberate';

/** Lane-specific budget (distinct from kernel ReasoningBudget). */
export interface LaneBudget {
  /** Maximum tokens per call. */
  maxTokens: number;
  /** Maximum latency in ms. */
  maxLatencyMs: number;
  /** Maximum cost per call. */
  maxCost: number;
  /** Maximum calls per episode. */
  maxCalls: number;
}

/** Tier-specific budget presets. */
const TIER_BUDGETS: Record<DeliberationTier, LaneBudget> = {
  fast: { maxTokens: 512, maxLatencyMs: 100, maxCost: 0.001, maxCalls: 2 },
  balanced: { maxTokens: 1024, maxLatencyMs: 500, maxCost: 0.005, maxCalls: 4 },
  deliberate: { maxTokens: 2048, maxLatencyMs: 2000, maxCost: 0.02, maxCalls: 8 },
};

/** Tier-specific model/oracle/step/temperature presets. */
const TIER_PRESETS: Record<DeliberationTier, {
  modelTier: 'fast' | 'balanced' | 'quality';
  maxOracleCalls: number;
  maxSteps: number;
  temperature: number;
}> = {
  fast: { modelTier: 'fast', maxOracleCalls: 2, maxSteps: 50, temperature: 0.3 },
  balanced: { modelTier: 'balanced', maxOracleCalls: 4, maxSteps: 100, temperature: 0.5 },
  deliberate: { modelTier: 'quality', maxOracleCalls: 8, maxSteps: 200, temperature: 0.7 },
};

/** Lane configuration. */
export interface LaneConfig {
  /** Lane ID (A–D). */
  id: ArenaLaneId;
  /** Deliberation tier. */
  tier: DeliberationTier;
  /** Reasoning budget for this lane. */
  budget: LaneBudget;
  /** Model tier for LM calls. */
  modelTier: 'fast' | 'balanced' | 'quality';
  /** Max oracle calls per step. */
  maxOracleCalls: number;
  /** Max steps per episode. */
  maxSteps: number;
  /** Temperature for generation. */
  temperature: number;
}

/** Create a single lane config from id + tier. */
function createLaneConfig(id: ArenaLaneId, tier: DeliberationTier): LaneConfig {
  return { id, tier, budget: TIER_BUDGETS[tier], ...TIER_PRESETS[tier] };
}

/** Default lane configurations for A–D × fast/balanced/deliberate. */
export function createDefaultLaneConfigs(): LaneConfig[] {
  const lanes: ArenaLaneId[] = ['A', 'B', 'C', 'D'];
  const tiers: DeliberationTier[] = ['fast', 'balanced', 'deliberate'];
  return lanes.flatMap((id) => tiers.map((tier) => createLaneConfig(id, tier)));
}

/** Symmetric arm configuration — all arms share the same seed/tools/schema. */
export interface SymmetricArmConfig {
  /** Arm identifier. */
  id: string;
  /** Lane this arm belongs to. */
  lane: ArenaLaneId;
  /** Shared seed across all arms. */
  seed: number;
  /** Shared model configuration. */
  modelConfig: {
    tier: 'fast' | 'balanced' | 'quality';
    provider: string;
    model: string;
  };
  /** Shared tool configuration. */
  toolConfig: Record<string, unknown>;
  /** Shared schema version. */
  schemaVersion: string;
}

/** Cost/quality data point for the surface. */
export interface CostQualityPoint {
  /** Lane ID. */
  lane: ArenaLaneId;
  /** Deliberation tier. */
  tier: DeliberationTier;
  /** Mean reward. */
  meanReward: number;
  /** Std deviation of reward. */
  stdReward: number;
  /** Mean steps per episode. */
  meanSteps: number;
  /** Total LM calls. */
  totalLmCalls: number;
  /** Total oracle calls. */
  totalOracleCalls: number;
  /** Wall-clock time (ms). */
  wallTimeMs: number;
  /** Brier score (if judged). */
  brierScore?: number;
  /** ECE (if judged). */
  ece?: number;
  /** Optional metadata. */
  metadata?: Record<string, unknown>;
}

/** Cost/quality surface — published results. */
export interface CostQualitySurface {
  /** Points per lane/tier combination. */
  points: CostQualityPoint[];
  /** Generated at. */
  generatedAt: number;
  /** Configuration used. */
  config: {
    seeds: number[];
    episodesPerSeed: number;
    modelProvider: string;
  };
}

/** Arena lane evaluator. */
export class ArenaLaneEvaluator {
  readonly laneConfigs: LaneConfig[];

  constructor(configs: LaneConfig[] = createDefaultLaneConfigs()) {
    this.laneConfigs = configs;
  }

  /** Run full lane evaluation across seeds. */
  async evaluateLane(
    lane: ArenaLaneId,
    tier: DeliberationTier,
    habitat: HabitatConfig,
    agentFactory: (laneConfig: LaneConfig) => ArenaAgent,
    agentActFn: (
      agent: ArenaAgent,
      state: any,
      habitat: HabitatConfig,
      budget: LaneBudget
    ) => Promise<any>,
    seeds: number[] = [42, 123, 456, 789],
    episodesPerSeed = 5
  ): Promise<CostQualityPoint> {
    const laneConfig = this.laneConfigs.find((c) => c.id === lane && c.tier === tier);
    if (!laneConfig)
      throw new SenarsError(`Lane config not found: ${lane}-${tier}`, 'CONFIGURATION_ERROR', {
        lane,
        tier,
      });

    const allEpisodes: EpisodeResult[] = [];
    let totalLmCalls = 0;
    let totalOracleCalls = 0;
    let totalWallTime = 0;

    for (const seed of seeds) {
      const seededHabitat = { ...habitat, seed };
      for (let ep = 0; ep < episodesPerSeed; ep++) {
        const agent = agentFactory(laneConfig);
        const episode = await this.runEpisode(agent, seededHabitat, laneConfig, agentActFn);
        allEpisodes.push(episode);
        totalLmCalls += (episode.metadata?.totalLmCalls as number) ?? 0;
        totalOracleCalls += (episode.metadata?.totalOracleCalls as number) ?? 0;
        totalWallTime += (episode.metadata?.wallTimeMs as number) ?? 0;
      }
    }

    const rewards = allEpisodes.map((e) => e.totalReward);
    const steps = allEpisodes.map((e) => e.steps);
    const meanReward = rewards.reduce((a, b) => a + b, 0) / rewards.length;
    const stdReward = Math.sqrt(
      rewards.reduce((a, b) => a + (b - meanReward) ** 2, 0) / rewards.length
    );
    const meanSteps = steps.reduce((a, b) => a + b, 0) / steps.length;

    return {
      lane,
      tier,
      meanReward,
      stdReward,
      meanSteps,
      totalLmCalls,
      totalOracleCalls,
      wallTimeMs: totalWallTime,
    };
  }

  /** Run full cost/quality surface evaluation. */
  async evaluateSurface(
    habitat: HabitatConfig,
    agentFactory: (laneConfig: LaneConfig) => ArenaAgent,
    agentActFn: (
      agent: ArenaAgent,
      state: any,
      habitat: HabitatConfig,
      budget: LaneBudget
    ) => Promise<any>,
    seeds: number[] = [42, 123, 456, 789],
    episodesPerSeed = 5,
    modelProvider = 'builtin',
    modelName = 'mock'
  ): Promise<CostQualitySurface> {
    const points: CostQualityPoint[] = [];

    for (const laneConfig of this.laneConfigs) {
      const point = await this.evaluateLane(
        laneConfig.id,
        laneConfig.tier,
        habitat,
        agentFactory,
        agentActFn,
        seeds,
        episodesPerSeed
      );
      points.push(point);
    }

    return {
      points,
      generatedAt: Date.now(),
      config: { seeds, episodesPerSeed, modelProvider },
    };
  }

  /** Run a single episode with the agent. */
  private async runEpisode(
    agent: ArenaAgent,
    habitat: HabitatConfig,
    laneConfig: LaneConfig,
    agentActFn: (
      agent: ArenaAgent,
      state: any,
      habitat: HabitatConfig,
      budget: LaneBudget
    ) => Promise<any>
  ): Promise<EpisodeResult> {
    const registry = createHabitatRegistry();
    let state = {
      step: 0,
      episode: 0,
      entities: new Map(habitat.initialState.entities),
      agent: { ...habitat.initialState.agent },
      env: new Map(habitat.initialState.env),
      rngState: habitat.seed.toString(),
    };

    let totalReward = 0;
    let steps = 0;
    let totalLmCalls = 0;
    let totalOracleCalls = 0;
    const startTime = Date.now();

    while (steps < laneConfig.maxSteps) {
      const action = await agentActFn(agent, state, habitat, laneConfig.budget);
      totalLmCalls += (action.metadata?.lmCalls as number) ?? 0;
      totalOracleCalls += (action.metadata?.oracleCalls as number) ?? 0;

      const { stepHabitat } = await import('./habitat');
      const result = stepHabitat(habitat, state, action, registry);
      state = result.state;
      totalReward += result.reward;
      steps++;

      if (result.terminated) break;
    }

    return {
      episode: 0,
      steps,
      totalReward,
      termination: 'maxSteps',
      stepRewards: [],
      lane: 'A' as LaneId,
      metadata: { totalLmCalls, totalOracleCalls, wallTimeMs: Date.now() - startTime },
    };
  }

  /** Publish cost/quality surface (export as JSON). */
  publishSurface(surface: CostQualitySurface): string {
    return JSON.stringify(surface, null, 2);
  }
}

/** Lane arena runner — executes episodes for a specific lane. */
export class LaneArenaRunner {
  private registry: HabitatRegistry;
  private laneConfigs: LaneConfig[];

  constructor(registry: HabitatRegistry, laneConfigs: LaneConfig[] = createDefaultLaneConfigs()) {
    this.registry = registry;
    this.laneConfigs = laneConfigs;
  }

  /** Run a single episode for an agent in a specific lane/tier. */
  async runEpisode(
    agent: ArenaAgent,
    habitat: HabitatConfig,
    laneConfig: LaneConfig,
    agentActFn: (
      agent: ArenaAgent,
      state: any,
      habitat: HabitatConfig,
      budget: LaneBudget
    ) => Promise<any>
  ): Promise<EpisodeResult> {
    const startTime = Date.now();
    let state = {
      step: 0,
      episode: 0,
      entities: new Map(habitat.initialState.entities),
      agent: { ...habitat.initialState.agent },
      env: new Map(habitat.initialState.env),
      rngState: habitat.seed.toString(),
    };

    let totalReward = 0;
    const stepRewards: number[] = [];
    let terminated = false;
    let steps = 0;
    let totalLmCalls = 0;
    let totalOracleCalls = 0;

    while (!terminated && steps < laneConfig.maxSteps) {
      const action = await agentActFn(agent, state, habitat, laneConfig.budget);
      totalLmCalls += (action.metadata?.lmCalls as number) ?? 0;
      totalOracleCalls += (action.metadata?.oracleCalls as number) ?? 0;

      const { stepHabitat } = await import('./habitat');
      const result = stepHabitat(habitat, state, action, this.registry);
      state = result.state;
      totalReward += result.reward;
      stepRewards.push(result.reward);
      steps++;

      if (result.terminated) {
        terminated = true;
      }
    }

    return {
      episode: 0,
      steps,
      totalReward,
      termination: terminated ? 'done' : 'maxSteps',
      stepRewards,
      lane: laneConfig.id as LaneId,
      metadata: { totalLmCalls, totalOracleCalls, wallTimeMs: Date.now() - startTime },
    };
  }
}

/** Create a lane arena runner. */
export function createLaneArenaRunner(
  registry?: HabitatRegistry,
  laneConfigs?: LaneConfig[]
): LaneArenaRunner {
  return new LaneArenaRunner(registry ?? createHabitatRegistry(), laneConfigs);
}

/** NAL-AB integration as arena A/B lane. */
export interface NalAbLaneConfig {
  /** Habitat for the game. */
  habitat: HabitatConfig;
  /** Number of ticks per episode. */
  ticks: number;
  /** Seeds for evaluation. */
  seeds: number[];
}

/** Run NAL-AB as an arena lane comparison. */
export async function runNalAbAsLane(
  makeGame: () => any,
  makeReflex: () => any,
  config: NalAbLaneConfig
): Promise<CostQualityPoint[]> {
  const { runNalAB } = await import('@senars/focus/nal-ab');
  const points: CostQualityPoint[] = [];

  for (const seed of config.seeds) {
    const game = makeGame();
    const reflex = makeReflex();
    const result = await runNalAB(
      () => game,
      () => reflex,
      config.ticks
    );

    points.push({
      lane: 'A',
      tier: 'balanced',
      meanReward: result.delta,
      stdReward: 0,
      meanSteps: config.ticks,
      totalLmCalls: 0,
      totalOracleCalls: 0,
      wallTimeMs: 0,
      metadata: {
        ruleReturn: result.ruleReturn,
        noRuleReturn: result.noRuleReturn,
        vetoesWithRules: result.vetoesWithRules,
        vetoesWithoutRules: result.vetoesWithoutRules,
      } as any,
    });
  }

  return points;
}

/** Baseline algorithm arm for arena (config, not code). */
export interface BaselineArm {
  id: string;
  algorithm: BaselineAlgorithm;
  config: BaselineArmConfig;
  habitatType: 'bandit' | 'gridworld';
}

/** Create baseline arms for arena evaluation. */
export function createBaselineArms(): BaselineArm[] {
  return Object.entries(BASELINE_ARM_CONFIGS).map(([key, config]) => ({
    id: `baseline-${key}`,
    algorithm: config.algorithm,
    config,
    habitatType: config.habitatType,
  }));
}

/** Run baseline arms as arena evaluation. */
export async function runBaselineArms(
  arms: BaselineArm[],
  habitatRegistry: HabitatRegistry,
  seeds: number[] = [42, 123, 456],
  episodesPerSeed: number = 10,
  maxStepsPerEpisode: number = 100
): Promise<CostQualityPoint[]> {
  const points: CostQualityPoint[] = [];

  for (const arm of arms) {
    const totalLmCalls = 0;
    const totalOracleCalls = 0;
    let totalWallTime = 0;
    const allRewards: number[] = [];
    const allSteps: number[] = [];

    for (const seed of seeds) {
      for (let ep = 0; ep < episodesPerSeed; ep++) {
        const habitat = createBaselineHabitat(arm, seed, maxStepsPerEpisode);

        const startTime = Date.now();
        const algorithm = createBaselineAlgorithm(arm.config);

        // Run episode using the algorithm directly on the game
        const { createBanditGame } = await import('@senars/game/impls/BanditGame');
        const { createGridWorldGame } = await import('@senars/game/impls/GridWorldGame');

        let reward: number;
        if (arm.habitatType === 'bandit') {
          const game = createBanditGame({
            seed,
            numArms: (arm.config.config as any).numArms ?? 3,
            armMeans: [0.2, 0.5, 0.8],
          });
          // EpsilonGreedy/UCB1 runEpisode takes Game<number, number>
          reward = (algorithm as any).runEpisode(game, maxStepsPerEpisode);
        } else {
          const game = createGridWorldGame({
            id: `gw-${seed}`,
            grid: ['S...', '.#..', '..#.', '...G'],
            seed,
          });
          // QLearning/SARSA runEpisode takes EpisodeGame<GridWorldState, GridAction>
          reward = (algorithm as any).runEpisode(game, maxStepsPerEpisode);
        }
        allRewards.push(reward);
        allSteps.push(maxStepsPerEpisode);
        totalWallTime += Date.now() - startTime;
      }
    }
    const meanReward = allRewards.reduce((a, b) => a + b, 0) / allRewards.length;
    const stdReward = Math.sqrt(
      allRewards.reduce((a, b) => a + (b - meanReward) ** 2, 0) / allRewards.length
    );
    const meanSteps = allSteps.reduce((a, b) => a + b, 0) / allSteps.length;
    // Map baseline to a valid lane/tier for CostQualityPoint
    const laneMap: Record<BaselineAlgorithm, ArenaLaneId> = {
      'epsilon-greedy': 'A',
      ucb1: 'B',
      'q-learning': 'C',
      sarsa: 'D',
      dqn: 'C',
      ppo: 'D',
    };
    const tierMap: Record<BaselineAlgorithm, DeliberationTier> = {
      'epsilon-greedy': 'fast',
      ucb1: 'balanced',
      'q-learning': 'fast',
      sarsa: 'balanced',
      dqn: 'deliberate',
      ppo: 'deliberate',
    };
    points.push({
      lane: laneMap[arm.algorithm],
      tier: tierMap[arm.algorithm],
      meanReward,
      stdReward,
      meanSteps,
      totalLmCalls,
      totalOracleCalls,
      wallTimeMs: totalWallTime,
      metadata: { algorithm: arm.algorithm, config: arm.config, isBaseline: true },
    });
  }
  return points;
}

/** Register baseline arms as symmetric arena arms. */
export function registerBaselineArmsAsLane(
  laneId: ArenaLaneId = 'A',
  tier: 'fast' | 'balanced' | 'quality' = 'balanced'
): SymmetricArmConfig[] {
  const arms = createBaselineArms();
  return arms.map((arm, i) => ({
    id: `baseline-${arm.algorithm}-arm-${i + 1}`,
    lane: laneId,
    seed: 42,
    modelConfig: { tier, provider: 'builtin', model: arm.algorithm },
    toolConfig: { algorithm: arm.algorithm, habitatType: arm.habitatType },
    schemaVersion: '1.0.0',
  }));
}
