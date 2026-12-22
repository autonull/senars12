/**
 * Rule Processor Types — host view, execution entries and meta-depth state.
 */

import type { DriveManager } from '@senars/drives';
import type { Term } from '@senars/terms';
import type { Task } from '@senars/types';

export interface ModelRuleExecutionEntry {
  ruleId: string;
  ruleName: string;
  status: 'fired' | 'skipped' | 'timeout' | 'aborted';
  durationMs: number;
  tasksProduced: number;
  timestamp: number;
}

/**
 * Narrow read-only view of the owning engine that the processor needs. Keeps
 * the rule layer free of any dependency on the NAR facade (dependency
 * inversion: the host is injected structurally, not imported).
 */
export interface RuleProcessorHost {
  getBeliefs(filter?: Record<string, unknown>): Task[];
  getDriveManager(): DriveManager | undefined;
  /** Optional: constitution refusal for rule conclusions (TODO16 §1.9). Absent ⇒ no refusal. */
  violatesConstitution?(term: Term): boolean;
  /** Optional: the cycle a rule fire belongs to, stamped onto the fire record. */
  getCycleCount?(): number;
  /** Optional: the run correlation a fire belongs to, stamped onto the fire record (C3.1). */
  getCorrelationId?(): string | undefined;
}

/**
 * Meta-reasoning nesting. A high-water mark rather than a spend: the number a
 * meta derivation is *at* in the chain, which is structural. The spend — how
 * many meta derivations a step may make — is the `control-work` scope (A7), so
 * there is one place that answers "how much" and this only answers "how deep".
 */
export interface MetaDepthState {
  currentDepth: number;
  maxDepth: number;
}
