import type { FoldQueryContext, AnalyzerResult } from './types';

// ============================================================================
// Resource Analyzer
// ============================================================================

export interface ResourceUsage {
  conceptCount: number;
  avgConceptPriority: number;
  memoryUsage: number;
  highPriorityConcepts: number;
  lowPriorityConcepts: number;
}

/** Fold query: analyze resource usage from concepts. */
export async function analyzeResourceUsageFold(
  context: FoldQueryContext
): Promise<AnalyzerResult<ResourceUsage>> {
  const concepts = context.getConcepts();
  const priorities = concepts.map((c) => c.priority);

  const memUsage =
    typeof process !== 'undefined' && process.memoryUsage
      ? process.memoryUsage()
      : { heapUsed: 0, heapTotal: 0 };

  const result: ResourceUsage = {
    conceptCount: concepts.length,
    avgConceptPriority:
      priorities.length > 0 ? priorities.reduce((a, b) => a + b, 0) / priorities.length : 0,
    memoryUsage: (memUsage.heapUsed + memUsage.heapTotal) / 2,
    highPriorityConcepts: concepts.filter((c) => c.priority > 0.7).length,
    lowPriorityConcepts: concepts.filter((c) => c.priority < 0.3).length,
  };

  return {
    data: result,
    meta: {
      queryName: 'resourceUsage',
      timestamp: Date.now(),
      logVersion: concepts.length,
      entriesScanned: concepts.length,
    },
  };
}
