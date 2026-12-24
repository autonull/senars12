/** Ledger contracts — entry schema, rollover policy, config, and query shapes. */

import { z } from 'zod';

/**
 * Ledger entry schema — all entries carry a timestamp and correlation context.
 * Subclasses extend this with their domain-specific fields via Zod composition.
 */
export const BaseLedgerEntrySchema = z.object({
  /** Unix epoch milliseconds. */
  at: z.number(),
  /** Correlation ID for traceability across subsystems. */
  correlationId: z.string().optional(),
  /** Session ID for dialogue/session-scoped ledgers. */
  sessionId: z.string().optional(),
});

export type BaseLedgerEntry = z.infer<typeof BaseLedgerEntrySchema>;

/**
 * Rotation/rollover policy — parameterized from EpisodicMemory's load-bearing behavior.
 * Every field optional: each is a bound on disk growth with a default, so a
 * caller states a different one deliberately or says nothing.
 */
export interface RolloverPolicy {
  /** Daily rollover: new file per date. */
  daily?: boolean;
  /** Per-file entry cap; rolls to `<date>-<n>.jsonl` when reached. */
  maxEntriesPerFile?: number;
  /** Retention: delete files older than this many days. */
  retentionDays?: number;
  /** Custom path template. Default: `<basePath>/<date>[-<n>].jsonl`. */
  pathTemplate?: (date: string, index: number) => string;
}

/** Rollover with every field filled — what the ledger actually runs on. */
export type ResolvedRollover = Required<RolloverPolicy>;

/**
 * The ledger's default rollover: one file per day, ten thousand entries in it,
 * thirty days of history. Every field is a bound on disk growth rather than a
 * preference, so a caller states a different one deliberately or takes this.
 *
 * Declared here because the constructor reads it: the value a `Ledger` gets for
 * an omitted field and the value a caller can name are the same number, not two
 * that can drift.
 */
export const DEFAULT_ROLLOVER = Object.freeze({
  daily: true,
  maxEntriesPerFile: 10_000,
  retentionDays: 30,
});

/**
 * Query filter for ledger entries.
 */
export interface LedgerQuery {
  correlationId?: string;
  sessionId?: string;
  since?: number;
  until?: number;
  limit?: number;
}

/**
 * Ledger configuration.
 */
export interface LedgerConfig<T extends BaseLedgerEntry, I = T> {
  /** Base directory for JSONL files. */
  basePath: string;
  /** Zod schema for entry validation (extends BaseLedgerEntrySchema). */
  schema: z.ZodType<T, I>;
  /** Rotation/rollover policy (all fields optional, defaults applied). */
  rollover?: RolloverPolicy;
  /** In-memory retention window for hot queries (ms). Default: 5 minutes; `0` disables the hot cache. */
  hotRetentionMs?: number;
  /** Hard cap on hot-cache entries, so a burst inside one retention window cannot grow without bound. Default: 10 000. */
  hotCacheMaxSize?: number;
  /**
   * Retain every appended entry for synchronous reads, up to `maxSize`.
   *
   * The hot cache expires, and {@link Ledger.query} is async, so a caller that
   * needs a synchronous view of what it has written — a parameter table read on
   * the CLI's own thread, a calibration fit over the labels just recorded — had
   * no way to get one. Five wrappers each answered it by keeping their own
   * parallel array beside the ledger: unbounded, never trimmed, and holding the
   * *pre-validation* row while the file held the validated one. The mirror is
   * that view, owned here and bounded here.
   *
   * Opt-in because it costs an entry per append; omit it and the ledger writes
   * to disk alone.
   *
   * `onEvict` fires when the window drops a row, which is how a caller releases
   * whatever it kept *beside* the ledger for that row — a decoded embedding, a
   * pooled buffer. A side structure with its own lifetime drifts from the window
   * that was supposed to bound it, which is how an unbounded index survived next
   * to a bounded ledger.
   */
  mirror?: { maxSize?: number; onEvict?: (entry: T) => void };
  /** Optional pre-write hook (e.g., for sidecar updates like JudgmentDataset vectors). */
  onWrite?: (entry: T) => void | Promise<void>;
  /** Optional post-read hook for enriching entries (e.g., loading sidecar vectors). */
  onRead?: (entry: T) => void | Promise<void>;
}

/**
 * Factory options for `createLedger`: {@link LedgerConfig} without the two fields
 * it takes as its own parameters. They were a second field-for-field copy of the
 * optional half, with a doc line each to keep in step.
 */
export type CreateLedgerOptions<T extends BaseLedgerEntry, I = T> = Omit<
  LedgerConfig<T, I>,
  'basePath' | 'schema'
>;

/**
 * A ledger entry as a producer supplies it, typed by the schema's *input* side.
 *
 * `at` is stamped by the ledger, so a caller that has no timestamp to offer does
 * not write the fallback itself. Four wrappers each open-coded
 * `{ ...entry, at: entry.at ?? Date.now() }` and cast the result to the entry type,
 * which is `append`'s own line restated.
 *
 * Derived from `I` rather than `T` so a field the schema *fills in* — a default,
 * a coercion — is optional here. Typed from the output it would look required and
 * push the very cast this type exists to delete back onto the caller.
 */
export type LedgerInput<T extends BaseLedgerEntry, I = T> = Omit<I, 'at'> & { at?: number };

/**
 * Internal config with every default applied.
 */
export interface ResolvedLedgerConfig<T extends BaseLedgerEntry, I> {
  basePath: string;
  schema: z.ZodType<T, I>;
  rollover: ResolvedRollover;
  hotRetentionMs: number;
  hotCacheMaxSize: number;
  /** `0` = no mirror; a synchronous read then reports nothing. */
  mirrorMaxSize: number;
  onWrite: (entry: T) => void | Promise<void>;
  onRead: (entry: T) => void | Promise<void>;
}

/** The mirror's default ceiling — a window of history, not a second source of truth. */
export const DEFAULT_MIRROR_SIZE = 10_000;

