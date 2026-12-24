import { PRESSURE } from '@senars/util/constants';
import type { Concept } from './concept';
import type { ResolvedMemoryConfig } from './config';
import type { MemoryHealth } from './health';
import type { MemoryStatistics, StorePressure } from './ports/index';
import { calculateConceptStats, storePressure, tallyConcepts } from './state';

export const computeTotals = (concepts: Iterable<Concept>) => tallyConcepts(concepts);

export function pressureBreakdown(
  concepts: Iterable<Concept>,
  config: ResolvedMemoryConfig
): StorePressure {
  return storePressure(computeTotals(concepts), config);
}

export interface StatisticsContext {
  concepts: Iterable<Concept>;
  config: ResolvedMemoryConfig;
  focusSize: number;
  archiveSize: () => number;
  indexStats: () => MemoryStatistics['indexStats'];
  archiveStats: () => MemoryStatistics['archiveStats'];
}

export function computeStatistics(context: StatisticsContext): MemoryStatistics {
  const stats = calculateConceptStats(context.concepts);
  // One tally, not two: the bounds read the counts the pass above already
  // made rather than sweeping the store a second time to re-derive them.
  const { concepts, tasks, capacity: pressure } = storePressure(stats, context.config);
  const result: MemoryStatistics = {
    totalConcepts: stats.totalConcepts,
    totalTasks: stats.totalTasks,
    focusedConcepts: context.focusSize,
    archivedConcepts: context.config.enableArchive ? context.archiveSize() : 0,
    memoryPressure: pressure,
    utilization: pressure,
    pressureByBound: { concepts, tasks },
    conceptDistribution: {
      lowPriority: stats.lowPriority,
      mediumPriority: stats.mediumPriority,
      highPriority: stats.highPriority,
    },
  };

  if (context.config.enableIndexing) result.indexStats = context.indexStats();
  if (context.config.enableArchive) result.archiveStats = context.archiveStats();
  return result;
}

export function computeMemoryHealth(
  utilization: number,
  cyclesSinceConsolidation: number,
  consolidationInterval: number
): MemoryHealth {
  const consolidationNeeded = cyclesSinceConsolidation >= consolidationInterval;
  return {
    isHealthy: utilization < PRESSURE.CRITICAL && !consolidationNeeded,
    pressureLevel: utilization,
    consolidationNeeded,
    forgettingNeeded: utilization > PRESSURE.ARCHIVE,
    recommendations: [],
  };
}
