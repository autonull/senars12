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
import type { GameConfig, GameRegistry } from './habitat';
import { createGameRegistry } from './habitat';
import type { EpisodeResult, LaneId } from './pack';
import { createBaselineGame } from './game-factory';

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
  toolConfig: {
    algorithm: BaselineAlgorithm;
    habitatType: 'bandit' | 'gridworld';
  };
  /** Shared schema version. */
  schemaVersion: string;
}

/** Baseline arm for evaluation. */
export interface BaselineArm {
  /** Arm identifier. */
  id: string;
  /** Algorithm name. */
  algorithm: BaselineAlgorithm;
  /** Configuration. */
  config: BaselineArmConfig;
  /** Game type this arm targets. */
  habitatType: 'bandit' | 'gridworld';
}

/** Cost-quality point for a lane. */
export interface CostQualityPoint {
  /** Lane ID. */
  lane: ArenaLaneId;
  /** Deliberation tier. */
  tier: DeliberationTier;
  /** Mean reward across episodes. */
  meanReward: number;
  /** Standard deviation of reward. */
  stdReward: number;
  /** Mean steps per episode. */
  meanSteps: number;
  /** Total LM calls. */
  totalLmCalls: number;
  /** Total oracle calls. */
  totalOracleCalls: number;
  /** Total wall time in ms. */
  wallTimeMs: number;
  /** Additional metadata. */
  metadata: Record<string, unknown>;
}

/** Cost-quality surface (collection of points). */
export interface CostQualitySurface {
  /** Data points. */
  points: CostQualityPoint[];
  /** Generation timestamp. */
  generatedAt: number;
  /** Configuration. */
  config: { seeds: number[]; episodesPerSeed: number; modelProvider: string };
}

/** Arena runner for a single lane. */
export class LaneArenaRunner {
  private laneConfigs: LaneConfig[];
  private agents: Map<string, ArenaAgent> = new Map();
  private registry: GameRegistry;

  constructor(registry: GameRegistry, laneConfigs: LaneConfig[] = createDefaultLaneConfigs()) {
    this.registry = registry;
    this.laneConfigs = laneConfigs;
  }

  /** Get registry. */
  getRegistry(): GameRegistry {
    return this.registry;
  }

  /** Get lane configs. */
  getLaneConfigs(): LaneConfig[] {
    return this.laneConfigs;
  }

  /** Create agent for lane. */
  createAgent(laneId: ArenaLaneId, tier: DeliberationTier): ArenaAgent {
    const laneConfig = this.laneConfigs.find((lc) => lc.id === laneId && lc.tier === tier);
    if (!laneConfig) {
      throw new SenarsError(`Lane config not found: ${laneId}-${tier}`, 'CONFIGURATION_ERROR');
    }
    // Omit tier from laneConfig spread since it's explicitly set
    const { tier: _tier, ...laneConfigRest } = laneConfig;
    const agent = createArenaAgent(
      `${laneId}-${tier}`,
      `Agent ${laneId}-${tier}`,
      'lane-agent',
      { lane: laneId, tier, ...laneConfigRest }
    );
    this.agents.set(`${laneId}-${tier}`, agent);
    return agent;
  }

  /** Run episode with given agent and game. */
  async runEpisode(
    agent: ArenaAgent,
    game: GameConfig,
    laneConfig: LaneConfig,
    actFn: (perception: any) => Promise<any>
  ): Promise<EpisodeResult> {
    const { createInitialState, stepGame } = await import('./habitat');
    const state = createInitialState(game);
    let terminated = false;
    let totalReward = 0;
    let steps = 0;
    const maxSteps = laneConfig.maxSteps;
    let lastResult: any = null;

    while (!terminated && steps < maxSteps) {
      const perception = state.agent.position
        ? { position: state.agent.position, env: Object.fromEntries(state.env) }
        : { env: Object.fromEntries(state.env) };
      const action = await actFn(perception);
      const gameAction = {
        type: 'step',
        params: action,
        taskId: agent.id,
      };
      lastResult = stepGame(game, state, gameAction, this.registry);
      state.step = lastResult.state.step;
      state.episode = lastResult.state.episode;
      state.entities = lastResult.state.entities;
      state.agent = lastResult.state.agent;
      state.env = lastResult.state.env;
      state.rngState = lastResult.state.rngState;
      totalReward += lastResult.reward;
      terminated = lastResult.terminated;
      steps++;
      if (lastResult.terminated) break;
    }

    return {
      episode: state.episode,
      steps,
      totalReward,
      termination: lastResult?.terminated ? (lastResult.reason ?? 'unknown') : 'maxSteps',
      stepRewards: [],
      lane: laneConfig.id as LaneId,
      metadata: { laneConfig },
    };
  }

  /** Run multiple episodes and aggregate. */
  async runEpisodes(
    agent: ArenaAgent,
    game: GameConfig,
    laneConfig: LaneConfig,
    actFn: (perception: any) => Promise<any>,
    episodes: number
  ): Promise<EpisodeResult[]> {
    const results: EpisodeResult[] = [];
    for (let i = 0; i < episodes; i++) {
      const seededGame = { ...game, seed: game.seed + i };
      const result = await this.runEpisode(agent, seededGame, laneConfig, actFn);
      results.push(result);
    }
    return results;
  }

  /** Evaluate cost/quality surface across lanes and seeds. */
  async evaluateSurface(
    game: GameConfig,
    agentFactory: (laneConfig: LaneConfig) => ArenaAgent,
    agentActFn: (perception: any) => Promise<any>,
    seeds: number[],
    episodesPerSeed: number
  ): Promise<CostQualitySurface> {
    const points: CostQualityPoint[] = [];

    for (const laneConfig of this.laneConfigs) {
      for (const seed of seeds) {
        for (let ep = 0; ep < episodesPerSeed; ep++) {
          const seededGame = { ...game, seed: seed + ep };
          const agent = agentFactory(laneConfig);
          const episodeResults = await this.runEpisodes(agent, seededGame, laneConfig, agentActFn, 1);
          const reward = episodeResults[0]?.totalReward ?? 0;
          const steps = episodeResults[0]?.steps ?? 0;

          points.push({
            lane: laneConfig.id,
            tier: laneConfig.tier,
            meanReward: reward,
            stdReward: 0,
            meanSteps: steps,
            totalLmCalls: 0,
            totalOracleCalls: 0,
            wallTimeMs: 0,
            metadata: { seed, episode: ep, isBaseline: false },
          });
        }
      }
    }

    return {
      points,
      generatedAt: Date.now(),
      config: { seeds, episodesPerSeed, modelProvider: 'builtin' },
    };
  }
}

/** Arena runner factory. */
export function createLaneArenaRunner(
  registry?: GameRegistry,
  laneConfigs: LaneConfig[] = createDefaultLaneConfigs()
): LaneArenaRunner {
  return new LaneArenaRunner(registry ?? createGameRegistry(), laneConfigs);
}

/** Arena match configuration. */
export interface ArenaMatchConfig {
  /** Match ID. */
  id: string;
  /** Lane configurations. */
  laneConfigs: LaneConfig[];
  /** Game for the match. */
  game: GameConfig;
  /** Optional registry. */
  registry?: GameRegistry;
}

/** Arena match runner. */
export class ArenaMatchRunner {
  private matchConfig: ArenaMatchConfig;
  private runner: LaneArenaRunner;

  constructor(matchConfig: ArenaMatchConfig) {
    this.matchConfig = matchConfig;
    this.runner = createLaneArenaRunner(matchConfig.registry, matchConfig.laneConfigs);
  }

  /** Run the match. */
  async run(actFn: (perception: any) => Promise<any>): Promise<ArenaMatch> {
    const game = this.matchConfig.game;
    const laneConfigs = this.matchConfig.laneConfigs;

    const agents: ArenaAgent[] = [];
    for (const laneConfig of laneConfigs) {
      const agent = this.runner.createAgent(laneConfig.id, laneConfig.tier);
      agents.push(agent);
    }

    const results: EpisodeResult[] = [];
    for (const agent of agents) {
      const laneConfig = laneConfigs.find((lc) => lc.id === agent.config.lane && lc.tier === agent.config.tier)!;
      const episodeResults = await this.runner.runEpisodes(agent, game, laneConfig, actFn, 1);
      results.push(...episodeResults);
    }

    return {
      id: this.matchConfig.id,
      agents,
      game,
      type: 'competitive' as const,
      maxEpisodes: 1,
      seed: game.seed,
      results,
      timestamp: Date.now(),
    };
  }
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
  gameRegistry: GameRegistry,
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
        const game = createBaselineGame(arm, seed, maxStepsPerEpisode);
        const startTime = Date.now();
        const algorithm = createBaselineAlgorithm(arm.config);
        // Run episode using the algorithm directly on the game
        const { createBanditGame } = await import('@senars/game/impls/BanditGame');
        const { createGridWorldGame } = await import('@senars/game/impls/GridWorldGame');
        let reward: number;
        if (arm.habitatType === 'bandit') {
          const g = createBanditGame({
            seed,
            numArms: (arm.config.config as any).numArms ?? 3,
            armMeans: [0.2, 0.5, 0.8],
          });
          // EpsilonGreedy/UCB1 runEpisode takes Game<number, number>
          reward = (algorithm as any).runEpisode(g, maxStepsPerEpisode);
        } else {
          const g = createGridWorldGame({
            id: `gw-${seed}`,
            grid: ['S...', '.#..', '..#.', '...G'],
            seed,
          });
          // QLearning/SARSA runEpisode takes EpisodeGame<GridWorldState, GridAction>
          reward = (algorithm as any).runEpisode(g, maxStepsPerEpisode);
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

/** NAL-AB as A/B lane entry point. */
export async function runNalAbAsLane(
  registry: GameRegistry,
  game: GameConfig,
  agentFactory: (laneConfig: LaneConfig) => ArenaAgent,
  agentActFn: (perception: any) => Promise<any>
): Promise<CostQualityPoint[]> {
  const laneConfigs = createDefaultLaneConfigs().filter((lc) => lc.id === 'A' || lc.id === 'B');
  const runner = createLaneArenaRunner(registry, laneConfigs);
  const results: CostQualityPoint[] = [];

  for (const laneConfig of laneConfigs) {
    const agent = agentFactory(laneConfig);
    for (let i = 0; i < 10; i++) {
      const seededGame = { ...game, seed: 42 + i };
      const episodeResults = await runner.runEpisodes(agent, seededGame, laneConfig, agentActFn, 1);
      const reward = episodeResults[0]?.totalReward ?? 0;
      const steps = episodeResults[0]?.steps ?? 0;
      results.push({
        lane: laneConfig.id,
        tier: laneConfig.tier,
        meanReward: reward,
        stdReward: 0,
        meanSteps: steps,
        totalLmCalls: 0,
        totalOracleCalls: 0,
        wallTimeMs: 0,
        metadata: { isNalAb: true, seed: 42 + i },
      });
    }
  }

  return results;
}