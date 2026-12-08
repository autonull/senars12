/**
 * The strategy registry — the one place a strategy is named, configured,
 * validated, built, memoized and observed.
 *
 * Three resolution tiers (§2.2 of TODO27):
 *  - **0** a bare name ⇒ the registered default instance, reference-identical
 *  - **1** a bare name plus config ⇒ schema-validated, built once per digest
 *  - **2** a list or expression ⇒ composed, registered under a stable label
 *
 * Nothing else in the system constructs or selects a strategy.
 */

import { getOrInsert, keyedBy } from '@senars/util/collections';
import { KeyedRegistry } from '@senars/util/keyed-collection';
import { LruCache } from '@senars/util/lru-cache';
import { ambientRng } from '@senars/util/random';
import { emitDomainEvent } from '@senars/util/event-sink';
import type { CognitiveParameters, StrategySlotParams } from '@senars/config/cognitive-parameters';
import { STRATEGY_SLOTS } from '@senars/config/cognitive-parameters';
import { DOMAIN_EVENTS } from '@senars/events';
import { recordStrategyMemoSize } from '@senars/metrics/prometheus';
import type { StrategyRegistry } from '@senars/strategies/registration';
import {
  type CompositeSpec,
  configDigest,
  type RegistrationHandler,
  type ResolutionTier,
  type StrategyConfig,
  type StrategyFactoryDeps,
  type StrategyRegistration,
  type StrategySpec,
  strategySpecErrors,
} from '@senars/strategies/registration';
import type { StrategyImpl, StrategyType } from '@senars/strategies/types';
import { ConfigurationError } from '@senars/types';
import type { RandomSource } from '@senars/util/primitives';
import { composedName, composeSpec } from './composition';
import { DEFAULT_REGISTRATIONS } from './registrations';

/** The registration catalogue for one slot: keyed by name, duplicate refused. */
type Slot = KeyedRegistry<StrategyRegistration>;

const slot = (type: StrategyType): Slot =>
  new KeyedRegistry({
    keyOf: (registration) => registration.name,
    onDuplicate: (name) => {
      throw new ConfigurationError(`'${name}' already registered for ${type}`, { type, name });
    },
  });

/** A resolved default instance per name — the tier-0 memo, keyed by the name. */
type DefaultMemo = Map<string, StrategyImpl>;

const defaultMemo = (): DefaultMemo => new Map();

/**
 * Every slot the registry resolves, read from the one slot table. The list used
 * to be spelled out here as well as in that table, so a slot added to one was
 * invisible to the other.
 */
const SLOT_TYPES = Object.keys(STRATEGY_SLOTS) as StrategyType[];

/**
 * Resolve one slot of a parameter graph to its instance. The single read path
 * for a slot outside the controller — a replaying or headless caller that holds
 * a registry and a graph but no `CognitiveController` must not open a second
 * spelling of what the controller already does.
 */
export const resolveSlot = <T>(
  registry: CognitiveRegistry,
  params: CognitiveParameters,
  type: StrategyType
): T => {
  const slot = params.strategies[STRATEGY_SLOTS[type].key] as StrategySlotParams;
  return registry.resolve<T>(type, slot.type, slot.config);
};

/**
 * Tier 1 and tier 2 keys come from user configuration, so their caches are
 * bounded: a caller that mints a fresh config per cycle evicts rather than
 * growing without limit. Tier 0 is keyed by registration name and is already
 * bounded by the catalogue.
 */
const MAX_MEMOIZED_INSTANCES = 64;

const memoStores = <V>(): Record<StrategyType, LruCache<string, V>> =>
  keyedBy(
    SLOT_TYPES,
    (type) => type,
    () => new LruCache<string, V>(MAX_MEMOIZED_INSTANCES)
  );

/**
 * A registry with every built-in registration loaded.
 *
 * The registry has no external dependencies, so a NAR always has one — there is
 * no "bare NAR" whose strategy slots are quietly hardcoded. Callers that want a
 * custom catalogue still pass their own; this is the default, not a global.
 */
export const createDefaultRegistry = ({ rng }: { rng?: RandomSource } = {}): CognitiveRegistry => {
  const registry = new CognitiveRegistry({ rng });
  registry.initializeDefaults();
  return registry;
};

const emptyStores = (): Record<StrategyType, Slot> => keyedBy(SLOT_TYPES, (type) => type, slot);

const emptyDefaults = (): Record<StrategyType, DefaultMemo> =>
  keyedBy(SLOT_TYPES, (type) => type, defaultMemo);

export class CognitiveRegistry implements StrategyRegistry {
  private readonly stores: Record<StrategyType, Slot> = emptyStores();
  /** Tier 0: the registered default instance per name. */
  private readonly defaults: Record<StrategyType, DefaultMemo> = emptyDefaults();
  /** Tier 1: configured instances keyed by config digest. */
  private readonly configured: Record<StrategyType, LruCache<string, StrategyImpl>> = memoStores();
  /** Tier 2: composed instances keyed by their deterministic label. */
  private readonly composed: Record<StrategyType, LruCache<string, StrategyImpl>> = memoStores();
  /** Registrations mid-build, so a self-referential composite is an error, not a stack overflow. */
  private readonly building = new Set<string>();
  /** Ambient randomness handed to every factory (TODO27 §16). */
  private readonly rng: RandomSource;
  /** Event handlers for registration changes. */
  private readonly registerHandlers: Record<
    StrategyType,
    Set<RegistrationHandler<StrategyRegistration>>
  > = keyedBy(
    SLOT_TYPES,
    (type) => type,
    () => new Set()
  );
  private readonly unregisterHandlers: Record<StrategyType, Set<(name: string) => void>> = keyedBy(
    SLOT_TYPES,
    (type) => type,
    () => new Set()
  );

  constructor({ rng }: { rng?: RandomSource } = {}) {
    this.rng = rng ?? ambientRng;
  }

  register(type: StrategyType, registration: StrategyRegistration): void;
  /** @deprecated pass a `StrategyRegistration` — a bare instance cannot carry its config contract. */
  register(type: StrategyType, name: string, impl: StrategyImpl): void;
  register(
    type: StrategyType,
    nameOrRegistration: string | StrategyRegistration,
    impl?: StrategyImpl
  ): void {
    const registration =
      typeof nameOrRegistration === 'string'
        ? ({
            name: nameOrRegistration,
            description: impl?.metadata?.description ?? nameOrRegistration,
            stateful: true,
            defaultConfig: {},
            factory: () => impl!,
          } satisfies StrategyRegistration)
        : nameOrRegistration;

    this.stores[type].register(registration);
    // Emit registration event
    for (const handler of this.registerHandlers[type]) {
      try {
        handler(registration);
      } catch {
        /* ignore handler errors */
      }
    }
  }

  /** Subscribe to registration events for a strategy type. */
  onRegister(type: StrategyType, handler: RegistrationHandler<StrategyRegistration>): () => void {
    this.registerHandlers[type].add(handler);
    return () => this.registerHandlers[type].delete(handler);
  }

  /** Subscribe to unregistration events for a strategy type. */
  onUnregister(type: StrategyType, handler: (name: string) => void): () => void {
    this.unregisterHandlers[type].add(handler);
    return () => this.unregisterHandlers[type].delete(handler);
  }

  /** What a factory gets: tier-0 resolution by name, and the ambient stream. */
  get #deps(): StrategyFactoryDeps {
    return {
      resolve: <T>(type: StrategyType, name: string) => this.get<T>(type, name),
      rng: this.rng,
    };
  }

  /** Tier 0: the registered default instance for `name`. */
  get<T>(type: StrategyType, name: string): T {
    const impl = this.defaults[type].get(name) ?? this.#buildDefault(type, name);
    this.#emit(type, name, 0);
    return impl as unknown as T;
  }

  /**
   * The one resolution path. `config` is required for Tier 1, and rejected on a
   * stateful strategy (Invariant S1) rather than silently ignored.
   */
  resolve<T>(type: StrategyType, spec: StrategySpec, config?: StrategyConfig): T {
    if (typeof spec === 'string') {
      return config === undefined
        ? this.get<T>(type, spec)
        : this.#configured<T>(type, spec, config);
    }
    return this.#composed<T>(type, spec, config);
  }

  list(type: StrategyType): StrategyRegistration[] {
    return this.stores[type].all();
  }

  has(type: StrategyType, name: string): boolean {
    return this.stores[type].has(name);
  }

  unregister(type: StrategyType, name: string): boolean {
    this.defaults[type].delete(name);
    // Tier 1 keys are digests that embed the name, so a re-registration must
    // drop every memoized instance of the slot, not one entry.
    this.configured[type].clear();
    const deleted = this.stores[type].delete(name);
    if (deleted) {
      // Emit unregistration event
      for (const handler of this.unregisterHandlers[type]) {
        try {
          handler(name);
        } catch {
          /* ignore handler errors */
        }
      }
    }
    return deleted;
  }

  /** Total memoized (tier 1 + tier 2) instances held for a slot — bounded, not a leak. */
  memoizedSize(type: StrategyType): number {
    return this.composed[type].size() + this.configured[type].size();
  }

  clear(type?: StrategyType): void {
    const types = type ? [type] : (Object.keys(this.stores) as StrategyType[]);
    for (const t of types) {
      this.stores[t].clear();
      this.defaults[t].clear();
      this.configured[t].clear();
      this.composed[t].clear();
    }
  }

  initializeDefaults(): void {
    for (const [type, registration] of DEFAULT_REGISTRATIONS) this.register(type, registration);
  }

  /** Validate a slot without building anything — the boundary check (§2.4). */
  validate(
    type: StrategyType,
    spec: StrategySpec,
    config?: StrategyConfig,
    slot: string = type
  ): void {
    const errors = strategySpecErrors(slot, type, spec, config, this.list(type));
    if (errors.length) throw new ConfigurationError(errors.join('; '), { type, errors });
  }

  /** Live reconfigure: update a slot's spec/config and clear relevant memo caches. */
  reconfigure(type: StrategyType, spec: StrategySpec, config?: StrategyConfig): void {
    this.validate(type, spec, config);
    // Clear memo caches for this type so new instances are built with updated config
    this.configured[type].clear();
    this.composed[type].clear();
    // Emit reconfigure event
    emitDomainEvent(DOMAIN_EVENTS.STRATEGY_RECONFIGURE, 'strategy', {
      type,
      spec: typeof spec === 'string' ? spec : JSON.stringify(spec),
      context: { hasConfig: config !== undefined },
    });
  }

  #buildDefault(type: StrategyType, name: string): StrategyImpl {
    const registration = this.stores[type].get(name);
    if (!registration) {
      const candidates = this.stores[type].keys().sort();
      throw new ConfigurationError(
        `No ${type} strategy named '${name}' (available: ${candidates.join(', ') || 'none'})`,
        { type, name }
      );
    }
    const impl = this.#build(registration, registration.defaultConfig);
    this.defaults[type].set(name, impl);
    return impl;
  }

  /**
   * Build one instance. A factory that resolves other names re-enters this
   * method, so a registration that (transitively) composes itself would recurse
   * until the stack gives out — `building` turns that into an error naming the
   * registration, at the cost of one set membership per build.
   */
  #build(registration: StrategyRegistration, config: StrategyConfig): StrategyImpl {
    const key = `${registration.name}`;
    if (this.building.has(key)) {
      throw new ConfigurationError(
        `'${key}' composes itself; a composite may not contain its own registration`,
        { name: registration.name }
      );
    }
    this.building.add(key);
    try {
      return registration.factory(config, this.#deps);
    } finally {
      this.building.delete(key);
    }
  }

  #configured<T>(type: StrategyType, name: string, config: StrategyConfig): T {
    const registration = this.stores[type].get(name);
    if (!registration) this.#buildDefault(type, name); // throws with the candidate list
    this.validate(type, name, config);
    const { schema } = registration!;
    const parsed = schema!.parse(config);
    const digest = configDigest(name, parsed);
    return getOrInsert(
      this.configured[type],
      digest,
      () => this.#build(registration!, parsed),
      () => this.#emit(type, name, 1, digest)
    ) as T;
  }

  #composed<T>(type: StrategyType, spec: CompositeSpec, config?: StrategyConfig): T {
    this.validate(type, spec, config);
    const label = composedName(spec);
    return getOrInsert(
      this.composed[type],
      label,
      () => composeSpec<StrategyImpl>(type, spec, (name) => this.get(type, name)),
      () => this.#emit(type, label, 2, undefined)
    ) as T;
  }

  /**
   * Tier 1/2 also report the slot's memo size: a configuration that churns
   * digests is bounded, but "bounded and always full" is a signal the status
   * surface should not have to infer. It rides a gauge as well as the
   * resolution event, because a span event is a sample, not a series
   * (TODO27 §18.4).
   */
  #emit(type: StrategyType, name: string, tier: ResolutionTier, digest?: string): void {
    const memoSize = this.memoizedSize(type);
    recordStrategyMemoSize(type, memoSize);
    emitDomainEvent(DOMAIN_EVENTS.STRATEGY_SELECTION, 'strategy', {
      type,
      name,
      config_digest: digest,
      context: { tier, memoSize },
    });
  }
}
