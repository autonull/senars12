/**
 * Metacognitive Analyzers as Fold Queries — Type Definitions
 */

import type { Episode } from '@senars/types/episodic-memory';
import type { Term } from '@senars/terms/kernel-terms';
import type { Truth } from '@senars/kernel/truth';
import type { ModelRuleStats } from '@senars/types/llm';
import type { Concept } from '@senars/memory/concept';

/** Log entry for fold queries. */
export interface LogEntry {
  /** Entry type. */
  type: string;
  /** Timestamp. */
  timestamp: number;
  /** Iteration. */
  iteration: number;
  /** Payload. */
  payload: Record<string, unknown>;
}

/** Fold query context. */
export interface FoldQueryContext {
  /** Get all log entries. */
  getLog: () => LogEntry[];
  /** Get episodes. */
  getEpisodes: () => Episode[];
  /** Get concepts. */
  getConcepts: () => Concept[];
  /** Get rule stats. */
  getRuleStats: () => ModelRuleStats[] | null;
  /** Get beliefs. */
  getBeliefs: () => Array<{ term: Term; truth: Truth }>;
  /** Get goals. */
  getGoals: () => Array<{ term: Term; truth: Truth }>;
  /** Get questions. */
  getQuestions: () => Array<{ term: Term; truth: Truth }>;
}

/** Analyzer result. */
export interface AnalyzerResult<T> {
  /** Result data. */
  data: T;
  /** Query metadata. */
  meta: {
    queryName: string;
    timestamp: number;
    logVersion: number;
    entriesScanned: number;
  };
}