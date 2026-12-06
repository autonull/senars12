/**
 * Phase C (REFACTOR.todo1): the AIKR-Bounded Processor — a six-stage bag
 * pattern (admit → accumulate → trigger → process → emit → decay) shared by
 * every self-maintaining cognitive process (SchemaInductor, ContrastiveMemory).
 * All accumulation is capacity-bounded, decays, evicts, and triggers only
 * under pressure (AIKR); processing is interruptible via AbortSignal and
 * deterministic under an injected RandomSource.
 */

import type { Bag, BagItem, BagOptions } from '@senars/bag';
import { createBag } from '@senars/bag';
import { incrementCount, selectTopN } from '@senars/util/collections';
import { LruCache } from '@senars/util/lru-cache';
import { invTemperature, softmax, softmaxWeights } from '@senars/util/numeric';
import {
  ambientRng,
  type RandomSource,
  type Weighted,
  weightedSample,
  weightedSampleBy,
} from '@senars/util/random';

/**
 * One answer for the AIKR pressure gate. A process that declares a different
 * threshold is making a deliberate, named choice — not quietly restating this.
 */
export const DEFAULT_PRESSURE_THRESHOLD = 0.7;
/** Items examined per pass when a caller names no budget. */
export const DEFAULT_AIKR_BUDGET = 4;

export interface BagSamplingStrategy<T extends BagItem> {
  readonly name: string;
  readonly description: string;
  /** Select up to `budget` items; never mutates the source array. */
  select(items: T[], budget: number, rng: RandomSource): T[];
}

/** Shared options for AIKR-bounded bags (capacity, pressure, decay, budget). */
export interface AikrBagOptions {
  /** Bag capacity (AIKR bound). */
  capacity?: number;
  /**
   * Pressure threshold below which processing is inert
   * (default {@link DEFAULT_PRESSURE_THRESHOLD}).
   */
  pressureThreshold?: number;
  /** Priority floor below which decayed items are forgotten (bag forgetRate). */
  forgetRate?: number;
  /** Default items examined per pass (default {@link DEFAULT_AIKR_BUDGET}). */
  budget?: number;
  /** Injected randomness for sampling (default `ambientRng`). */
  rng?: RandomSource;
}

/** One construction path for every AIKR-bounded bag — capacity is the caller's bound, the rest threads through. */
export const createAikrBag = <T extends BagItem>(
  options: AikrBagOptions & Pick<BagOptions, 'clock' | 'id'> & { capacity: number }
): Bag<T> =>
  createBag<T>({
    capacity: options.capacity,
    forgetRate: options.forgetRate,
    rng: options.rng,
    ...(options.clock ? { clock: options.clock } : {}),
    ...(options.id ? { id: options.id } : {}),
  });

export const FAIRNESS_TRACKED_CAPACITY = 1024;

/**
 * Softmax over priority with temperature (default T=1.0). Controllable
 * exploration/exploitation: T→∞ uniform, T→0 greedy.
 */
export class BagPrioritySampling<T extends BagItem> implements BagSamplingStrategy<T> {
  readonly name = 'priority-softmax';
  readonly description = 'Softmax over priority with temperature';
  constructor(private readonly temperature = 1.0) {}
  select(items: T[], budget: number, rng: RandomSource): T[] {
    const t = invTemperature(this.temperature);
    return weightedSampleBy(
      softmaxWeights(items, (item) => item.priority * t),
      budget,
      rng
    );
  }
}

/** Power-law weights `priority^α` — α>1 exploits the tail, α<1 explores. */
export class PowerLawSampling<T extends BagItem> implements BagSamplingStrategy<T> {
  readonly name = 'power-law';
  readonly description = 'Power-law weights over priority';
  constructor(private readonly alpha = 1.5) {}
  select(items: T[], budget: number, rng: RandomSource): T[] {
    return weightedSampleBy(
      softmaxWeights(items, (item) => Math.log(Math.max(item.priority, 1e-9) ** this.alpha)),
      budget,
      rng
    );
  }
}

/**
 * Aging boost: `effectivePriority = priority × (1 + ageFactor ×
 * cyclesSinceLastSample)`. Guarantees stale items eventually reappear
 * (Proof Obligation #6, scheduler fairness).
 */
export class FairnessSampling<T extends BagItem> implements BagSamplingStrategy<T> {
  readonly name = 'fairness';
  readonly description = 'Aging boost for stale item fairness';
  /** Aging counters, bounded by recency: unbounded, this grew with every id the bag ever admitted. */
  readonly #sinceSampled: LruCache<string, number> = new LruCache({
    maxSize: FAIRNESS_TRACKED_CAPACITY,
  });
  constructor(
    private readonly ageFactor = 0.5,
    private readonly temperature = 1.0
  ) {}

  select(items: T[], budget: number, rng: RandomSource): T[] {
    const t = invTemperature(this.temperature);
    const picked = weightedSampleBy(
      softmaxWeights(items, (item) => {
        const age = this.#sinceSampled.get(item.id) ?? 0;
        return item.priority * (1 + this.ageFactor * age) * t;
      }),
      budget,
      rng
    );
    const pickedIds = new Set(picked.map(({ id }) => id));
    for (const { id } of items) {
      if (pickedIds.has(id)) this.#sinceSampled.set(id, 0);
      else incrementCount(this.#sinceSampled, id);
    }
    return picked;
  }

  /** Aging counters of an item since its last selection. */
  cyclesSinceLastSample(id: string): number {
    return this.#sinceSampled.get(id) ?? 0;
  }
}

/** Truncate to the top-k priorities, then softmax within the truncated set. */
export class TopKSampling<T extends BagItem> implements BagSamplingStrategy<T> {
  readonly name = 'top-k';
  readonly description = 'Top-k truncation with softmax';
  constructor(
    private readonly temperature = 1.0,
    private readonly k?: number
  ) {}
  select(items: T[], budget: number, rng: RandomSource): T[] {
    const k = Math.max(this.k ?? budget, budget);
    const top = selectTopN(items, k, (item) => item.priority);
    const t = invTemperature(this.temperature);
    return weightedSampleBy(
      softmaxWeights(top, (item) => item.priority * t),
      budget,
      rng
    );
  }
}

/** Legacy raw proportional sampling — exact `PriorityBag.sample()` parity. */
export class PriorityProportional<T extends BagItem> implements BagSamplingStrategy<T> {
  readonly name = 'priority-proportional';
  readonly description = 'Raw priority-proportional sampling';
  select(items: T[], budget: number, rng: RandomSource): T[] {
    return weightedSample(items, budget, (item) => item.priority, rng);
  }
}

export interface AIKRProcessorOptions<TIn extends BagItem, TOut = unknown> {
  /** The bounded, decaying accumulation bag. */
  bag: Bag<TIn>;
  /** Sampling strategy for the process stage (default softmax T=1.0). */
  samplingStrategy?: BagSamplingStrategy<TIn>;
  /**
   * Pressure threshold below which `processIfPressured` is inert
   * (default {@link DEFAULT_PRESSURE_THRESHOLD}).
   */
  pressureThreshold?: number;
  rng?: RandomSource;
  /** The actual work over sampled items; may be async and abortable. */
  process: (items: TIn[], signal?: AbortSignal) => Promise<TOut[]> | TOut[];
}

export interface ProcessOptions {
  budget?: number;
  signal?: AbortSignal;
}

export class AIKRProcessor<TIn extends BagItem, TOut> {
  readonly #bag: Bag<TIn>;
  readonly #strategy: BagSamplingStrategy<TIn>;
  readonly #threshold: number;
  readonly #rng: RandomSource;
  readonly #process: (items: TIn[], signal?: AbortSignal) => Promise<TOut[]> | TOut[];

  constructor(options: AIKRProcessorOptions<TIn, TOut>) {
    this.#bag = options.bag;
    this.#strategy = options.samplingStrategy ?? new BagPrioritySampling();
    this.#threshold = options.pressureThreshold ?? DEFAULT_PRESSURE_THRESHOLD;
    this.#rng = options.rng ?? ambientRng;
    this.#process = options.process;
  }

  /** Stage 1 — admit (bag enforces capacity + priority eviction). */
  admit(item: TIn): boolean {
    return this.#bag.add(item);
  }

  /** Stage 2 — accumulate (bag pressure). */
  pressure(): number {
    const level = this.#bag.pressure();
    return level === 'critical' ? 1 : level === 'elevated' ? 0.5 : 0;
  }

  /** Stages 3–5 — trigger, sample, process, emit. */
  async process(options: ProcessOptions = {}): Promise<TOut[]> {
    const budget = options.budget ?? DEFAULT_AIKR_BUDGET;
    const items: TIn[] = [];
    for (const item of this.#bag.all()) items.push(item);
    const sampled = this.#strategy.select(items, budget, this.#rng);
    if (sampled.length === 0) return [];
    const results = await this.#process(sampled, options.signal);
    // An aborted batch is not consumed — items stay for a later pass.
    if (!options.signal?.aborted) {
      const ids = new Set(sampled.map((item) => item.id));
      this.#bag.removeAll((item) => ids.has(item.id));
    }
    return results;
  }

  /** Inert below the pressure threshold (AIKR budget conservation). */
  async processIfPressured(options: ProcessOptions = {}): Promise<TOut[]> {
    if (this.pressure() < this.#threshold) return [];
    return this.process(options);
  }

  /** Stage 6 — decay (forget stale items). */
  decay(_rate?: number): void {
    this.#bag.decay();
  }

  get samplingStrategyName(): string {
    return this.#strategy.name;
  }

  get size(): number {
    return this.#bag.size;
  }
}

/** Everything a self-maintaining cognitive process contributes to its AIKR shell. */
export interface AikrShellOptions<TIn extends BagItem, TOut, TView, TAdmit = TIn>
  extends AikrBagOptions,
    Pick<BagOptions, 'clock' | 'id'> {
  /** Bag capacity (AIKR bound) — the one bound a process must choose for itself. */
  capacity: number;
  /** Project a bagged candidate onto the domain value `peek` reports. */
  view: (item: TIn) => TView;
  /** Public admit input → bagged candidate; defaults to the identity. */
  admit?: (value: TAdmit) => TIn;
  /** Name the sampling strategy reports under. */
  samplingStrategy: string;
  /** Select up to `budget` accumulated candidates; never mutates the source array. */
  select: (items: TIn[], budget: number, rng: RandomSource) => TIn[];
  /** The actual work over sampled items; may be async and abortable. */
  process: (items: TIn[], signal?: AbortSignal) => Promise<TOut[]> | TOut[];
}

/**
 * The six delegating stages every self-maintaining cognitive process exposes
 * over an {@link AIKRProcessor} — admit, drain, drain-if-pressured, decay,
 * pressure, size, peek. Each process owns different *names* for these
 * (`drain`/`consolidate`/`induceNow`), so the shared body lives here and the
 * process keeps only its public spelling.
 *
 * The constructor is the one construction path for a bounded cognitive process:
 * bag, processor and shell are wired from a single spec, so no site re-derives
 * the wiring or restates the AIKR defaults.
 *
 * `TAdmit` is the type callers hand to {@link AikrShell.admit}, which is
 * usually a domain value (`Episode`, `MinedNegative`) the process wraps into a
 * scored candidate, and the bag item only when it does not.
 */
export class AikrShell<TIn extends BagItem, TOut, TView = TOut, TAdmit = TIn> {
  readonly bag: Bag<TIn>;
  readonly processor: AIKRProcessor<TIn, TOut>;
  readonly #budget: number;
  readonly #view: (item: TIn) => TView;
  readonly #admit: (value: TAdmit) => TIn;

  constructor(options: AikrShellOptions<TIn, TOut, TView, TAdmit>) {
    const bag = createAikrBag<TIn>(options);
    this.bag = bag;
    this.#budget = options.budget ?? DEFAULT_AIKR_BUDGET;
    this.#view = options.view;
    this.#admit = options.admit ?? ((value) => value as unknown as TIn);
    this.processor = new AIKRProcessor<TIn, TOut>({
      bag,
      pressureThreshold: options.pressureThreshold,
      rng: options.rng,
      samplingStrategy: {
        name: options.samplingStrategy,
        description: options.samplingStrategy,
        select: options.select,
      },
      process: options.process,
    });
  }

  /** Stage 1 — admit (bag enforces capacity + priority eviction). */
  admit(value: TAdmit): boolean {
    return this.bag.add(this.#admit(value));
  }

  /** Stages 3–5 — explicit drain, ignoring the pressure gate. */
  drain(options: ProcessOptions = {}): Promise<TOut[]> {
    return this.processor.process({ ...options, budget: options.budget ?? this.#budget });
  }

  /** Inert below the pressure threshold (AIKR budget conservation). */
  drainIfPressured(options: ProcessOptions = {}): Promise<TOut[]> {
    return this.processor.processIfPressured({
      ...options,
      budget: options.budget ?? this.#budget,
    });
  }

  /** Stage 6 — decay (forget stale accumulation). */
  decay(_rate?: number): void {
    this.processor.decay();
  }

  get pressure(): number {
    return this.processor.pressure();
  }

  get size(): number {
    return this.bag.size;
  }

  /** Bounded introspection: the bagged candidates, projected. */
  peek(): TView[] {
    return [...this.bag.all()].map(this.#view);
  }
}
