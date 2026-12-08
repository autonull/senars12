// Types
/** @public Shared cognitive event types and guards used across core, nar, io, and bins. */

// Commands
/** @public Unified command registry. */
// Commands types
/** @public Command system types. */

// Config
/** @public Shared configuration types, validation, and env mapping. */
/** @public Standardized SENARS_* env → config path mapping. */

// Errors
/** @public Unified error hierarchy for all SeNARS packages. */
// Events runtime
/** @public Generic typed event bus runtime. */
// Events
/** @public Event bus receiver/unsubscribe contracts. */
// Feedback
/** @public Tool feedback observer for unified statistics tracking. */
// Memory (session)
/** @public Bounded session store and the in-memory session manager over it. */
// Agent types
/** @public Agent-facing option and capability types. */
// Cognitive types
// Engine contracts
/** @public Engine contract and identifiers. */
// Episodic memory
/** @public Episodic memory contracts. */
// Health report types
/** @public Health-report types (O3, TODO20). */
// Lifecycle
/** @public Component lifecycle and observability contracts. */
// LM service
/** @public LM service contract. */
// Session/memory manager
/** @public Session/memory manager contracts. */
// Tool contracts
/** @public Tool contracts. */
// Transport/connection
/** @public Transport/connection contracts shared by io and core. */
// Truth branded types
/** @public Truth value branded types. */
// Alphabet
export { NARSESE_ATOM_CHARS } from './alphabet';
// Assert
/** @public Assertion helpers. */
export * from './assert';
// Async primitives
/**
 * @public The general-purpose primitives, grouped by domain: clocks and
 * deadlines, argv, bounded buffers, scalar arithmetic, object graphs, digests,
 * text measurement, schema-failure rendering, and error coercion.
 */
export * from './async';
// Bag (AIKR substrate)
/** @public AIKR bag substrate — one implementation, many consumers. */
export * from './bag';
// Bandit substrate
/** @public One `(state, action)` estimate store for every tabular policy. */
export * from './bandit';
// Bounded map
/** @public Bounded map with pluggable eviction order and optional TTL. */
export * from './bounded-map';
// Fluent Builder
/** @public Shared fluent builder pattern infrastructure. */
export * from './builder';
// Capability risk
/** @public The shared capability risk vocabulary. */
export * from './capability-risk';
// Circuit breaker
/** @public Circuit breaker state machine for provider routing health. */
export {
  CircuitBreaker,
  type CircuitBreakerConfig,
  type CircuitBreakerSettings,
  type CircuitSnapshot,
  type TransitionReason,
} from './circuit-breaker';
// CLI flags
export * from './cli';
// Clock
/** @public The one injectable time source; every bounded container and cache takes one. */
export * from './clock';
// Cognitive schemas
/** @public The vocabularies a cognitive event carries, so the zod boundary in `core`
 *  cannot admit an origin, a band, an axis or a query shape the types do not carry. */
export * from './cognitive-schemas';
// Collections
/** @public Bounded FIFO ring buffer; evicting or refusing at capacity. */
export * from './collections';
// Config migration
/** @public Config migration utilities. */
export * from './config-migrate';
// Diagnostics
export * from './diagnostics';
// Disposal
/** @public The registry every component records its teardown in. */
export * from './disposal';
// Divergence
/** @public Frequency divergence detection for contradiction mining. */
export * from './divergence';
// Env validation
/** @public Environment variable validation against declared grammar. */
export * from './env-validate';
// Event sink
/** @public Domain event sink for cross-layer emission without layering inversion. */
export * from './event-sink';
// Error utilities
export * from '@senars/errors/error';
// Format
/** @public Percent, divider, and progress-bar formatting for reports and CLI output. */
export * from './format';
// Filesystem
/** @public Filesystem utilities. */
export * from './fs';
// Guards
export * from './guards';
// Hashing
/** @public SHA-256 digests for provenance keys, digest pinning, and state hashes. */
export * from './hash';
// Health status
/** @public Health status levels. */
export * from './health-status';
// ID generation
/** @public ULID id generation. */
export * from './id';
// JSON
/** @public Deterministic JSON with sorted object keys — the one serializer behind every cache key and content digest. */
export * from './json';
// Keyed collection
/** @public Keyed storage by derived identity, and the named registry over it. */
export * from './keyed-collection';
// Ledger
/** @public Append-only ledger with content-addressable entries. */
export * from './ledger';
// Logger
/** @public The monorepo's one logger. */
export * from './logger';
// LRU cache
/** @public Bounded recency-ordered cache with optional TTL. */
export * from './lru-cache';
// Middleware
/** @public Unified middleware primitive (REFACTOR.todo4 Phase A). */
export * from './middleware';

// Numeric
export * from './numeric';

// Object
export * from './object';
// Engine origins
/** @public Engine origin discriminants. */
export * from './origins';
// Prompt
export * from './prompt';
// Random
/** @public The seeded PRNG, weighted sampling, and the deterministic split primitive. */
export * from './random';
// Rate limit
/** @public Keyed sliding-window rate limiter for transports and guards. */
export * from './rate-limit';
// Registry
/** @public Base registry classes for type-safe registries. */
export * from './registry';
// Result
/** @public The fallible-result union, and the folds over it. */
export * from './result';
// Retry
/** @public Retry utilities. */
export * from './retry';
// Shutdown
/** @public Process signal → graceful shutdown for every binary; returns its own uninstall. */
export * from './shutdown';
// Similarity
/** @public Vector and set similarity functions (cosine, Jaccard, L2 normalization). */
export * from './similarity';
// Stats
export * from './stats';
// Tally
/** @public One tally of attempts, and the bounded per-key series of them. */
export * from './tally';
// Text
export * from './text';
// Truth algebra
/** @public Truth algebra (confidence/weight conversion, weakening). */
export * from './truth-algebra';
// Truth schema
/** @public Truth schemas. */
export * from './truth-schema';
// Unify
/** @public Structural unification over an arbitrary term AST (Narsese, MeTTa). */
export * from './unify';
// Witness
/** @public Source-anchored call-site declarations for the seam ledgers. */
export * from './witness';
