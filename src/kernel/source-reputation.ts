/**
 * Phase E (REFACTOR.todo1): per-source-key track record → trust ceiling
 * multiplier. Trust-not-truth (RewardGate-compatible, C2): adjusts the
 * source-quality ceiling only — never a Truth value. Accumulates from
 * verification signals only (egress-gate rejections, `.react` corrections,
 * peer shadow-validation failures).
 *
 * REFACTOR.todo4 Phase B: now backed by the generic `Ledger<T>` primitive from `@senars/io`.
 */

import { cachePath } from '@senars/config';
import { accumulate, indexMap } from '@senars/util/collections';
import { BaseLedgerEntrySchema, createLedger, type Ledger } from '@senars/util/ledger';
import { LruCache } from '@senars/util/lru-cache';
import { clamp01, flooredRatio } from '@senars/util/numeric';
import { z } from 'zod';
import type { Clock } from './env';
import { createDefaultClock } from './env';

export interface ReputationEntry {
  confirmed: number;
  contradicted: number;
}

export interface SourceReputationOptions {
  /** Multiplier floor (default 0.5). */
  floor?: number;
  /** JSONL persistence sink directory (append-only, ledger-style). */
  path?: string;
  /** Contradictions needed before the multiplier starts dropping (default 2). */
  contradictionsBeforeDecay?: number;
  /** Maximum entries in memory (AIKR bound; default 10000). LRU eviction applies. */
  capacity?: number;
  /** Clock for deterministic ledger timestamps. */
  clock?: Clock;
}

const ReputationDeltaSchema = BaseLedgerEntrySchema.extend({
  key: z.string(),
  delta: z.object({
    confirmed: z.number().optional(),
    contradicted: z.number().optional(),
  }),
});

export type ReputationDeltaEntry = z.infer<typeof ReputationDeltaSchema>;

const zeroReputation = (): ReputationEntry => ({ confirmed: 0, contradicted: 0 });

export const DEFAULT_REPUTATION_PATH = cachePath('parameters', 'source-reputation');
export const DEFAULT_REPUTATION_CAPACITY = 10_000;

/**
 * SourceReputation — now backed by the generic `Ledger<T>` primitive.
 * Maintains the exact same public API for existing consumers.
 */
export class SourceReputation {
  readonly #ledger: Ledger<ReputationDeltaEntry>;
  readonly #entries: LruCache<string, ReputationEntry>;
  readonly #floor: number;
  readonly #decayGate: number;
  readonly #clock: Clock;
  /** Resolves once the persisted ledger has been folded into `#entries`. */
  readonly ready: Promise<void>;

  constructor(options: SourceReputationOptions = {}) {
    this.#floor = options.floor ?? 0.5;
    this.#decayGate = options.contradictionsBeforeDecay ?? 2;
    this.#clock = options.clock ?? createDefaultClock();
    this.#entries = new LruCache({ maxSize: options.capacity ?? DEFAULT_REPUTATION_CAPACITY });

    const path = options.path ?? DEFAULT_REPUTATION_PATH;
    this.#ledger = createLedger<ReputationDeltaEntry>(path, ReputationDeltaSchema);

    this.ready = this.#ledger
      .query({})
      .then((entries) => {
        for (const r of entries) {
          accumulate(this.#entries, r.key, zeroReputation, (entry) => {
            entry.confirmed += r.delta.confirmed ?? 0;
            entry.contradicted += r.delta.contradicted ?? 0;
          });
        }
      })
      .catch(() => {});
  }

  record(key: string, outcome: 'confirmed' | 'contradicted'): void {
    accumulate(this.#entries, key, zeroReputation, (entry) => {
      entry[outcome]++;
    });

    const delta =
      outcome === 'confirmed'
        ? { confirmed: 1, contradicted: 0 }
        : { confirmed: 0, contradicted: 1 };

    this.#ledger.append({
      at: this.#clock.now(),
      key,
      delta,
    });
  }

  /** Clamped trust multiplier: 1.0 default, decays with contradictions, never below floor. */
  multiplier(key: string): number {
    const entry = this.#entries.get(key);
    if (!entry) return 1;
    if (entry.contradicted < this.#decayGate) return 1;
    const share = flooredRatio(entry.contradicted, entry.confirmed + entry.contradicted);
    return Math.max(this.#floor, clamp01(1 - share));
  }

  /** `effectiveCeiling = baseQuality × multiplier` (clamped to [0, 1]). */
  effectiveCeiling(baseQuality: number, key: string): number {
    return clamp01(baseQuality * this.multiplier(key));
  }

  /** Reputation table for `.status` / retrospective audits. */
  table(): ReadonlyMap<string, ReputationEntry & { multiplier: number }> {
    return indexMap(this.#entries, (entry, key) => ({
      ...entry,
      multiplier: this.multiplier(key),
    }));
  }

  get size(): number {
    return this.#entries.size();
  }

  /** Current capacity bound (for diagnostics/tests). */
  get capacity(): number {
    return this.#entries.maxSize;
  }
}
