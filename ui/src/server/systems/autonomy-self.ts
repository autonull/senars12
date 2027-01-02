import type { AutonomyStatus, SelfStatus } from '@senars/protocol/index';
import type { SystemsExtras, SystemsRuntime } from './types';
import { mapTrace, reasonOf, unavailable } from './helpers';

export function autonomyStatus(runtime?: SystemsRuntime): AutonomyStatus {
  const base = {
    config: null,
    running: false,
    cycle: runtime?.getCycleCount?.() ?? 0,
    lastTick: null,
    ticks: 0,
    policyOptimizer: {
      available: false,
      reason: 'AutonomyPolicyOptimizer is not attached to this runtime.',
    },
  };
  if (!runtime) return { availability: unavailable('No NAR runtime is active.'), ...base };
  try {
    const snapshot = runtime.getAutonomyStatus?.();
    const config = snapshot?.config ?? runtime.getAutonomyConfig?.();
    if (!config) return { availability: unavailable('Autonomy config is not exposed by this runtime.'), ...base };
    return {
      availability: { available: true },
      config: {
        enabled: config.enabled,
        mode: config.mode,
        hz: config.hz,
        maxCyclesPerWindow: config.maxCyclesPerWindow,
        maxWallClockMsPerWindow: config.maxWallClockMsPerWindow,
        backpressureThreshold: config.backpressureThreshold,
        policies: { ...config.policies },
        curiosity: { ...config.curiosity },
        consolidation: { ...config.consolidation },
      },
      running: snapshot?.running ?? false,
      cycle: runtime.getCycleCount?.() ?? 0,
      lastTick: snapshot?.lastTick ?? null,
      ticks: snapshot?.ticks ?? 0,
      policyOptimizer: {
        available: false,
        reason: 'AutonomyPolicyOptimizer is not attached to this runtime.',
      },
    };
  } catch (error) {
    return { availability: unavailable(`Autonomy inspection failed: ${reasonOf(error)}`), ...base };
  }
}

export function selfStatus(runtime?: SystemsRuntime, extras: SystemsExtras = {}): SelfStatus {
  const proposals = extras.proposals ?? {
    availability: unavailable('No learning proposal service is active for this backend.'),
    items: [],
    stats: null,
  };
  const selfMod = extras.selfMod ?? {
    availability: unavailable('Self-modification status is unavailable for this backend.'),
    enabled: false,
    allowedPaths: [],
  };
  if (!runtime) {
    return {
      availability: unavailable('No NAR runtime is active.'),
      reasoning: null,
      proposals,
      selfMod,
    };
  }
  const analyzer = runtime.getSelfAnalyzer?.();
  if (!analyzer) {
    return {
      availability: unavailable('ReasoningAboutReasoning is not enabled on this runtime.'),
      reasoning: null,
      proposals,
      selfMod,
    };
  }
  try {
    const state = analyzer.querySystemState?.() ?? {};
    const reasoning = analyzer.getReasoningState?.();
    const monitor = state.performanceMonitors ?? {};
    const context = state.currentContext ?? {};
    const usage = monitor.memoryUsage;
    return {
      availability: { available: true },
      reasoning: {
        running: Boolean(analyzer.isRunning),
        active: reasoning?.active ?? false,
        performanceTrend: state.performanceTrend ?? 'unknown',
        performance: reasoning?.performance ?? 'unknown',
        reasoningSteps: reasoning?.reasoningSteps ?? 0,
        monitorsActive: reasoning?.monitorsActive ?? 0,
        pendingMetaTasks: reasoning?.pendingMetaTasks ?? 0,
        lastUpdate: reasoning?.lastUpdate ?? Date.now(),
        throughput: monitor.throughput ?? 0,
        memorySize: context.memorySize ?? 0,
        conceptCount: context.conceptCount ?? 0,
        ...(typeof usage?.heapUsed === 'number' ? { heapUsed: usage.heapUsed } : {}),
        ...(typeof usage?.heapTotal === 'number' ? { heapTotal: usage.heapTotal } : {}),
        trace: mapTrace(state.reasoningTrace ?? []),
      },
      proposals,
      selfMod,
    };
  } catch (error) {
    return {
      availability: unavailable(`Self inspection failed: ${reasonOf(error)}`),
      reasoning: null,
      proposals,
      selfMod,
    };
  }
}

