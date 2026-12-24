/**
 * Generic Ledger primitive (REFACTOR.todo4 Phase B).
 * Replaces ~12 bespoke append-only JSONL implementations with one reusable primitive.
 * ParameterLedger is the in-tree prototype; this generalizes its shape.
 */

import { existsSync, promises as fs, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { z } from 'zod';
import { SenarsError } from '@senars/errors';
import { BoundedMap } from './bounded-map';
import { collectUpTo, lastByKey, takeLast } from './collections';
import { errMsg } from '@senars/errors';
import { utcDate } from './format';
import {
  ALL_ROWS,
  appendJsonlRow,
  ensureDir,
  ensureDirSync,
  readJsonlAsync,
  writeJsonl,
} from './fs';

import {
  type BaseLedgerEntry,
  BaseLedgerEntrySchema,
  type CreateLedgerOptions,
  DEFAULT_MIRROR_SIZE,
  DEFAULT_ROLLOVER,
  type LedgerConfig,
  type LedgerInput,
  type LedgerQuery,
  type ResolvedLedgerConfig,
  type ResolvedRollover,
  type RolloverPolicy,
} from './ledger-types';

export type {
  BaseLedgerEntry,
  CreateLedgerOptions,
  LedgerConfig,
  LedgerInput,
  LedgerQuery,
  RolloverPolicy,
} from './ledger-types';
export {
  BaseLedgerEntrySchema,
  DEFAULT_MIRROR_SIZE,
  DEFAULT_ROLLOVER,
} from './ledger-types';
/**
 * Generic append-only ledger with JSONL backing, rotation, retention, and in-memory hot cache.
 */
export class Ledger<T extends BaseLedgerEntry, I = T> {
  readonly #config: ResolvedLedgerConfig<T, I>;
  /** Append-ordered by construction: the key is the append sequence, so eviction drops the oldest. */
  readonly #hotCache: BoundedMap<number, T>;
  /**
   * Append-ordered synchronous window of what this ledger has written, holding the
   * *validated* row. A `BoundedMap` keyed by the append sequence, so eviction
   * drops the oldest and the ordering is the one the file has.
   */
  readonly #mirror: BoundedMap<number, T> | null;
  #hotSeq = 0;
  #currentFile: string | null = null;
  #currentDay: string | null = null;
  #rolloverIndex = 0;
  #currentEntries = 0;

  constructor(config: LedgerConfig<T, I>) {
    const rollover = config.rollover ?? {};
    const hotRetentionMs = config.hotRetentionMs ?? 5 * 60 * 1000;
    const mirrorMaxSize = config.mirror?.maxSize ?? (config.mirror ? DEFAULT_MIRROR_SIZE : 0);
    this.#config = {
      basePath: config.basePath,
      schema: config.schema,
      rollover: {
        ...DEFAULT_ROLLOVER,
        ...rollover,
        pathTemplate:
          rollover.pathTemplate ??
          ((date, index) => (index === 0 ? `${date}.jsonl` : `${date}-${index}.jsonl`)),
      },
      hotRetentionMs,
      hotCacheMaxSize: Math.max(1, config.hotCacheMaxSize ?? 10_000),
      mirrorMaxSize: Math.max(0, mirrorMaxSize),
      onWrite: config.onWrite ?? (() => {}),
      onRead: config.onRead ?? (() => {}),
    };

    this.#hotCache = new BoundedMap<number, T>({
      maxSize: this.#config.hotCacheMaxSize,
      // A non-positive window is the documented way to turn the hot cache off, and
      // a `ttlMs` of 0 would expire every entry on the next read.
      ttlMs: hotRetentionMs > 0 ? hotRetentionMs : Number.POSITIVE_INFINITY,
    });
    this.#mirror =
      mirrorMaxSize > 0
        ? new BoundedMap<number, T>({
            maxSize: mirrorMaxSize,
            // The mirror is bounded by count alone. A TTL would make a synchronous
            // read answer differently depending on when it was asked.
            ttlMs: Number.POSITIVE_INFINITY,
            // Recency refresh is the hot cache's business; the mirror is a window
            // over append order, so eviction must not depend on who read last.
            eviction: 'fifo',
            touchOnRead: false,
            onEvict: config.mirror?.onEvict,
          })
        : null;
  }

  /**
   * Append an entry to the ledger (validates via schema, writes to JSONL), and
   * return the validated row.
   *
   * The return value is the ledger's answer, not the caller's draft: `at` is
   * stamped here, the schema's defaults and coercions are applied, and unknown
   * keys are stripped. A caller that needs the row it wrote reads it here rather
   * than reconstructing it, which is how a pre-validation row came to sit beside
   * its validated twin.
   */
  append(input: LedgerInput<T, I>): T {
    const validated = this.#config.schema.parse({ at: Date.now(), ...input });
    const seq = this.#hotSeq++;
    if (this.#config.hotRetentionMs > 0) this.#hotCache.set(seq, validated);
    this.#mirror?.set(seq, validated);
    this.#writeToFile(validated);
    this.#config.onWrite(validated);
    return validated;
  }

  /**
   * What this ledger has written, synchronously and in append order.
   *
   * The synchronous counterpart to {@link query}, bounded by `mirror.maxSize`;
   * empty unless the mirror was requested. Disk remains authoritative for
   * history — this is the recent window a caller reads between awaits.
   */
  records(): readonly T[] {
    return this.#mirror?.toArray() ?? [];
  }

  /**
   * Records appended after `seq`, and the sequence to ask from next time.
   *
   * The mirror is keyed by the append sequence for exactly this: a caller
   * mirroring this ledger somewhere else — an auto-flushed export file — needs
   * "what is new", and the two ways to get it without a sequence are to re-send
   * the whole window (so an every-thirty-seconds flush rewrites fifty thousand
   * rows) and to diff the entries by content.
   *
   * `seq` starts at `0`. Keys ascend, so a cursor older than the window's floor
   * returns the whole window: the rows evicted before it are the ones a bounded
   * mirror drops, and re-sending the rest is closer than silently sending none.
   */
  recordsSince(seq: number): { entries: readonly T[]; seq: number } {
    const cursor = this.#hotSeq;
    if (!this.#mirror) return { entries: [], seq: cursor };
    const entries: T[] = [];
    for (const [key, entry] of this.#mirror.entries()) {
      if (key >= seq) entries.push(entry);
    }
    return { entries, seq: cursor };
  }

  /**
   * How many records the mirror holds.
   *
   * Not `records().length`: two callers ask this for a count on paths that run
   * per judgment and per command, and materializing a fifty-thousand-entry
   * window to throw it away is the query they were avoiding.
   */
  get size(): number {
    return this.#mirror?.size() ?? 0;
  }

  /** Replace the mirror with entries read back from disk, so a reload continues the window. */
  loadMirror(entries: readonly T[]): void {
    this.#mirror?.clear();
    for (const entry of entries) this.#mirror?.set(this.#hotSeq++, entry);
  }

  /**
   * Query entries with optional filters. The hot cache answers when it is
   * sufficient; otherwise disk is authoritative — every append is written
   * synchronously, so disk rows already contain the cached ones.
   */
  async query(filter: LedgerQuery = {}): Promise<T[]> {
    // `limit` bounds recency: a bounded query returns the newest `limit`
    // matches in append order — the hot-cache window, the indexed
    // episodic path (`takeLast`), and callers such as retrospect all read
    // it that way, while oldest-first made every bounded read blind to
    // rows after the first `limit` ever appended. Materializing the
    // bounded hot cache is deferred to the cases that read it: a bounded
    // query it can answer, and the unreadable-directory fallback.
    const cap = filter.limit ?? ALL_ROWS;
    let hotMatches: T[] | undefined;
    const cached = (): T[] =>
      (hotMatches ??= collectUpTo(this.#hotCache.values(), ALL_ROWS, (e) =>
        this.#matchesFilter(e, filter) ? e : undefined
      ));

    if (filter.limit !== undefined) {
      const cacheMatches = cached();
      if (cacheMatches.length >= filter.limit) return takeLast(cacheMatches, filter.limit);
    }

    const diskMatches = await this.#scanDisk(filter);
    if (diskMatches === null) return takeLast(cached(), cap);
    return takeLast(diskMatches, cap);
  }

  /**
   * Append-order scan of the rollover files collecting every match —
   * `query` slices the newest `limit`, which an oldest-first scan cannot
   * know until it has seen the last file. `null` means the ledger
   * directory is unreadable — the caller falls back to the hot cache.
   *
   * The callback rejects a non-match instead of the loop below skipping
   * one: a reject is how the walk is told to stop asking.
   */
  async #scanDisk(filter: LedgerQuery): Promise<T[] | null> {
    const cap = ALL_ROWS;
    const matches: T[] = [];
    let files: string[];
    try {
      files = await fs.readdir(this.#config.basePath);
    } catch {
      return null;
    }

    const { schema, onRead } = this.#config;
    for (const file of files.filter((f) => f.endsWith('.jsonl')).sort()) {
      if (matches.length >= cap) break;
      const { rows } = await readJsonlAsync(
        join(this.#config.basePath, file),
        (value) => {
          const parsed = schema.safeParse(value);
          return parsed.success && this.#matchesFilter(parsed.data, filter) ? parsed.data : null;
        },
        cap - matches.length
      );
      for (const entry of rows) {
        await onRead(entry);
        matches.push(entry);
      }
    }
    return matches;
  }

  /** Rotate to a new file (daily rollover or cap reached). */
  rotate(): void {
    this.#currentFile = null;
    this.#currentEntries = 0;
    this.#rolloverIndex = 0;
    return;
  }

  /** Compact the ledger: dedupe by a key selector, rewrite files. */
  async compact(keySelector: (entry: T) => string): Promise<{ kept: number; dropped: number }> {
    const all = await this.query({});
    const byKey = lastByKey(all, keySelector);

    // Rollover mode: rewrite all files
    await fs.rm(this.#config.basePath, { recursive: true, force: true }).catch(() => {});
    await ensureDir(this.#config.basePath);

    const date = utcDate();
    const fileName = this.#config.rollover.pathTemplate(date, 0);
    const targetFile = join(this.#config.basePath, fileName);
    await writeJsonl(targetFile, [...byKey.values()]);

    // Reset in-memory state to what the files now hold, so a compaction is
    // observable through `query` and through the synchronous mirror alike.
    this.#hotCache.clear();
    for (const entry of byKey.values()) this.#hotCache.set(this.#hotSeq++, entry);
    this.#mirror?.clear();
    for (const entry of byKey.values()) this.#mirror?.set(this.#hotSeq++, entry);
    this.#currentFile = targetFile;
    this.#currentDay = date;
    this.#currentEntries = byKey.size;
    this.#rolloverIndex = 0;

    return { kept: byKey.size, dropped: all.length - byKey.size };
  }

  /** Get the current file path. */
  getCurrentFile(): string | null {
    return this.#currentFile;
  }

  /** Get the base directory path. */
  getBasePath(): string {
    return this.#config.basePath;
  }

  /** Get hot cache size. */
  getHotCacheSize(): number {
    return this.#hotCache.size();
  }

  /** Release the in-memory views. Every entry is already durable on disk. */
  close(): void {
    this.#hotCache.clear();
    this.#mirror?.clear();
  }

  /** Clear all entries (in-memory views and files). */
  async clear(): Promise<void> {
    this.#hotCache.clear();
    this.#mirror?.clear();
    // In rollover mode, we clear by removing all files in the basePath
    await fs.rm(this.#config.basePath, { recursive: true, force: true }).catch(() => {});
  }

  /** Invalidate hot cache (force next query to read from disk). */
  invalidateHotCache(): void {
    this.#hotCache.clear();
  }

  /** Run the retention sweep manually (deletes files older than retentionDays). */
  async runRetentionSweep(): Promise<void> {
    await this.#pruneOldFiles();
  }

  // ─── Private ───

  #matchesFilter(entry: T, filter: LedgerQuery): boolean {
    if (filter.correlationId && entry.correlationId !== filter.correlationId) return false;
    if (filter.sessionId && entry.sessionId !== filter.sessionId) return false;
    if (filter.since && entry.at < filter.since) return false;
    if (filter.until && entry.at > filter.until) return false;
    return true;
  }

  #writeToFile(entry: T): void {
    const today = utcDate();

    // Daily rollover
    if (today !== this.#currentDay) {
      this.#currentDay = today;
      this.#rolloverIndex = 0;
      // Retention sweep piggybacked on daily rollover
      if (this.#config.rollover.retentionDays) {
        void this.#pruneOldFiles().catch(() => {});
      }
    }

    const fileName = this.#config.rollover.pathTemplate(this.#currentDay!, this.#rolloverIndex);
    const targetFile = join(this.#config.basePath, fileName);

    if (this.#currentFile !== targetFile) {
      this.#currentFile = targetFile;
      this.#currentEntries = 0;
      // A basePath that exists as a file is a misconfiguration. Deleting it here
      // would turn a typo into silent data loss, so the write refuses instead.
      const { basePath } = this.#config;
      if (existsSync(basePath) && !statSync(basePath).isDirectory()) {
        throw new SenarsError(`Ledger basePath is not a directory: ${basePath}`, 'OPERATION_ERROR');
      }
      ensureDirSync(basePath);
    }

    // Per-file cap rollover. A non-positive cap would reset the counter on every
    // attempt and recurse without end, so the floor is applied once here.
    if (this.#currentEntries >= Math.max(1, this.#config.rollover.maxEntriesPerFile)) {
      this.#rolloverIndex++;
      this.#currentFile = null;
      this.#writeToFile(entry);
      return;
    }

    try {
      appendJsonlRow(targetFile, entry);
      this.#currentEntries++;
    } catch (error) {
      throw new SenarsError(`Ledger write failed: ${errMsg(error)}`, 'VALIDATION_ERROR');
    }
  }

  async #pruneOldFiles(): Promise<void> {
    const { retentionDays } = this.#config.rollover;
    if (!retentionDays) return;

    const cutoff = Date.now() - retentionDays * 24 * 60 * 60 * 1000;
    try {
      const files = await fs.readdir(this.#config.basePath);
      for (const file of files) {
        if (!file.endsWith('.jsonl')) continue;

        const dateMatch = file.match(/(\d{4}-\d{2}-\d{2})(?:-\d+)?\.jsonl/);
        if (!dateMatch) continue;

        const dateStr = dateMatch[1];
        if (!dateStr) continue;
        const fileDate = new Date(dateStr).getTime();
        if (fileDate < cutoff) {
          await fs.unlink(join(this.#config.basePath, file)).catch(() => {});
        }
      }
    } catch {
      // Directory may not exist
    }
  }
}

/**
 * Convenience factory for common ledger shapes.
 */
export function createLedger<T extends BaseLedgerEntry, I = T>(
  basePath: string,
  schema: z.ZodType<T, I>,
  options: CreateLedgerOptions<T> = {}
): Ledger<T, I> {
  return new Ledger({ basePath, schema, ...options });
}
