/** Oracle vocabulary — operations, inputs, outputs, config, and interface. */

import type { BudgetResource, BudgetSlice } from '@senars/budget/budget';
import type { TimestampMs, UUID } from '@senars/generated/schemas';

/** Oracle operation categories. */
export const ORACLE_OPERATIONS = [
  'lm.generateText',
  'lm.generateObject',
  'lm.stream',
  'retrieval.query',
  'engine.z3',
  'engine.clingo',
  'engine.minisat',
  'engine.tau-prolog',
  'engine.metta',
  'engine.custom',
  'formalization.nlToFormal',
  'formalization.formalToNl',
  'embedding.generate',
  'embedding.rerank',
  'embedding.contrastiveScore',
  'embedding.mineHardNegatives',
  'distillation.record',
  'distillation.fitCalibration',
  'distillation.bakeOff',
  'distillation.validateHead',
  'distillation.loadLock',
  'distillation.applyLock',
  'gbnf.generateGrammar',
  'gbnf.constrainedGenerate',
  'gbnf.getActions',
  'learnedHead.load',
  'learnedHead.evaluate',
  'learnedHead.health',
  'cascade.groundedness',
  'cascade.traceGrade',
  'cascade.wakeGate',
  'cascade.resourceCharge',
  'creditAssignment.mcReturn',
  'creditAssignment.recordMcReturn',
  'creditAssignment.decide',
  'creditAssignment.step',
  'creditAssignment.runEpisode',
  'imagination.generate',
  'imagination.run',
  'imagination.profiles',
  'self.mod.tuneKnob',
  'self.mod.switchStrategy',
  'self.mod.shadowRun',
  'self.mod.scaffoldCapability',
  'self.mod.registerTool',
  'self.mod.registerRule',
  'self.mod.applyFix',
  'transport.cli',
  'transport.http',
  'transport.ws',
  'transport.irc',
  'transport.mcp',
  'transport.stdio',
] as const;

export type OracleOperation = (typeof ORACLE_OPERATIONS)[number];

/** Input for an oracle call. */
export interface OracleInput {
  operation: OracleOperation;
  args: unknown[];
  /** Optional context for pinning/replay (e.g., model, temperature, seed). */
  context?: Record<string, unknown>;
}

/** Output from an oracle call. */
export interface OracleOutput<T = unknown> {
  value: T;
  /** Metadata about the call (latency, tokens, model, etc.). */
  meta: OracleMeta;
}

/** Metadata returned with every oracle call. */
export interface OracleMeta {
  /** Unique call ID for tracing. */
  callId: UUID;
  /** When the call was made. */
  ts: TimestampMs;
  /** Duration in milliseconds. */
  durationMs: number;
  /** Provider/engine that fulfilled the call. */
  provider: string;
  /** Model/engine version. */
  version?: string;
  /** Token usage (for LM calls). */
  tokens?: { prompt: number; completion: number; total: number };
  /** Whether the result came from a pin (replay). */
  pinned: boolean;
  /** Error if the call failed (fail-closed). */
  error?: string;
}

/** Telemetry sink for oracle calls — wired to the log by the caller. */
export type OracleTelemetrySink = (meta: OracleMeta) => void;

/** Configuration for an oracle. */
export interface OracleConfig {
  /** Operation name this oracle handles. */
  operation: OracleOperation;
  /** Provider identifier (e.g., 'openai', 'llamacpp', 'z3'). */
  provider: string;
  /** Model/engine version. */
  version?: string;
  /** Budget resource to charge for this oracle's calls. */
  budgetResource?: BudgetResource;
  /** Default budget slice for charging (can be overridden per-call). */
  budgetSlice?: BudgetSlice;
  /** Whether to enable pinning for deterministic replay. */
  pinning?: boolean;
  /** Timeout in milliseconds. */
  timeoutMs?: number;
  /** Retry configuration. */
  retry?: { attempts: number; backoffMs: number };
  /** Telemetry sink for every call (integrated into the event log). */
  telemetry?: OracleTelemetrySink;
  /** Clock (defaults to a monotonic source; inject for replay). */
  clock?: { now(): TimestampMs };
  /** ID generator (defaults to `crypto.randomUUID`; inject for replay). */
  ids?: { uuid(): UUID };
}

/** The Oracle interface — all external calls implement this. */
export interface Oracle<TInput extends OracleInput = OracleInput, TOutput = unknown> {
  /** The operation this oracle handles. */
  readonly operation: OracleOperation;
  /** The provider this oracle uses. */
  readonly provider: string;
  /** Model/engine version. */
  readonly version?: string;
  /** Budget resource to charge for this oracle's calls. */
  readonly budgetResource?: BudgetResource;

  /** Execute the oracle call. */
  call(input: TInput, budgetSlice?: BudgetSlice): Promise<OracleOutput<TOutput>>;

  /** Check if the oracle is available. */
  isAvailable(): Promise<boolean>;

  /** Get oracle statistics. */
  getStats(): OracleStats;
}

/** Oracle call statistics. */
export interface OracleStats {
  totalCalls: number;
  successfulCalls: number;
  failedCalls: number;
  pinnedCalls: number;
  totalDurationMs: number;
  totalTokens?: number;
  lastError?: string;
}

