import { flooredRatio } from '@senars/util/numeric';
import type { Concept } from '@senars/memory/concept';
import type { FoldQueryContext, AnalyzerResult } from './types';
import { detectInefficientChainsFold } from './reasoning-patterns';

// ============================================================================
// Corrections Analyzer
// ============================================================================

export interface IdentifiedIssues {
  contradictions: Array<{ type: string; severity: string; value: number; description: string }>;
  inefficiencies: Array<{ type: string; severity: string; value: number; description: string }>;
  resourceIssues: Array<{ type: string; severity: string; value: number; description: string }>;
  performanceIssues: Array<{ type: string; severity: string; value: number; description: string }>;
}

/** Fold query: identify issues from log. */
export async function identifyIssuesFold(
  context: FoldQueryContext
): Promise<AnalyzerResult<IdentifiedIssues>> {
  const concepts = context.getConcepts();
  const log = context.getLog();

  const issues: IdentifiedIssues = {
    contradictions: [],
    inefficiencies: [],
    resourceIssues: [],
    performanceIssues: [],
  };

  // Resource issues
  const lowPriorityRatio =
    concepts.filter((c) => c.priority < 0.2).length * flooredRatio(1, concepts.length);
  if (lowPriorityRatio > 0.5) {
    issues.resourceIssues.push({
      type: 'high_low_priority_ratio',
      severity: 'medium',
      value: lowPriorityRatio,
      description: 'Over 50% of concepts have low priority',
    });
  }

  if (concepts.length > 100) {
    issues.resourceIssues.push({
      type: 'high_concept_count',
      severity: 'high',
      value: concepts.length,
      description: 'Concept count exceeds recommended limit',
    });
  }

  // Performance issues
  const ruleStats = context.getRuleStats();
  if (ruleStats) {
    const avgDuration =
      ruleStats.reduce((sum, r) => sum + r.stats.averageDuration, 0) / ruleStats.length;
    if (avgDuration > 5000) {
      issues.performanceIssues.push({
        type: 'high_avg_duration',
        severity: 'high',
        value: avgDuration,
        description: 'Average rule duration exceeds 5 seconds',
      });
    }
  }

  // Inefficiencies from chains
  const chains = await detectInefficientChainsFold(context);
  if (chains.data.length > 0) {
    issues.inefficiencies.push({
      type: 'inefficient_chains',
      severity: 'medium',
      value: chains.data.length,
      description: `${chains.data.length} inefficient inference chains detected`,
    });
  }

  // Contradictions from log
  const contradictionEvents = log.filter((e) => e.type === 'contradiction_detected');
  for (const e of contradictionEvents) {
    issues.contradictions.push({
      type: 'contradiction',
      severity: 'high',
      value: 1,
      description: (e.payload.description as string) ?? 'Contradiction detected',
    });
  }

  return {
    data: issues,
    meta: {
      queryName: 'identifyIssues',
      timestamp: Date.now(),
      logVersion: log.length,
      entriesScanned: log.length,
    },
  };
}
