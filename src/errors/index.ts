/**
 * E1 (TODO20 Phase 3): kernel-domain error taxonomy. The base `SenarsError`
 * (code + context + wrap) lives in `./senars-error.ts` — single definition;
 * every class here adds typed, grep-able context for its failure mode.
 */
import type { GateName } from '../schemas/gate-io';
import type { SchemaIssue } from '../util/diagnostics';
import { SenarsError } from './senars-error';

export { EngineError, type EngineError as EngineErrorType } from './engine';
export {
  ConfigurationError,
  type ConfigurationError as ConfigurationErrorType,
  OperationError,
  type OperationError as OperationErrorType,
  ValidationError,
  type ValidationError as ValidationErrorType,
} from './nar-errors';
export { PolicyViolation } from './policy';
export type { ErrorCode } from './senars-error';
export { isRetryableError, RETRYABLE_ERROR_CODES, SenarsError } from './senars-error';
export { ToolError, type ToolError as ToolErrorType } from './tool';
export {
  ConnectionError,
  type ConnectionError as ConnectionErrorType,
  TransportError,
  type TransportError as TransportErrorType,
} from './transport';

/** E1: assembly-time failure, typed by the builder step that failed. */
export class BuilderError extends SenarsError {
  constructor(
    message: string,
    readonly step: string,
    context?: Record<string, unknown>,
    options?: ErrorOptions
  ) {
    super(message, 'BUILDER_ERROR', { step, ...context }, options);
    this.name = 'BuilderError';
  }
}

/** E1: per-gate denial, typed by gate and operation. */
export class GateError extends SenarsError {
  constructor(
    message: string,
    readonly gate: GateName,
    readonly reason: string,
    readonly operation: string,
    context?: Record<string, unknown>
  ) {
    super(message, 'GATE_DENIED', { gate, reason, operation, ...context });
    this.name = 'GateError';
  }
}

/** Factory for gate-specific errors — avoids four near-identical subclasses. */
export function createGateError(
  gate: GateName,
  reason: string,
  operation: string,
  context?: Record<string, unknown>
): GateError {
  return new GateError(`${gate} gate denied: ${reason}`, gate, reason, operation, context);
}
