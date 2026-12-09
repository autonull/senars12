import {
  type BinAgentApi,
  type CreateAgentConfig,
  createAgent,
  type ExtendedAgent,
} from './create-agent';

export { CommandRegistry } from '@senars/commands';
export { createCortexFromLM } from '@senars/cortex';
export type { JsonlSessionManagerConfig } from '@senars/memory';
export {
  abortSession,
  createSession,
  InMemorySessionManager,
  JsonlSessionManager,
} from '@senars/memory';
export {
  dispatchToolCalls,
  registerAgentTools,
  ToolRegistry,
  type ToolRegistryDelegate,
  type ToolSpec,
} from '@senars/motor';
export { createLogger } from '@senars/util/logger';
export {
  AUTONOMY_MODES,
  AUTONOMY_POLICIES,
  type AutonomyConfigInput,
  DEFAULT_AUTONOMY_CONFIG,
  resolveAutonomyConfig,
} from '@senars/autonomy/config';
export { bagSlotErrors, PriorityBag, resolveBagSlot } from '@senars/bag/index';
export {
  assertWasmPathContained,
  containsPath,
  createNodeVMSandbox,
  SandboxTimeoutError,
  sanitizePreopens,
  withSandboxTimeout,
} from '@senars/capability/index';
export { CognitiveController, CognitiveRegistry, createDefaultRegistry } from '@senars/cognitive/index';
export {
  type CognitiveParameters,
  DEFAULT_COGNITIVE_PARAMETERS,
  validateParameters,
} from '@senars/config/cognitive-parameters';
export { OutcomeLinker, ParameterLedger } from '@senars/config/parameter-ledger';
export {
  ADMISSION_ORDER_CALL_SITE,
  DECISION_AXES,
  DECISION_CALL_SITE_IDS,
  DECISION_CALL_SITES,
  DECISION_POSITIONS,
  DECISION_QUERIES,
  type DecisionCallSite,
} from '@senars/decision/index';
export { createDriveMetaGoalPolicy, DRIVE_META_GOAL_TABLE, DriveManager } from '@senars/drives/index';
export { NAREngine } from '@senars/engine/index';
export {
  ConfigurationError,
  type ErrorCode,
  OperationError,
  SenarsError,
  ValidationError,
} from '@senars/errors/index';
export {
  BrierHarness,
  isResumable,
  loadSession,
  saveSession,
  startArcadeTickSpan,
} from '@senars/eval/index';
export { MAPPED_NAR_EVENTS, narEventToCognitive } from '@senars/events/index';
export { createSelfMetaGame, createTetrisGame, TetrisGame } from '@senars/game/index';
// Re-export shared types from main index to avoid duplication
export type {
  AtomicTerm,
  CompoundTerm,
  CoreConfig,
  Hash,
  Source,
  Stamp,
  Task,
  Term,
  TermSymbol,
  TruthType,
} from '@senars/types/core';
export type { CognitiveEvent } from '@senars/schemas/cognitive-events';
export type { Connection, ConnectionConfig } from '@senars/types/transport';
export type { NARConfig, RLFPConfig } from '@senars/nar/config';
export type { NAREventMap, NarEventBus } from '@senars/types/events';
export type {
  deserializeStamp,
  observeStampId,
  SerializedStamp,
  serializeStamp,
} from '@senars/terms/index';
export {
  createBotNAR,
  createMinimalNAR,
  createNAR,
  createTestNAR,
} from '@senars/nar/nar-presets';
export { NAR } from '@senars/nar/core';
export { isTruthEqual } from '@senars/terms/index';
export { readPersistedBoundary } from '@senars/state/persisted';
export { Truth } from '@senars/kernel/truth';
export { AIKRProcessor, SchedulerAdapter, SchemaInductor } from '@senars/learning/index';
export { createMockLMService } from '@senars/lm/lm-service';
export { createEmbeddingCache, EmbeddingCache } from '@senars/lm/system-one/index';
export { createLogStore, createLogStoreEventLog, LogStoreEventLog } from '@senars/log/index';
export { DEFAULT_MEMORY_CONFIG } from '@senars/memory/config';
export {
  type AssociativeMemory,
  AssociativeRegistry,
  causalConnections,
  EpisodeConsolidator,
  EpisodeSchema,
  EpisodicMemory,
  episodeSalience,
  type KnownLinkLayer,
  Layer,
  LINK_LAYER,
  LinkLayerMemory,
  Memory,
  symbolicSummary,
} from '@senars/memory/index';
export { ProposalBag } from '@senars/meta/index';
export { withinWorkspace } from '@senars/motor/workspace';
export { NARExecution } from '@senars/nar/nar-execution';
export { type PerceivedInterpretation, validateInterpretation } from '@senars/nl/formalizer';
export { askSafely, DECISION_ASK_TIMEOUT_MS } from '@senars/ports/decision';
export type { CycleStageEvent, ProposalQueueLimits, StageOverlap } from '@senars/proposal/index';
export {
  CYCLE_STAGES,
  CycleTrace,
  findInCycleProposals,
  findStageOverlaps,
  LMProposalProducer,
  ProposalLifecycle,
} from '@senars/proposal/index';
// Types not in main index - import from original sources
export type { Tool } from '@senars/protocol/index';
export { ChatMessage, GraphNodeDataView, NarConceptNode } from '@senars/protocol/index';
export {
  IncomingFromClient,
  type IncomingFromClient as IncomingFromClientType,
} from '@senars/protocol/unions';
export { composeStrategy, describeStrategyExpression } from '@senars/reason/strategy-algebra';
export { RESOURCE_CONTRACTS, RESOURCE_IDS } from '@senars/resources/index';
export {
  ProofStreamRing,
  RuleProcessor,
  rankDerivations,
  resolveTruthFn,
  VERIFIER_TRUTH_TABLE,
} from '@senars/rules/index';
export { isEventType, validateCognitiveEvent } from '@senars/schemas/cognitive-events';
export { validateDerivationRecord } from '@senars/schemas/derivation-records';
export type {
  TaskBagKind,
  TaskPunctuation,
  TaskType,
  TolerantPunctuation,
} from '@senars/schemas/index';
export {
  BUILTIN_RULE_ARTIFACT_VERSION,
  DETECTED_INTENTS,
  DetectedIntentSchema,
  FormalizationBatchSchema,
  FormalizationCandidateSchema,
  isDurableEvent,
  mintCognitiveEvent,
  PROPOSAL_KINDS,
  PROPOSAL_SCHEMA_VERSION,
  ProposalSchema,
  RULE_TABLE_SCHEMA_VERSION,
  recalledEventTypes,
  SOURCE_QUALITY_CONFIDENCE,
  TASK_BAG_KINDS,
  TASK_PUNCTUATION,
  TASK_PUNCTUATIONS,
  TASK_TYPES,
  TaskTypeSchema,
  TOLERANT_PUNCTUATIONS,
  taskTypeForPunctuation,
} from '@senars/schemas/index';
export {
  CompositeAttention,
  CompositeLMRuleSelector,
  CompositeStrategy,
  canonicalJson,
  configDigest,
} from '@senars/strategies/index';
export { CompositeSampling } from '@senars/strategies/sampling/CompositeSampling';
export { StreamReasoner } from '@senars/stream/index';
export { type Budget as TaskBudget, TaskManager } from '@senars/task/index';
export {
  type AtomicTerm as TermsAtomicTerm,
  atom,
  atomicSymbols,
  atomKey,
  bareInheritancePair,
  type CompoundTerm as TermsCompoundTerm,
  containsSubterm,
  foldTerm,
  getAntecedent,
  getArgs,
  getConsequent,
  getPredicate,
  getSubject,
  hasVariable,
  isAtomic,
  isCompound,
  isConjunction,
  isDisjunction,
  isEquivalence,
  isImplication,
  isInheritance,
  isNegation,
  isSimilarity,
  isVariableSymbol,
  mentionsSymbol,
  operationNameOf,
  operationTerm,
  parseTermToEdges,
  readOperationTerm,
  sameKind,
  serializeTerm,
  sharesInheritanceEnd,
  sharesSymbol,
  type Term as TermsTerm,
  TermBuilder,
  TermCollection,
  type TermEdge,
  TermMap,
  type TermMapEntry,
  TermParser,
  TermSet,
  termDepth,
  termKey,
  termParser,
  termSize,
  termsEqual,
  visitTerms,
  walkTerms,
} from '@senars/terms/index';
export { AgentOptionsSchema, ConnectionConfigSchema } from '@senars/tools/index';
export type { AgentOptions } from '@senars/types/agent';
export {
  createSecondaryTask,
  createTask,
  createTaskWeight,
  DEFAULT_CONFIG,
  NEUTRAL_BUDGET,
} from '@senars/types/core';
export { createTimestamp, type Timestamp } from '@senars/util/primitives';
export { SeededRNG } from '@senars/util/random';
export {
  attempt,
  attemptAsync,
  type Err,
  err,
  flatMap,
  isErr,
  isOk,
  map,
  mapErr,
  type Ok,
  ok,
  type Result,
  unwrapOrThrow,
} from '@senars/util/result';
export { verifyRecord } from '@senars/verification/index';
export { Agent } from './Agent';
export { type ApprovalManager, ApprovalService, InMemoryApprovalManager } from './ApprovalService';
export type { CapabilitySpec, CapabilitySurface, WiredNAR } from './builder';
export { BuilderError, NARBuilder } from './builder';
export type { ChatStreamEvent } from './chat';
export {
  type AnswerEnvelope,
  type CognitiveAgent,
  type CognitiveAgentConfig,
  type CognitiveAgentPreset,
  createCognitiveAgent,
} from './cognitive-agent';
export {
  type BackpressureReason,
  createCognitiveThread,
  type JoinResult,
  type SpawnResult,
  type ThreadMessage,
  ThreadPool,
  type ThreadStatus,
} from './cognitive-thread';
export {
  type BinAgentApi,
  type CreateAgentConfig,
  createAgent,
  type ExtendedAgent,
} from './create-agent';
export {
  type DomainEventPayload,
  emitDomainEvent,
  hasDomainEventSink,
  setDomainEventSink,
} from '@senars/util/event-sink';
export { BaseComponent } from './Lifecycle';
export { ModelRunner, type ModelRunnerDeps } from './ModelRunner';
export type { MettaPort } from './metta-port';
export { PolicyEngine } from './PolicyEngine';
export type { NARProfileName, NARProfileSpec } from './profiles';
export { NAR_PROFILES, resolveProfile } from './profiles';
