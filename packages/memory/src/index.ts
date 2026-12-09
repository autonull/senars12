// Bag/BoundedBag removed — use PriorityBag from @senars/nar/bag instead (unified AIKR substrate).
//
// This barrel is an aggregator, not a second declaration: every sub-barrel below
// owns its own surface and this file only forwards it, so a symbol can be
// published, changed or withdrawn in one place.

export type { Codec } from '@senars/codec/Codec';
// W5: Codec exports
export {
  BeliefCodec,
  CodecRegistry,
  ConceptCodec,
  createCodecRegistry,
  EpisodeCodec,
  StampCodec,
  TaskCodec,
  TermCodec,
  TruthCodec,
} from '@senars/codec/Codec';
export { type AssociativeMemory, AssociativeRegistry, LinkLayerMemory } from './associative';
export type { CoActivationEdge, ConceptGraphOptions } from './ConceptGraph';
export { ConceptGraph } from './ConceptGraph';
export type { ConceptTaskType } from './concept';
export { Concept, taskFromBagItem } from './concept';
export type { MemoryConfig, ResolvedMemoryConfig } from './config';
export {
  createEmbeddingGenerator,
  type EmbeddingGenerator,
  isMockLM,
  MockEmbeddingGenerator,
} from './embedding';
export type { ConsolidationResult, EpisodeConsolidatorOptions } from './episode-consolidator';
export {
  causalConnections,
  EpisodeConsolidator,
  episodeSalience,
  symbolicSummary,
} from './episode-consolidator';
export type { Episode, EpisodeFilter, EpisodeType, EpisodicMemoryConfig } from './episodic';
export { EPISODE_TYPES, EpisodeSchema, EpisodicMemory } from './episodic';
export { Focus } from './focus';
export { createFoldMemory, FoldMemory } from './fold';
export * from './fold-views';
export {
  abortSession,
  createSession,
  InMemorySessionManager,
  SessionStore,
  type SessionStoreOptions,
} from './in-memory-session-manager';
export type { ArchiveConfig, ForgettingPolicy } from './lifecycle/index';
export { Archive, Forgetting } from './lifecycle/index';
export { Layer } from './links/Layer';
export { LinkManager } from './links/LinkManager';
export { type KnownLinkLayer, LINK_LAYER } from './links/types';
export {
  createMemoryIndex,
  type IndexStats,
  InMemoryIndex,
  type MemoryIndex as MemoryIndexBackend,
} from './MemoryIndex';
export { MemoryService } from './MemoryService';
export { Memory } from './memory';
export { MemoryIndex } from './memory-index';
export type * from './ports/index';
export {
  conceptValue,
  type EvictionReason,
  type EvictionReport,
  evictionOrder,
  evictUnderPressure,
} from './pressure/index';
export { consolidateEpisodes } from './retrieval-verified';
export { JsonlSessionManager, type JsonlSessionManagerConfig } from './SessionManager';
export type { ConceptStats, SerializedConcept, SerializedMemory } from './state/index';
export {
  calculateConceptStats,
  decodeMemoryState,
  deserialize,
  encodeMemoryState,
  repair,
  serialize,
  validate,
} from './state/index';
export type { PersistableSessionManager } from './types';
export type { Belief, MemoryStats, MemoryView, Question, SemanticSimilarity } from './view';
