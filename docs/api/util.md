# @senars/util — public API

## `.`

- `NARSESE_ATOM_CHARS`

- `CircuitBreaker`

- `type CircuitBreakerConfig`

- `type CircuitBreakerSettings`

- `type CircuitSnapshot`

- `type TransitionReason`

## `./alphabet`

- `NARSESE_ATOM_CHARS` — The alphabet of valid Narsese atom characters.

## `./assert`

- `invariant`

- `assertDefined`

## `./async`

- `TimeoutError` — Raised by {@link withTimeout} unless a domain error is supplied.

- `sleep`

- `TRUNCATION_MARKER` — Appended to a body {@link readBytesBounded} cut short, so a prefix reads as a cut body.

- `monotonicNow` — Monotonic millisecond clock: sub-millisecond resolution, and immune to wall-clock

- `stopwatch` — Elapsed milliseconds since the call — the one stopwatch, so every subsystem

- `Deadline` — A deadline a caller can await, hand to the callee, and dispose of.

- `boundedDeadline`

- `withDeadline` — Await `work` under a deadline: the callee receives a signal that aborts when

- `withTimeout` — Rejects with `error()` when `timeoutMs` elapses. The losing promise is not

- `periodic` — Repeat `task` every `intervalMs` until the returned disposer is called.

- `deadline` — Run `onExpire` once after `timeoutMs`, unless the returned disposer runs first

- `Deferred` — A promise a caller settles from outside its executor.

- `deferred`

- `drain` — Run an async generator to completion and return its `return` value, discarding

- `raceDeadline` — Cooperative deadline: resolves `{ timedOut: true }` when `timeoutMs` elapses,

- `Debounced` — A coalescing wrapper: rapid calls collapse into one invocation with the *last*

- `debounce`

- `boundedFetch` — An outbound HTTP request bounded in both time and bytes.

- `readBytesBounded` — A byte stream read as text, truncated at `maxBytes` and marked when cut.

- `readBodyBounded` — A response body read as text, truncated at `maxBytes`. Read it with this

- `SerialLanes` — Serial execution, one lane per key.

- `SerialQueue` — One serial chain — {@link SerialLanes} narrowed to the single lane a caller wants.

## `./bag-types`

- `BagItem` — Base item every bag holds.

- `BagOptions` — Bag configuration options.

- `EvictStrategy` — How the bag reacts when it is over capacity.

- `InternalEntry` — Internal entry with bag-managed fields.

- `PressureLevel` — The pressure level the bag reports.

- `PressureTransition` — A pressure transition event.

- `PressureListener` — Listener for pressure transitions.

- `CyclesBudget` — A bag with cycle-oriented budget (focus, drives).

- `Bag` — The bag interface — what a bag is, not how it works.

- `BagSlotParams` — Bag slot configuration for strategies registry.

- `ResolvedBagSlot` — Resolved bag slot with validated knobs plus injected services.

- `AikrBagOptions` — Shared options for AIKR-bounded bags (capacity, pressure, decay, budget).

- `BagSamplingStrategy` — Sampling strategy for bag items.

- `AIKRProcessorOptions` — Options for AIKR processor.

- `ProcessOptions` — Process options for AIKR processor.

- `AikrShellOptions` — Options for AIKR shell (six delegating stages).

- `StoredEntry` — Minimal entry shape for storage backends (Fenwick tree, etc.).

- `Histogram` — Histogram for tracking distributions.

## `./bag`

- `PriorityBag` — Bounded priority bag — the one implementation.

## `./bandit`

- `QEntry` — The running estimate for one `(state, action)` pair.

- `UNVISITED` — A never-updated arm. The zero value is deliberate: the mean of nothing is nothing.

- `QUpdate` — How one new target folds into a running estimate.

- `meanUpdate` — The exact running mean: every sample counts equally, so `count` is the weight.

- `lerpUpdate` — A Q-learning step: move `alpha` of the way toward a bootstrapped target.

- `ConfidenceCurve` — Visit count → proposal confidence. Monotone, bounded by 1.

- `visitConfidence` — Confidence proportional to visits, saturating at `scale`.

- `rampConfidence` — Confidence on the saturating exponential ramp, for estimators whose early

- `Exploration` — Turns an estimate into a proposal score.

- `greedy` — No exploration at all: the proposal score is the estimate.

- `ucb` — UCB1: the estimate plus `c · sqrt(ln(total) / count)`. `untried` is what an

- `QTable` — A sparse `(state, action) -> QEntry` table with a running observation count.

- `isYoung` — True when an arm has been pulled few enough times to still be worth trying.

## `./bounded-map`

- `EvictionOrder` — Eviction order. `lru` and `fifo` differ only in whether a read refreshes

- `BoundedMapOptions`

- `BoundedMap`

## `./builder/base`

- `FluentBuilder` — Fluent builder contract — what a builder is, not how it works.

- `FluentBuilderMixin` — Mixin that adds fluent builder capabilities to a class.

- `BuilderConfig` — Type helper to extract the config type from a builder class.

- `BuilderStep` — Type helper to extract the step type from a builder class.

- `BuilderStepRecord` — Standard step record for builders.

- `BuilderFactory` — Builder factory for creating builder instances.

- `createBuilderFactory` — Create a builder factory for a builder class.

- `ValidStep` — Typed step helper for compile-time step validation.

- `StepValidationResult` — Step validation result.

- `validateSteps` — Validate that required steps are present.

## `./builder`

- `BaseBuilder`

- `type BuilderConfig`

- `type BuilderFactory`

- `type BuilderStep`

- `type BuilderStepRecord`

- `createBuilderFactory`

- `type FluentBuilder`

- `FluentBuilderMixin`

- `type StepValidationResult`

- `type ValidStep`

- `validateSteps`

## `./capability-risk`

- `CAPABILITY_RISKS` — Capability risk tiers — shared to avoid circular dependencies.

- `CapabilityRiskSchema`

- `CapabilityRisk`

## `./circuit-breaker`

- `CircuitState` — Circuit breaker state.

- `TransitionReason`

- `CircuitBreakerConfig`

- `CircuitBreakerSettings` — The tunable subset — what a settings file may carry.

- `CircuitSnapshot` — The counters a health read reports — the state machine's, plus nothing derived.

- `CircuitBreaker`

## `./cli`

- `Flags` — Typed accessor over `--flag value` style argv arrays.

- `parseFlags` — Parses `argv` once into flag lookups. `--flag value` consumes the next token

- `jsonMode` — Whether the caller wants JSON output (`--json` flag or non-TTY stdout).

## `./clock`

- `Clock` — Injectable wall-clock time in epoch milliseconds.

- `systemClock` — The production default. A zero-cost `Date.now` wrapper rather than a reference

- `fixedClock` — Frozen at `at` — the deterministic-test clock. Refusing to advance is the

## `./cognitive-schemas`

- `BANDS` — Bands, most permissive first. `abstain` is below `block` rather than beside it.

- `BandDecision`

- `BandDecisionSchema`

- `COGNITIVE_AXES` — Whether a judgment is about what is true or what is wanted.

- `CognitiveAxis`

- `CognitiveAxisSchema`

- `JUDGMENT_SHAPES` — The query shapes a judgment can take.

- `JudgmentShapeSchema`

- `bandOrdinal` — How restrictive a band is; abstaining is always the most restrictive.

- `COGNITIVE_AXES_SCHEMA` — Whether a judgment is about what is true or what is wanted.

- `EgressVerdictSchema` — The egress gate decision schema.

- `EgressVerdict`

- `egressVerdict` — Narrow a gate's answer to the one shape every consumer downstream expects.

## `./collections/grouping`

- `entryKey` — The key of a `[key, value]` pair — the derivation a Map's own entries need

- `groupBy` — Bucket `items` by a derived key, preserving encounter order within each

- `buckets` — {@link groupBy} without the keys — for the caller that buckets each group but

- `keyedBy` — Index `items` by a derived key into a plain object — the record a lookup

- `indexBy` — {@link keyedBy}'s `Map` twin — `new Map(items.map(i => [i.key, i]))`, which

- `mapToRecord` — Entry pairs as a plain object, optionally projecting each value. A map's keys

- `indexMap` — {@link mapToRecord}'s `Map` twin — the `new Map([...map].map(...))` copy that

- `mapValues` — Re-key a record's values while keeping its keys — the `Object.fromEntries(

## `./collections`

- `BoundedMap`

- `buckets`

- `entryKey`

- `groupBy`

- `indexBy`

- `indexMap`

- `keyedBy`

- `mapToRecord`

- `mapValues`

- `edgeKey`

- `joinKey`

- `keyedRank`

- `selectByPriority`

- `selectTopN`

- `splitKey`

- `BoundedRing`

- `chunk`

- `collectUpTo`

- `perPart`

- `pushCapped`

- `shareCount`

- `shareOf`

- `takeFirst`

- `takeLast`

- `trimCapped`

- `accumulate`

- `addToSet`

- `flatUnique`

- `getOrInsert`

- `incrementCount`

- `lastByKey`

- `removeBy`

- `removeFromSet`

- `removeLastBy`

- `unique`

- `uniqueBy`

- `insertByScoreDesc`

- `maxBy`

- `maxScore`

- `minBy`

- `minScore`

- `rankBy`

- `sortBy`

- `victimBy`

- `containerStats`

## `./collections/iteration`

- `edgeKey` — The one edge identity between two term keys.

- `joinKey`

- `splitKey` — The `parts` of a key {@link joinKey} wrote. Throws rather than returning

- `RankOptions` — The narrowing a ranker may do around its sort.

- `keyedRank` — Decorate-sort-undecorate on a derived key — the shape both rankers share.

- `selectTopN` — Top `n` items from an iterable ranked by `score`, descending. Single-pass with

- `selectByPriority` — Greedy budget selection over `{ priority, id }` items: highest priority

## `./collections/ring-buffer`

- `ReadOnlyLookup` — The read surface every consumer of a keyed container needs and no more —

- `BoundedContainer` — Common interface for all bounded containers — captures the shared operations

- `KeyedStore` — The get/set surface a keyed store must expose to be lazily populated.

- `KeyedSetStore` — A keyed store that can also drop a key — what {@link removeFromSet} needs and

- `OverflowPolicy` — What a bounded ring does when it is full: evict the oldest entry, or refuse the

- `BoundedRing` — Bounded FIFO — the single AIKR ring behind every bounded log (revision history,

- `pushCapped` — Drop-oldest push for plain arrays. One `shift()` per overflow — no `splice`

- `trimCapped` — Keep the newest `capacity` entries of a plain array, dropping from the front.

- `takeLast` — The newest `count` items, reading from the end.

- `takeFirst` — The oldest `count` items — {@link takeLast} read from the other end.

- `collectUpTo` — The first `limit` items `accept` admits, and nothing past them.

- `shareCount` — How many items a share of a pool comes to — the arithmetic behind every

- `perPart` — {@link shareCount} read backwards — how many items one of `parts` equal shares

- `shareOf` — The first `fraction` of `items`, at least `count` and never all of them.

- `chunk` — Fixed-size slices for batched work — the one chunking primitive.

## `./collections/set-map`

- `KeyedSetStore` — A keyed store that can also drop a key — what {@link removeFromSet} needs and

- `getOrInsert` — Lazily-created map entry — the single get-or-create primitive for nested maps.

- `accumulate` — {@link getOrInsert} plus the write-back: read the record under `key`, mint it

- `incrementCount` — Accumulate a per-key count; returns the new total. Takes a {@link KeyedStore}

- `addToSet` — Add to a per-key set, creating the set on first use.

- `removeFromSet` — Remove from a per-key set, dropping the key once its set empties — otherwise an

- `unique` — Value-level dedup, first occurrence wins. For "the set of concepts this event

- `uniqueBy` — First item per derived key — {@link unique} for a collection whose duplicates

- `flatUnique` — {@link unique} across several collections — the union an index query needs.

- `removeBy` — Remove and return the first match, or `undefined` when nothing matched — and

- `removeLastBy` — {@link removeBy} scanning backwards, for a stack discipline: the most recent

- `lastByKey` — The last row per key, in first-appearance order. The dedupe half of every

## `./collections/sorting`

- `sortBy` — Ascending copy sorted by a derived numeric key — never mutates the input.

- `rankBy` — Descending copy ranked by a derived numeric key — never mutates the input.

- `insertByScoreDesc` — Insert into a descending-sorted list in O(n) — no full re-sort, unlike

- `minBy` — Extremum pick over an iterable. `initial`/`initialScore` seed the running

- `maxBy`

- `maxScore` — Highest `score` over `items`, floored at 0. Single pass over the iterable

- `minScore` — Lowest `score` over `items`, {@link maxScore} read the other way — and unlike

- `EvictByScore` — The scoring half of an eviction order: *the live entry with the lowest score loses*.

- `victimBy` — The entry `order` drops out of `live`, or `undefined` when there is nothing to

## `./collections/stats`

- `ContainerStats` — What a bounded store reports about itself. The archive, the link layers, and the

- `containerStats` — {@link ContainerStats} from one size reading and one capacity.

## `./config-migrate`

- `CURRENT_CONFIG_VERSION`

- `MIGRATIONS` — Ordered migration chain: source major version → transform producing the next.

- `MigrationOutcome`

- `migrateConfig` — Apply the migration chain until the config reaches the current major version.

- `migrateConfigFile` — Read + migrate a config file in place (best-effort write-back).

## `./constants`

- `SATURATION_COUNT` — The count at which an "accumulated n times" signal is trusted as fully

- `FOCUS_DEFAULTS` — The bag capacities a focus is built with when its options are silent. `Focus`

- `META_FOCUS_DEFAULTS` — The smaller pair a meta focus runs on — self-reporting is not the main work.

- `LINK`

- `PRESSURE`

## `./di/container`

- `Provider`

- `Registration`

- `ResolvedRegistration`

- `Container`

- `createContainer`

## `./di/decorators`

- `ModuleRegistration` — Module registration function type

- `createModule` — Creates a module registration function from a setup function.

- `composeModules` — Composes multiple modules into one.

- `autoRegisterModule` — Auto-registers all classes from a module exports object.

## `./di`

_Re-export barrel._

## `./di/tokens`

- `InjectionToken` — Type-safe injection token.

- `createToken` — Creates a type-safe injection token.

- `Tokens` — Well-known tokens for core services

## `./diagnostics`

- `SchemaIssue` — One issue's worth of what a diagnostic can say; the shape every schema issue already has.

- `formatIssues` — The monorepo's one rendering of a schema failure. Four validators used to

## `./disposal`

- `Teardown`

- `DisposalRegistry` — Every undo a component owes, in one list — teardown is a single `disposeAll()`.

## `./divergence`

- `DEFAULT_DIVERGENCE_GAP` — How far apart two frequencies about one subject must be to be contradictory.

- `hasDivergence` — The comparison is pairwise and stops at the first divergent pair, because the

## `./env-validate`

- `ValidationResult`

- `validateEnv` — Names sorted: the iteration source is the env table, whose order is whoever

- `assertValidEnv`

## `./error`

- `degrade`

- `errMsg`

- `toError`

## `./eval`

- `ExpressionError` — The only way {@link evaluateExpression} fails: input the closed grammar cannot read.

- `evaluateExpression` — Evaluate an arithmetic expression; throws `ExpressionError` on malformed input.

## `./event-sink`

- `DomainEventPayload` — The domain-event sink: the one place a lower layer can announce something

- `DomainEventSink`

- `setDomainEventSink`

- `hasDomainEventSink`

- `emitDomainEvent`

## `./format`

- `pct` — Fraction → percentage string (`pct(0.6123)` → `'61.2%'`).

- `divider` — Horizontal rule separating report sections.

- `section` — Section banner: rule, title, rule.

- `percentile` — Percentile of an unsorted sample at index `floor(p * n)`, clamped; 0 for an empty one.

- `percentiles` — Several percentiles of one sample from a single sort. A caller reading two

- `utcDate` — UTC calendar day as `YYYY-MM-DD` — the one date key for daily ledger files.

- `bar` — Unicode progress bar for a 0–1 fraction.

- `formatDuration` — Milliseconds → the shortest honest unit. A latency table that renders every

- `formatBytes` — Bytes → `1.4MB`. The previous spelling was `existsSync(p) ? \`${statSync(p).size}B\``

## `./fs`

- `JsonlLoadResult`

- `ALL_ROWS` — Accepted rows a reader stops at. `Infinity` reads the file whole.

- `ensureDirSync` — `mkdir -p`, returning the directory.

- `ensureParentDirSync` — `mkdir -p` for a file's parent directory.

- `ensureDir`

- `ensureParentDir`

- `containsPath` — True when `candidate` is `root` itself or lies beneath it. Separators are

- `parseJsonOr` — Parse JSON text, yielding `fallback` on any syntax error.

- `jsonlPayload` — The on-disk shape of every JSONL append: one row per line, trailing newline.

- `readJsonFile` — Read and parse a JSON file. A missing or unreadable file yields `fallback`.

- `readJsonFileSync`

- `writeJsonFile` — Write a JSON file, creating parent directories.

- `writeJsonFileSync`

- `appendJsonl` — Append `rows` as one JSON object per line. Returns the number appended.

- `appendJsonlRow` — {@link appendJsonl} for the one-row append — the event log's write, the

- `appendJsonlRowAsync` — {@link appendJsonlRow}, awaited.

- `writeJsonl` — Rewrite a JSONL file from `rows` (compaction path).

- `appendJsonlAsync`

- `readJsonl` — Read a JSONL file, keeping rows that `parse` accepts and counting the rest.

- `readJsonlWith` — {@link readJsonl} for the case where every row must satisfy one schema.

- `readJsonlAsync`

## `./guards`

- `isNil` — Narrowing guards and the array normalizers built on them. Everything here

- `ensureArray`

- `compact`

- `isPlainObject` — Plain-object guard — the one object test behind config merging and tool schemas.

## `./hash`

- `mul32` — 32-bit multiply — without it the accumulator escapes 2^53 and loses precision.

- `fnv1a` — FNV-1a over a string.

- `fnv1aCombine` — FNV-1a combine step for compound terms.

- `seededStringHash` — Murmur3-finalizer fold of a string onto a caller seed — the string→u32 path

- `djb2Step` — One djb2 step — for folding non-string values (floats, salts) into a hash.

- `djb2` — djb2 over a string, with an optional per-character salt.

- `DigestInput`

- `sha256Hex` — SHA-256 hex digest — the single hashing entry point for digests and provenance keys.

- `sha256HexParts` — Streaming SHA-256 hex digest over an ordered list of parts.

- `sha256Prefixed` — Algorithm-pinned digest form (`sha256:<hex>`) used by ModelDigest, lock files, and dialogue digests.

- `SHA256_PINNED` — Canonical pinned-digest shape (`sha256:<64 lowercase hex>`) — ModelDigest, lock files.

- `shortSha256Hex` — Truncated digest for compact identity keys (sidecars, consolidation ids).

## `./health-status`

- `HEALTH_STATUSES` — Health status levels — shared to avoid circular dependencies.

- `HealthLevel`

## `./id`

- `IdSource` — Mints one fresh identifier.

- `sortableIdSource` — The event log's id source: ULID, monotonic and lexicographically sortable.

- `installIdSource` — Install `source` as the process id source and return a restore function.

- `makeId` — A fresh UUID, or the installed source's id when one is set.

- `currentIdCount` — How many ids the installed source has minted. The persistence boundary reads

- `primeIdCount` — Raise the minted ledger to `count`. Monotonic — it never lowers the watermark.

- `sequentialIdSource` — Counter-derived UUIDs, for seeded runs: `00000000-0000-4000-8000-000000000001`

- `generateId` — A prefixed, human-readable id. The default entropy is the installed id source

## `./json`

- `extractJsonObject` — The first balanced top-level JSON object in `text`, or null.

- `parseJsonObject` — Parse the first JSON object in `text`; null when absent or malformed.

- `stableStringify` — Deterministic JSON with object keys emitted in sorted order — the single

- `stableKeyOf` — A cache key for any value, including one `stableStringify` cannot digest — a

## `./keyed-collection`

- `KeyedRegistryOptions`

- `KeyedRegistry` — A named collection of registered items: {@link KeyedCollection} with the

## `./ledger`

- `BaseLedgerEntrySchema` — Ledger entry schema — all entries carry a timestamp and correlation context.

- `BaseLedgerEntry`

- `RolloverPolicy` — Rotation/rollover policy — parameterized from EpisodicMemory's load-bearing behavior.

- `DEFAULT_ROLLOVER` — The ledger's default rollover: one file per day, ten thousand entries in it,

- `LedgerQuery` — Query filter for ledger entries.

- `LedgerConfig` — Ledger configuration.

- `CreateLedgerOptions` — Factory options for `createLedger`: {@link LedgerConfig} without the two fields

- `LedgerInput` — A ledger entry as a producer supplies it, typed by the schema's *input* side.

- `DEFAULT_MIRROR_SIZE` — The mirror's default ceiling — a window of history, not a second source of truth.

- `Ledger` — Generic append-only ledger with JSONL backing, rotation, retention, and in-memory hot cache.

- `createLedger` — Convenience factory for common ledger shapes.

## `./logger`

- `registerLogEnricher`

- `Logger`

- `createLogger`

- `defaultLogger`

- `silentLogger` — A logger that discards everything. For the composition sites that must hand a

## `./lru-cache`

- `LruCacheOptions`

- `LruCache`

## `./middleware`

- `Middleware`

- `dispatch` — Onion-style dispatch for a middleware chain.

## `./numeric`

- `CHARS_PER_TOKEN` — Characters per token in {@link estimateTokens} — its inverse, for budgeting characters from a token allowance.

- `estimateTokens` — Rough token count: ~4 characters per token. Single source for every budget.

- `clamp`

- `clamp01`

- `clampSigned` — Clamp to `[-bound, bound]` — the bound a reward, a score or a policy signal

- `toFiniteNumber` — Finite number from a value of unknown provenance, or `undefined` when it is not

- `finiteOr` — {@link toFiniteNumber} with the fallback applied, for call sites that must yield a number.

- `occupancy` — Occupancy of a bounded resource in `0..1` — the AIKR pressure signal every

- `roundTo` — Round to `digits` decimal places — the one float-noise guard for reported values.

- `sigmoid` — Logistic function; the single sigmoid used by scoring and gradient descent.

- `lerp` — Move `fraction` of the way from `from` toward `to`.

- `saturationRamp` — `1 - exp(-x / scale)` — how much of a thing `x` has been seen, saturating at 1.

- `decayCurve` — `initial · exp(-rate · elapsed)` — how much of a confidence survives `elapsed`

- `retain` — `value · (1 − rate)` — what survives one forgetting step. The retention

- `anneal` — A rate annealing toward a floor: `clamp(value · survival, floor, ceiling)` —

- `forget` — `value · rate` — the amount one forgetting step removes. The deduction

- `safeRatio` — `num / den`, with the empty-denominator answer supplied rather than implied.

- `flooredRatio` — `num / max(floor, den)` — the ratio whose denominator is a *population*, not a

- `perSecond` — `count` per second over `elapsedMs` — the one rate a benchmark reports.

- `sumBy` — Sum of a projection — the numerator half of every {@link safeRatio}.

- `meanOf` — Arithmetic mean over a projection — {@link safeRatio} with the count as

- `safeDiv`

- `normalizeToSum` — Rescale values so they sum to 1. `empty` is returned when they cannot — the

- `renormalize` — Rescale each item *in place of its mass* so the masses sum to 1, keeping the

- `softSquash` — `x / (x + k)` — the reciprocal saturation curve, for a quantity with a natural

- `softFalloff` — `1 / (1 + x)` — the decay-from-one curve, for a quantity that is strongest at

- `nearlyEqual` — Float equality within `eps`. The one guard for "these two accumulated truth

- `softmax` — The max is a loop, not `Math.max(...values)`: the spread is a call-arity limit.

- `softmaxWeights` — Convert items with scores to weighted items using softmax.

- `invTemperature` — Inverse temperature: `1 / T`, floored so a zero temperature degrades to greedy

- `mean` — Arithmetic mean of a projection; 0 for an empty collection (rates, scores, sums).

- `variance` — Population variance of a projection; 0 for fewer than two samples.

- `stdDev` — Population standard deviation — `sqrt(variance)`.

- `pearson` — Pearson correlation over the leading `min(xs, ys)` samples. The single

- `ucb1` — UCB1 exploration term: `c · sqrt(ln(total) / visits)`, with untried arms

## `./object`

- `deepMerge` — Recursively merge `override` onto `base`. Plain objects merge key-by-key;

- `getNested` — Dotted-path read; missing or non-object segments yield `undefined`.

- `setNested` — Dotted-path write, creating missing intermediate objects.

- `deepFreeze` — Recursively freeze an object graph. Arrays and nested objects included.

- `thaw` — A mutable copy of a frozen object graph — the inverse of `deepFreeze`, and what

- `deepEqual` — Structural equality, order-insensitive for object keys and order-sensitive for

## `./origins`

- `ENGINE_ORIGINS` — Engine origin discriminants — shared to avoid circular dependencies.

- `EngineOrigin`

- `PROPOSER_ORIGIN` — The one origin permitted to append proposal events.

- `NAR_ORIGIN` — The origin the reasoning engine appends under.

## `./primitives`

- `Timestamp`

- `Duration`

- `createTimestamp`

- `createDuration`

- `DEPTH_MAX`

## `./prompt`

- `extractLastUserMessage` — Extract the concatenated text of the last user message in an AI-SDK prompt.

## `./random`

- `RandomSource` — Injectable randomness — a seeded stream, an LCG, or `Math.random`.

- `ambientRng` — The source a component falls back to when its caller names none.

- `StatefulRandomSource` — A `RandomSource` whose position is a value — the shape a checkpoint round-trips.

- `isStatefulRandomSource` — Whether `value` is a stateful source whose draw position can be checkpointed.

- `randomSourceOf` — A stateful source reduced to its bare draw function; a plain source passes through.

- `SeededStream` — A resumable mulberry32 stream: the draw function plus its live 32-bit state word.

- `seededStream` — mulberry32 as a resumable stream. The state word is the only thing separating

- `mulberry32` — mulberry32: fast, well-distributed 32-bit seeded PRNG.

- `rngFrom` — A seed-or-source parameter resolved to a draw function: a bare function

- `createLCG` — Numerical-Recipes LCG — a second algorithm, not a second PRNG *policy*. It is

- `nextInt` — Random integer in [0, max).

- `choice` — Random element; throws on empty input.

- `SeededRNG` — Stateful handle over the canonical `mulberry32` stream — the same PRNG as a

- `shuffleInPlace` — In-place Fisher–Yates shuffle — the single uniform-shuffle primitive (sampling, bags, exploration).

- `partialShuffleInPlace` — Partial Fisher–Yates shuffle — only shuffle the first `count` elements.

- `fillSeededUnitRange` — Fill `out` with `[-1, 1)` draws from `seededStream` — the deterministic

- `fillSeededUnitRangePooled` — Pooled version of `fillSeededUnitRange` — acquires buffer from pool.

- `releaseFeatureVector` — Release a pooled buffer back to the pool.

- `holdoutSplit` — Deterministic train/holdout partition — shuffles uniformly, then cuts a

- `Weighted` — A candidate and the weight a draw gives it — the shape every weighted selection reads.

- `weightedSample` — Weighted sampling without replacement (roulette wheel) — the single

- `weightedPick` — One weight-proportional item draw — the primitive behind every weighted

- `weightedSampleBy` — Weighted sampling over pre-computed weights — the O(n) draw behind `weightedSample`.

## `./rate-limit`

- `RateLimiterOptions`

- `SlidingWindowRateLimiter`

## `./registry`

- `RegistryOptions`

- `FunctionRegistry` — Registry with a custom key extractor function.

## `./result`

- `Ok`

- `Err`

- `Result`

- `ok`

- `err`

- `isOk`

- `isErr`

- `map`

- `mapErr`

- `flatMap`

- `getOrElse`

- `match` — Fold both arms into one value — the terminal operation, so a caller

- `unwrapOrThrow`

- `attempt` — Run a sync fallible fn, capturing thrown errors into a Result.

- `attemptAsync` — Run an async fallible fn, capturing rejections into a Result.

## `./retry`

- `RetryOptions`

- `withRetry` — Retry `fn` with exponential backoff; rethrows the last failure.

## `./shutdown`

- `SHUTDOWN_TIMEOUT_MS` — Default bound for one graceful shutdown before it is forced (incomplete).

- `setupGracefulShutdown`

## `./similarity`

- `ReadonlySetLike` — The membership-and-size surface a set-overlap score needs; `Set` and `TermSet` both satisfy it.

- `jaccard`

- `cosine` — Cosine similarity over any numeric vectors (dense embeddings, feature blocks).

- `cosineUnit` — Cosine between two vectors already reduced to unit length by

- `l2Normalize` — Unit-length copy of `v`; a zero vector passes through unchanged.

- `NormalizedVector` — A vector with its norm already known. Scoring one query against a bag of

- `normalize`

- `cosineNormalized` — Cosine against a pre-measured query — identical to {@link cosine}, minus the

## `./stats`

- `weightedMean` — The weighted running mean, in one place.

## `./tally`

- `CallTally` — The counters one attempt changes. Every field is derived on record.

- `createCallTally` — The zeroed counters — the state before the first recorded attempt.

- `recordCall` — Fold one attempt into `tally`, in place, and hand it back for chaining.

- `CallTallySeriesOptions` — A {@link CallTally} plus whatever the caller keeps beside it — the last result

- `CallTallySeries` — A capacity-bounded map of per-key tallies.

## `./text`

- `TextDeltaCarrier` — The one event shape that carries chat text; a stream is otherwise passed through.

- `appendTextDelta` — One event's contribution to a chat answer. Five sites summed `text-delta` events

- `collectText` — Drain a stream into its text, forwarding every event to {@link onEvent} — a

- `truncate` — Cut to `maxLength`, marking what the cut hid — the shortest of the three.

- `truncateBytes` — Byte-safe truncation for tool output — never splits a multi-byte character.

- `limitList` — `items` through `format`, with a trailing count of what the limit hid.

- `splitWords` — Case-preserving word tokens. The one split: an empty or whitespace-only string

- `splitLines` — Trimmed, non-empty lines. The one line split: `String.split('\n')` yields a

- `escapeRegExp` — Escape every regexp metacharacter in `text`, so untrusted text becomes a

- `tokenizeWords` — Lowercased word-token set — the tokenizer behind every text-similarity path.

- `TERM_SEPARATORS` — The separators between the words of a *term* rather than of prose. Three

- `overlapCount` — How many of `needle`'s words appear in `haystack` — the numerator every

- `wordOverlap`

- `extractTerm` — The leading run of atom characters in `content`, or nothing if it starts with none.

- `isNarsese` — Whether `text` is Narsese rather than prose — the router between the two parsers.

- `ArithmeticOperator` — Binary operator of a bounded arithmetic expression.

- `ArithmeticNode` — Node of a bounded arithmetic expression: a numeric leaf, or one binary

- `extractExpression` — Extract the first bounded arithmetic expression from prose: up to 4 operands

- `containsFolded` — Case-insensitive substring test. Term matching, episodic recall and the MCP

- `foldNeedle` — The case-folded needle {@link containsFolded} expects.

- `filterFolded` — Elements of `items` whose text contains `needle`, folded once.

## `./truth-algebra`

- `WEIGHT_AT_CERTAINTY` — Weight a confidence of exactly 1 would carry, which is unbounded. Revision

- `confidenceToWeight` — The weight a confidence `c` carries — the odds ratio, saturated at {@link WEIGHT_AT_CERTAINTY}.

- `weightToConfidence` — The confidence a weight `w` carries — the exact inverse of {@link confidenceToWeight}.

- `weakenConfidence` — A confidence reduced toward zero by `factor` and re-clamped — the NAL

## `./truth-schema`

- `unitInterval` — The `0..1` fragment every truth pair admits (cf. the boundary vocabulary in `src/config/boundary`).

- `BeliefTruthSchema` — The `0..1` truth pair every event payload, derivation record, and formalization candidate carries.

- `TermTruthSchema` — The `{ f, c }` truth shape the engine speaks internally.

## `./unify`

- `UnifierDialect` — How to read one term dialect. Implementations are pure and must be cheap —

- `EqualityDialect` — The subset of a dialect a structural comparison needs: how to read a node, and

- `VariablePolicy` — How {@link structuralEqual} treats a variable.

- `UnifyOptions`

- `Substitution`

- `UnifierSubstitution`

- `structuralEqual` — Structural equality over a term AST — the same walk {@link Unifier} descends,

- `Unifier`

## `./witness`

- `Witness` — A source-anchored declaration that a call still lives where a ledger says it does.

- `WitnessList` — `file → contains`, the shape a ledger list reads as.

- `witnessHolds` — Whether `source` still holds the witness text. A missing file never holds.

- `witnessFiles` — Every file a witness list names, deduplicated. Reading the ledger needs the

- `formatWitness` — `file:contains` — one line per witness, for a report that reads as a ledger.
