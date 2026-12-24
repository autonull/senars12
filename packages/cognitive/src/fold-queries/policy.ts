import { flooredRatio } from '@senars/util/numeric';
import type { FoldQueryContext, AnalyzerResult } from './types';

// ============================================================================
// Policy Analyzer
// ============================================================================

export interface AgentPolicy {
  routingWeights: Record<string, number>;
  toolSelectionBias: Record<string, number>;
  promptBudget: number;
  recencyEpisodes: number;
  updatedAt: number;
}

/** Fold query: recompute policy from log. */
export async function recomputePolicyFold(
  context: FoldQueryContext,
  recencyEpisodes = 100
): Promise<AnalyzerResult<AgentPolicy>> {
  const log = context.getLog();
  const ruleStats = context.getRuleStats();

  const recentLog = log.slice(-recencyEpisodes);

  const routeCounts = new Map<string, number>();
  const toolCounts = new Map<string, number>();

  for (const entry of recentLog) {
    if (entry.type === 'route_selected') {
      routeCounts.set(
        entry.payload.kind as string,
        (routeCounts.get(entry.payload.kind as string) ?? 0) + 1
      );
    } else if (entry.type === 'tool_called') {
      toolCounts.set(
        entry.payload.tool as string,
        (toolCounts.get(entry.payload.tool as string) ?? 0) + 1
      );
    }
  }

  // Normalize to weights
  const totalRoutes = [...routeCounts.values()].reduce((a, b) => a + b, 0);
  const totalTools = [...toolCounts.values()].reduce((a, b) => a + b, 0);

  const routingWeights: Record<string, number> = {};
  for (const [kind, count] of routeCounts)
    routingWeights[kind] = count * flooredRatio(1, totalRoutes);

  const toolSelectionBias: Record<string, number> = {};
  for (const [tool, count] of toolCounts)
    toolSelectionBias[tool] = count * flooredRatio(1, totalTools);

  // Adjust by rule performance if available
  if (ruleStats) {
    for (const rule of ruleStats) {
      const weight = routingWeights[rule.id];
      if (weight !== undefined) {
        routingWeights[rule.id] = weight * (0.5 + rule.stats.successRate * 0.5);
      }
    }
  }

  return {
    data: {
      routingWeights,
      toolSelectionBias,
      promptBudget: 2048,
      recencyEpisodes,
      updatedAt: Date.now(),
    },
    meta: {
      queryName: 'recomputePolicy',
      timestamp: Date.now(),
      logVersion: log.length,
      entriesScanned: recentLog.length,
    },
  };
}
