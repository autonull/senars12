/** Faculty engine configuration, invocation context, and stats contracts. */

import type { Clock, IDGenerator } from '@senars/kernel/env';
import type { ILMService } from '@senars/lm/interfaces';
import type { Oracle, OracleRegistry } from '@senars/oracles/oracle';
import type { OraclePinStore } from '@senars/oracles/pins';
import type {
  BindingDecision,
  FacultyManifest,
} from './manifest';
import type {
  FacultyInput,
  FacultyOracleMeta,
  FacultyOutput,
  FacultyRegistry,
  FacultySpec,
} from './specs';

export interface FacultyEngineConfig {
  /** Faculty registry to use (isolated by default). */
  registry?: FacultyRegistry;
  /** Oracle registry to use (isolated by default). */
  oracles?: OracleRegistry;
  /** LM service for standard oracle registry (if not providing custom oracles). */
  lmService?: ILMService | null;
  /** Clock (deterministic clock by default). */
  clock?: Clock;
  /** ID generator (deterministic by default). */
  ids?: IDGenerator;
  /** Pin store for deterministic replay. */
  pinStore?: OraclePinStore;
  /** Default timeout for faculty calls. */
  defaultTimeoutMs?: number;
  /** Whether to enable fallback on oracle failure. */
  enableFallback?: boolean;
  /** Binding manifests (default: one core manifest per registered spec). */
  manifests?: readonly FacultyManifest[];
  /** Whether to emit telemetry. */
  telemetry?: boolean;
}

/** Faculty invocation context. */
export interface FacultyInvocationContext {
  /** Unique invocation ID. */
  invocationId: string;
  /** Faculty being invoked. */
  faculty: string;
  /** Input to the faculty. */
  input: FacultyInput;
  /** Start timestamp. */
  startTs: number;
  /** Oracle call metadata. */
  oracleMeta?: FacultyOracleMeta;
  /** Recorded binding-fold decision for this invocation (S3.1). */
  binding?: BindingDecision;
}

/** Faculty engine statistics. */
export interface FacultyEngineStats {
  totalInvocations: number;
  successfulInvocations: number;
  failedInvocations: number;
  fallbackInvocations: number;
  pinnedInvocations: number;
  totalDurationMs: number;
  byFaculty: Record<
    string,
    {
      calls: number;
      successes: number;
      fallbacks: number;
      avgDurationMs: number;
    }
  >;
}

/** Faculty engine. */
