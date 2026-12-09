/**
 * Effect executor lifecycle (TODO16 §1.3/P5) — the executing half of the
 * intent/effect split. Admission mints `pendingEffects`; this executor
 * performs them post-commit:
 *
 *   queued → claimed → running → done | failed
 *   lease: height-based expiry (deterministic, instance-local seq)
 *   retry: `isRetryable` only, ≤ row `maxEffectAttempts`
 *   exhaustion: dead-letter event + failure outcome (→ standing, §1.7)
 *
 * Every transition is an append-only `EffectEvent` (the fold events a
 * log sink replays); no clock, no randomness — the same inputs produce
 * the same event log. Producers submit; only the executor performs.
 * The retry predicate is injected (`isRetryableError` from
 * `@senars/errors` at the composition root) so the kernel stays free
 * of runtime dependencies.
 */
import type { EffectOutcome, EffectExecutorPort, PendingEffect } from './admission';

export type EffectState = 'queued' | 'claimed' | 'running' | 'done' | 'failed' | 'dead';

export type EffectEventType =
  | 'effect.queued'
  | 'effect.claimed'
  | 'effect.running'
  | 'effect.done'
  | 'effect.failed'
  | 'effect.dead-letter';

export interface EffectEvent {
  readonly type: EffectEventType;
  /** Instance-local height (monotonic transition counter). */
  readonly seq: number;
  readonly effectId: string;
  readonly kind: string;
  readonly attempt: number;
  readonly detail?: string;
}

export interface EffectRecord {
  readonly effect: PendingEffect;
  state: EffectState;
  attempts: number;
  claimedBy?: string;
  /** Seq at which the claim lease expires; reclaimable afterwards. */
  leaseExpiresAtSeq?: number;
  lastError?: string;
}

export type EffectHandler = (effect: PendingEffect) => Promise<EffectOutcome>;

export interface EffectExecutorOptions {
  /** Max attempts per effect (the mutation-class row's `maxEffectAttempts`). */
  readonly maxAttempts: number;
  /** Lease length in instance heights (default 10). */
  readonly leaseHeight?: number;
  /** Retry predicate over the thrown error (injected; see `@senars/errors`). */
  readonly isRetryable: (error: unknown) => boolean;
  /** Optional log sink: every transition is also offered here, in order. */
  readonly onEvent?: (event: EffectEvent) => void;
  /** Performer per effect kind; unknown kinds dead-letter immediately. */
  readonly handlers?: Readonly<Record<string, EffectHandler>>;
}

const errDetail = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

export class EffectExecutor implements EffectExecutorPort {
  private readonly records = new Map<string, EffectRecord>();
  private readonly events: EffectEvent[] = [];
  private seq = 0;
  private readonly maxAttempts: number;
  private readonly leaseHeight: number;
  private readonly isRetryable: (error: unknown) => boolean;
  private readonly onEvent?: (event: EffectEvent) => void;
  private readonly handlers: Readonly<Record<string, EffectHandler>>;

  constructor(options: EffectExecutorOptions) {
    this.maxAttempts = Math.max(1, Math.floor(options.maxAttempts));
    this.leaseHeight = options.leaseHeight ?? 10;
    this.isRetryable = options.isRetryable;
    this.onEvent = options.onEvent;
    this.handlers = options.handlers ?? {};
  }

  /** Current instance height (transitions so far). */
  get height(): number {
    return this.seq;
  }

  /** The append-only transition log (replayable fold events). */
  get log(): readonly EffectEvent[] {
    return this.events;
  }

  get(effectId: string): EffectRecord | undefined {
    return this.records.get(effectId);
  }

  list(state?: EffectState): EffectRecord[] {
    return [...this.records.values()].filter((r) => state === undefined || r.state === state);
  }

  /** Queue minted pending effects (e.g. from a `proposal.admitted` event). */
  enqueue(effects: readonly PendingEffect[]): EffectRecord[] {
    const queued: EffectRecord[] = [];
    for (const effect of effects) {
      if (this.records.has(effect.id)) continue;
      const record: EffectRecord = { effect, state: 'queued', attempts: 0 };
      this.records.set(effect.id, record);
      this.emit('effect.queued', record);
      queued.push(record);
    }
    return queued;
  }

  /** Claim a queued effect under a height lease. */
  claim(effectId: string, owner: string): EffectRecord | undefined {
    const record = this.records.get(effectId);
    if (!record || record.state !== 'queued') return undefined;
    record.state = 'claimed';
    record.claimedBy = owner;
    record.leaseExpiresAtSeq = this.seq + this.leaseHeight;
    this.emit('effect.claimed', record);
    return record;
  }

  /**
   * Reclaim effects whose lease expired at the current height back to
   * `queued` (crash-mid-effect recovery). Returns the reclaimed ids.
   */
  expireLeases(): string[] {
    const reclaimed: string[] = [];
    for (const record of this.records.values()) {
      if (
        (record.state === 'claimed' || record.state === 'running') &&
        record.leaseExpiresAtSeq !== undefined &&
        this.seq >= record.leaseExpiresAtSeq
      ) {
        record.state = 'queued';
        record.claimedBy = undefined;
        record.leaseExpiresAtSeq = undefined;
        this.emit('effect.queued', record);
        reclaimed.push(record.effect.id);
      }
    }
    return reclaimed;
  }

  /** Claim + perform every queued effect; outcomes in submission order. */
  async drain(owner = 'executor'): Promise<EffectOutcome[]> {
    const outcomes: EffectOutcome[] = [];
    for (const record of this.list('queued')) {
      if (this.claim(record.effect.id, owner)) {
        outcomes.push(await this.perform(record));
      }
    }
    return outcomes;
  }

  /** `EffectExecutorPort`: perform one effect with the retry lifecycle. */
  async execute(effect: PendingEffect): Promise<EffectOutcome> {
    const existing = this.records.get(effect.id);
    const record =
      existing ??
      (() => {
        const r: EffectRecord = { effect, state: 'queued', attempts: 0 };
        this.records.set(effect.id, r);
        this.emit('effect.queued', r);
        return r;
      })();
    if (record.state === 'done' || record.state === 'dead') {
      return { effectId: effect.id, ok: record.state === 'done', detail: record.lastError };
    }
    if (record.state === 'queued') this.claim(effect.id, 'executor');
    return this.perform(record);
  }

  private async perform(record: EffectRecord): Promise<EffectOutcome> {
    const handler = this.handlers[record.effect.kind];
    if (!handler) {
      record.state = 'dead';
      record.lastError = `unknown effect kind '${record.effect.kind}'`;
      this.emit('effect.dead-letter', record, record.lastError);
      return { effectId: record.effect.id, ok: false, detail: record.lastError };
    }
    record.state = 'running';
    this.emit('effect.running', record);
    try {
      const outcome = await handler(record.effect);
      if (outcome.ok) {
        record.state = 'done';
        this.emit('effect.done', record, outcome.detail);
        return outcome;
      }
      return await this.fail(record, new Error(outcome.detail ?? 'effect failed'));
    } catch (error) {
      return await this.fail(record, error);
    }
  }

  private async fail(record: EffectRecord, error: unknown): Promise<EffectOutcome> {
    record.attempts += 1;
    record.lastError = errDetail(error);
    const retryable = this.isRetryable(error) && record.attempts < this.maxAttempts;
    if (retryable) {
      this.emit('effect.failed', record, record.lastError);
      record.state = 'queued';
      record.claimedBy = undefined;
      record.leaseExpiresAtSeq = undefined;
      this.emit('effect.queued', record);
      // Retry inline via the port path (bounded by attempts above).
      this.claim(record.effect.id, 'executor');
      return await this.perform(record);
    }
    this.emit('effect.failed', record, record.lastError);
    record.state = 'dead';
    this.emit('effect.dead-letter', record, record.lastError);
    return { effectId: record.effect.id, ok: false, detail: record.lastError };
  }

  private emit(type: EffectEventType, record: EffectRecord, detail?: string): void {
    const event: EffectEvent = {
      type,
      seq: ++this.seq,
      effectId: record.effect.id,
      kind: record.effect.kind,
      attempt: record.attempts,
      ...(detail !== undefined ? { detail } : {}),
    };
    this.events.push(event);
    this.onEvent?.(event);
  }
}
