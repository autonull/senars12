/** Arena lane configuration contracts and default presets. */

import type { BaselineAlgorithm, BaselineArmConfig } from '@senars/rl/baselines';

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

