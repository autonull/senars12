import type { FoldQueryContext, AnalyzerResult } from './types';

// ============================================================================
// Performance Analyzer
// ============================================================================

export interface PerformancePatterns {
  ruleExecution: number;
  memoryUsage: number;
  throughput: 'stable' | 'increasing' | 'decreasing';
}

/** Fold query: analyze performance patterns from log. */
export async function analyzePerformancePatternsFold(
  context: FoldQueryContext
): Promise<AnalyzerResult<PerformancePatterns>> {
  const log = context.getLog();
  const ruleStats = context.getRuleStats();

  // Average rule duration from stats
  let avgDuration = 0;
  if (ruleStats?.length) {
    avgDuration = ruleStats.reduce((sum, r) => sum + r.stats.averageDuration, 0) / ruleStats.length;
  }

  // Memory usage from log entries
  let memoryUsage = 0;
  let memEntries = 0;
  for (const entry of log) {
    if (entry.payload.memoryUsage) {
      memoryUsage += entry.payload.memoryUsage as number;
      memEntries++;
    }
  }
  if (memEntries > 0) memoryUsage /= memEntries;

  // Throughput: entries per iteration
  const iterations = new Set(log.map((e) => e.iteration));
  const throughput = iterations.size > 0 ? log.length / iterations.size : 0;

  const patterns: PerformancePatterns = {
    ruleExecution: avgDuration,
    memoryUsage,
    throughput: throughput > 100 ? 'increasing' : throughput > 50 ? 'stable' : 'decreasing',
  };

  return {
    data: patterns,
    meta: {
      queryName: 'performancePatterns',
      timestamp: Date.now(),
      logVersion: log.length,
      entriesScanned: log.length,
    },
  };
}

/** Fold query: identify successful strategies from rule stats. */
export async function identifySuccessfulStrategiesFold(
  context: FoldQueryContext
): Promise<AnalyzerResult<string[]>> {
  const ruleStats = context.getRuleStats();
  let strategies: string[] = [];

  if (ruleStats?.length) {
    strategies = ruleStats
      .filter((r) => r.stats.successfulCalls > 0)
      .sort((a, b) => b.stats.successRate - a.stats.successRate)
      .slice(0, 5)
      .map((r) => r.id);
  }

  return {
    data: strategies,
    meta: {
      queryName: 'successfulStrategies',
      timestamp: Date.now(),
      logVersion: ruleStats?.length ?? 0,
      entriesScanned: ruleStats?.length ?? 0,
    },
  };
}

/** Fold query: analyze task processing patterns. */
export async function analyzeTaskPatternsFold(
  context: FoldQueryContext
): Promise<AnalyzerResult<{ avgProcessingTime: number; queueDepth: number; dropRate: number }>> {
  const log = context.getLog();

  // Find task events
  const taskEvents = log.filter((e) => e.type === 'task_processed' || e.type === 'task_dropped');
  const processed = taskEvents.filter((e) => e.type === 'task_processed');
  const dropped = taskEvents.filter((e) => e.type === 'task_dropped');

  let avgProcessingTime = 0;
  if (processed.length > 0) {
    avgProcessingTime =
      processed.reduce((sum, e) => sum + (e.payload.duration as number), 0) / processed.length;
  }

  const queueDepth = log.filter((e) => e.type === 'task_queued').length;
  const dropRate = taskEvents.length > 0 ? dropped.length / taskEvents.length : 0;

  return {
    data: { avgProcessingTime, queueDepth, dropRate },
    meta: {
      queryName: 'taskPatterns',
      timestamp: Date.now(),
      logVersion: log.length,
      entriesScanned: taskEvents.length,
    },
  };
}
