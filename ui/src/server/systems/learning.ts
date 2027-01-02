import type { LearningStatus, RlfpStatus } from '@senars/protocol/index';
import type { SystemsExtras, SystemsRuntime } from './types';
import { reasonOf, unavailable } from './helpers';

export function learningStatus(runtime?: SystemsRuntime, extras: SystemsExtras = {}): LearningStatus {
  const proposals = extras.proposals ?? {
    availability: unavailable('No learning proposal service is active for this backend.'),
    items: [],
    stats: null,
  };
  const unavailableProposalLog = 0;
  if (!runtime) {
    return {
      availability: unavailable('No NAR runtime is active.'),
      schemaInduction: {
        availability: unavailable('No NAR runtime is active.'),
        schemas: [],
        chainPressure: 0,
        derivationChains: 0,
      },
      mining: {
        availability: unavailable('No NAR runtime is active.'),
        size: 0,
        pressure: 0,
        candidates: [],
      },
      episodeConsolidation: {
        availability: unavailable('No NAR runtime is active.'),
        size: 0,
        pressure: 0,
      },
      domainLearners: {
        availability: unavailable('No NAR runtime is active.'),
        domains: [],
      },
      surprise: unavailable('No NAR runtime is active.'),
      proposals,
      proposalLogCount: unavailableProposalLog,
    };
  }
  try {
    const chains = runtime.getDerivationChains?.() ?? [];
    const inductor = runtime.getSchemaInductor?.();
    const mining = runtime.getMiningBag?.();
    const consolidator = runtime.getEpisodeConsolidator?.();
    return {
      availability: { available: true },
      schemaInduction: inductor
        ? {
            availability: { available: true },
            schemas: (inductor.getSchemas?.() ?? []).map((schema) => ({
              id: schema.id,
              template: schema.template,
              variables: [...schema.variables],
              examples: [...schema.examples],
              confidence: schema.confidence,
              usageCount: schema.usageCount,
              lastUsed: schema.lastUsed,
            })),
            chainPressure: inductor.chainPressure ?? 0,
            derivationChains: chains.length,
          }
        : {
            availability: unavailable(
              'Schema induction needs an attached LM service; no SchemaInductor is active.'
            ),
            schemas: [],
            chainPressure: 0,
            derivationChains: chains.length,
          },
      mining: mining
        ? {
            availability: { available: true },
            size: mining.size ?? 0,
            pressure: mining.pressure ?? 0,
            candidates: (mining.peek?.() ?? []).map((candidate) => ({
              rubric: candidate.rubric,
              text: candidate.text,
              source: candidate.source,
              ...(candidate.margin !== undefined ? { margin: candidate.margin } : {}),
            })),
          }
        : {
            availability: unavailable('Hard-negative mining is disabled (hardNegativeMining not configured).'),
            size: 0,
            pressure: 0,
            candidates: [],
          },
      episodeConsolidation: consolidator
        ? {
            availability: { available: true },
            size: consolidator.size ?? 0,
            pressure: consolidator.pressure ?? 0,
          }
        : {
            availability: unavailable('Episode consolidation is disabled (episodeConsolidation not configured).'),
            size: 0,
            pressure: 0,
          },
      domainLearners: {
        availability: unavailable('No domain learner registry is attached to this runtime.'),
        domains: [],
      },
      surprise: unavailable('No surprise detector is attached to this runtime.'),
      proposals,
      proposalLogCount: runtime.getProposalLog?.().length ?? 0,
    };
  } catch (error) {
    return {
      availability: unavailable(`Learning inspection failed: ${reasonOf(error)}`),
      schemaInduction: {
        availability: unavailable(`Learning inspection failed: ${reasonOf(error)}`),
        schemas: [],
        chainPressure: 0,
        derivationChains: 0,
      },
      mining: {
        availability: unavailable(`Learning inspection failed: ${reasonOf(error)}`),
        size: 0,
        pressure: 0,
        candidates: [],
      },
      episodeConsolidation: {
        availability: unavailable(`Learning inspection failed: ${reasonOf(error)}`),
        size: 0,
        pressure: 0,
      },
      domainLearners: {
        availability: unavailable(`Learning inspection failed: ${reasonOf(error)}`),
        domains: [],
      },
      surprise: unavailable(`Learning inspection failed: ${reasonOf(error)}`),
      proposals,
      proposalLogCount: unavailableProposalLog,
    };
  }
}

export function rlfpStatus(runtime?: SystemsRuntime): RlfpStatus {
  const empty = {
    trajectoryCount: 0,
    lastOptimizeTime: null,
    preferenceCount: 0,
    preferences: [],
    policyOptimizer: { available: false, config: null, strategies: [], bestStrategy: null },
    rewardModel: { available: false, featureImportance: [] },
    knobs: [],
  };
  if (!runtime) return { availability: unavailable('No NAR runtime is active.'), ...empty };
  const rlfp = runtime.getRLFP?.();
  if (!rlfp) {
    return {
      availability: unavailable('RLFP learner is not configured (enableRLFP is false).'),
      ...empty,
    };
  }
  try {
    const optimizer = rlfp.policyOptimizerPublic;
    const strategies = (optimizer?.getAllStrategies?.() ?? []).map((name) => {
      const stats = optimizer?.getStrategyStats?.(name);
      return {
        name,
        ...(stats?.priority !== undefined ? { priority: stats.priority } : {}),
        ...(stats?.successRate !== undefined ? { successRate: stats.successRate } : {}),
        ...(stats?.avgReward !== undefined ? { avgReward: stats.avgReward } : {}),
      };
    });
    const rawConfig = optimizer?.getConfig?.();
    const config = rawConfig
      ? {
          explorationRate: rawConfig.explorationRate ?? 0,
          learningRate: rawConfig.learningRate ?? 0,
          discountFactor: rawConfig.discountFactor ?? 0,
          maxIterations: rawConfig.maxIterations ?? 0,
          convergenceThreshold: rawConfig.convergenceThreshold ?? 0,
        }
      : null;
    const model = rlfp.rewardModelPublic;
    const featureImportance = model?.getFeatureImportance
      ? [...model.getFeatureImportance().entries()].map(([feature, weight]) => ({ feature, weight }))
      : [];
    const rawPreferences = rlfp.preferences ?? [];
    return {
      availability: { available: true },
      trajectoryCount: rlfp.trajectoryCount ?? 0,
      lastOptimizeTime: rlfp.lastOptimizeTime ?? null,
      preferenceCount: rawPreferences.length,
      preferences: rawPreferences.slice(-20).map((preference) => ({
        preference: preference.preference,
        timestamp: preference.timestamp,
        files: { A: preference.files.A, B: preference.files.B },
        stepsA: preference.trajectoryA?.length ?? 0,
        stepsB: preference.trajectoryB?.length ?? 0,
      })),
      policyOptimizer: {
        available: Boolean(optimizer),
        config,
        strategies,
        bestStrategy: optimizer?.getBestStrategy?.() ?? null,
      },
      rewardModel: {
        available: Boolean(model?.getFeatureImportance),
        featureImportance,
      },
      knobs: Object.entries(rlfp.getTunableKnobs?.() ?? {}).map(([name, knob]) => ({
        name,
        current: knob.current,
        min: knob.min,
        max: knob.max,
        step: knob.step,
      })),
    };
  } catch (error) {
    return {
      availability: unavailable(`RLFP inspection failed: ${reasonOf(error)}`),
      ...empty,
    };
  }
}

