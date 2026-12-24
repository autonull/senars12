import type { FoldQueryContext, AnalyzerResult } from './types';
import type { TermPattern } from './term-patterns';
import type { PerformancePatterns } from './performance';
import type { ResourceUsage } from './resource';
import { analyzeTermPatternsFold } from './term-patterns';
import { identifySuccessfulStrategiesFold, analyzePerformancePatternsFold, analyzeTaskPatternsFold } from './performance';
import { analyzeResourceUsageFold } from './resource';

// ============================================================================
// Reasoning Pattern Analyzer
// ============================================================================

export interface InferenceChain {
  startTerm: string;
  endTerm: string;
  length: number;
  success: boolean;
  duration: number;
}

export interface PatternAnalysis {
  frequentPatterns: TermPattern[];
  inefficientChains: InferenceChain[];
  successfulStrategies: string[];
  performancePatterns: PerformancePatterns;
  resourceUsage: ResourceUsage;
  taskProcessingPatterns: { avgProcessingTime: number; queueDepth: number; dropRate: number };
}

/** Fold query: detect inefficient inference chains. */
export async function detectInefficientChainsFold(
  context: FoldQueryContext,
  maxDuration = 1000
): Promise<AnalyzerResult<InferenceChain[]>> {
  const log = context.getLog();

  // Look for derivation events with long durations
  const derivationEvents = log.filter(
    (e) => e.type === 'derivation' && (e.payload.duration as number) > maxDuration
  );

  const chains: InferenceChain[] = derivationEvents
    .map((e) => ({
      startTerm: e.payload.startTerm as string,
      endTerm: e.payload.endTerm as string,
      length: e.payload.length as number,
      success: e.payload.success as boolean,
      duration: e.payload.duration as number,
    }))
    .slice(0, 10);

  return {
    data: chains,
    meta: {
      queryName: 'inefficientChains',
      timestamp: Date.now(),
      logVersion: log.length,
      entriesScanned: derivationEvents.length,
    },
  };
}

/** Fold query: full pattern analysis. */
export async function analyzeReasoningPatternsFold(
  context: FoldQueryContext
): Promise<AnalyzerResult<PatternAnalysis>> {
  const [patterns, chains, strategies, performance, resources, tasks] = await Promise.all([
    analyzeTermPatternsFold(context),
    detectInefficientChainsFold(context),
    identifySuccessfulStrategiesFold(context),
    analyzePerformancePatternsFold(context),
    analyzeResourceUsageFold(context),
    analyzeTaskPatternsFold(context),
  ]);

  return {
    data: {
      frequentPatterns: patterns.data,
      inefficientChains: chains.data,
      successfulStrategies: strategies.data,
      performancePatterns: performance.data,
      resourceUsage: resources.data,
      taskProcessingPatterns: tasks.data,
    },
    meta: {
      queryName: 'patternAnalysis',
      timestamp: Date.now(),
      logVersion: context.getLog().length,
      entriesScanned: context.getLog().length,
    },
  };
}
