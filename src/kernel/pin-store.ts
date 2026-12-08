/**
 * Kernel PinStore port — deterministic replay pinning (TODO15 §1.1/S3.2, C44).
 *
 * One port, one surviving implementation (`OraclePinStore`, file-backed):
 * pins capture exact outputs of nondeterministic calls so replay is
 * byte-identical. The port is key-based (`PinKey`); the file store also
 * offers the richer args-based API its engine consumers use, as overloads
 * over the same index. Kernel owns the vocabulary; stores are L2.
 */
import { SenarsError } from '@senars/errors/senars-error';

/** Pin key components for deterministic replay. */
export interface PinKey {
  readonly operation: string;
  readonly queryDigest: string;
  readonly provider: string;
  readonly version?: string;
  readonly context?: Record<string, unknown>;
}

/** The unified pin-store port every implementation satisfies. */
export interface PinStorePort {
  /** Get a pinned value by key. */
  getPin(key: PinKey): Promise<unknown | null>;
  /** Store a pinned value by key. */
  pin(key: PinKey, value: unknown): Promise<void>;
  /** Check if a pin exists for the key. */
  hasPin(key: PinKey): boolean;
}

/** Serialize a pin key to a string for storage. */
export function serializePinKey(key: PinKey): string {
  return `${key.operation}:${key.queryDigest}:${key.provider}:${key.version ?? ''}:${JSON.stringify(key.context ?? {})}`;
}

/** Deserialize a pin key from a string. */
export function deserializePinKey(serialized: string): PinKey {
  const parts = serialized.split(':');
  if (parts.length < 3) throw new SenarsError(`Invalid pin key: ${serialized}`, 'VALIDATION_ERROR');
  const operation = parts[0]!;
  const queryDigest = parts[1]!;
  const provider = parts[2]!;
  const rest = parts.slice(3);
  const version = rest[0] || undefined;
  const context = rest.length > 1 ? JSON.parse(rest.slice(1).join(':')) : undefined;
  return { operation, queryDigest, provider, version, context };
}
