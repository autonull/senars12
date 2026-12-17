// Core types - exported first
/** Core NAR term + task type definitions. @public */
export type {
  ComponentContext,
  ComponentState,
} from '@senars/types/lifecycle';
// Utility re-exports
export { isNarsese } from '@senars/util/text';
export { Agent } from '@senars/agent/index';
// Truth algebra (kernel)
export { Truth, isTruthEqual } from '@senars/kernel/truth';
/** The one component lifecycle state machine (`NAR` extends it). @public */
export { BaseComponent } from '@senars/agent/Lifecycle';
/** The kernel-owned autonomy loop (CORE.19 C5). @public */
export {
  AUTONOMY_POLICIES,
  type AutonomyConfig,
  type AutonomyConfigInput,
  AutonomyHeartbeat,
  type AutonomyPolicyId,
  AutonomyPolicyOptimizer,
  type AutonomyPolicyOptimizerOptions,
  type AutonomyPorts,
  type AutonomyProvenance,
  type AutonomyTickOutcome,
  type AutonomyTickReport,
  type ConceptObservation,
  createAutonomyHeartbeat,
  DEFAULT_AUTONOMY_CONFIG,
  resolveAutonomyConfig,
} from '@senars/autonomy/index';
// Bag (AIKR substrate)
/** Unified AIKR priority bag substrate. @public */
export * from '@senars/bag/index';
// Capability
/** WASI sandbox, path containment, and timeout utilities. @public */
export type {
  AstDiff,
  CapabilityApproval,
  CapabilityDef,
  CapabilityOntologyEntry,
  CapabilityPolicy,
  CapabilityRecord,
  CapabilityResult,
  CapabilitySchema,
  CapabilitySpaceOptions,
  CapabilityType,
  WasiSandboxOptions,
  WasmModuleOptions,
} from '@senars/capability/index';
export {
  assertWasmPathContained,
  CapabilityOntology,
  CapabilitySpace,
  containsPath,
  createCapabilityOntology,
  createNodeVMSandbox,
  createWasiSandbox,
  createWasmModuleSandbox,
  DEFAULT_SANDBOX_TIMEOUT_MS,
  SandboxTimeoutError,
  sanitizePreopens,
  withSandboxTimeout,
} from '@senars/capability/index';
// Cognitive
/** Counterfactual simulator. @public */
export { runCounterfactual } from '@senars/cognitive/index';
// Cognitive Parameters
/** Cognitive architecture parameters, validation, and defaults. @public */
export * from '@senars/config/cognitive-parameters';
/** The drive→meta-goal injection policy — extracted, pure, and off by default (CORE.19 C5.6). @public */
export * from '@senars/drives/index';
// Errors
/** E1 error taxonomy — nar/public error surface. @public */
export * from '@senars/errors/index';
// Eval
/** Arcade session state, Brier scoring, and harness utilities. @public */
export * from '@senars/eval/index';
// Game
/** Cognitive games and arcade harness. @public */
export * from '@senars/game/index';
// Imagination Engine (Cognitive Treadmill)
/** Scenario generation, hidden-model oracle, cognitive treadmill. @public */
export * from '@senars/imagination/index';
// LLM Service
/** LLM service + factory/mock. @public */
export { createLMService, createMockLMService, LMService } from '@senars/lm/lm-service';
/** Bounded hard-negative mining bag (AIKR bag pattern; consumer: NAR). @public */
export { MiningBag } from '@senars/lm/system-one/hard-negatives';
// Log
/** Event log adapter over LogStore. @public */
export * from '@senars/log/index';
// Phase B (REFACTOR.todo2): episodic memory consolidation as an AIKR process
// Memory (core)
export type {
  ConceptTaskType,
  ConsolidationResult,
  Episode,
  EpisodeConsolidatorOptions,
  EpisodeType,
  EpisodicMemoryConfig,
  MemoryConfig,
} from '@senars/memory/index';
// Episodic Memory
/** Episodic memory store. @public */
/** Episodic memory consolidation process (AIKR bag pattern; consumer: NAR + integrators). @public */
export {
  Concept,
  EpisodeConsolidator,
  EpisodicMemory,
  Memory,
  symbolicSummary,
} from '@senars/memory/index';
// Phase D (REFACTOR.todo2): bounded AIKR bags for proposals + hard-negative mining
export type { ProposalBagOptions, ProposalCandidate } from '@senars/meta/proposal-bag';
/** Bounded self-improvement proposal bag (AIKR bag pattern; consumer: SelfMetaGame). @public */
export { ProposalBag } from '@senars/meta/proposal-bag';
// Main NAR class
export type { NARConfig, RLFPConfig, SystemOneConfig } from '@senars/nar/config';
/** The NAR reasoning engine. @public */
export { NAR } from '@senars/nar/core';
// NAR-LM integration
/** NAR with LM capabilities. @public */
export { NARLM } from '@senars/nar/nar-lm';
// Factory for creating NAR instances
/** Kernel construction presets (tests/benches). @public */
export { createBotNAR, createMinimalNAR, createNAR, createTestNAR } from '@senars/nar/nar-presets';
/** The neuro-symbolic voice: one formalizer, one validation gate, one explanation (CORE.19 C6). @public */
export * from '@senars/nl/index';
// Protocol types (for UI compatibility with @senars/core)
export * from '@senars/protocol/index';
// Protocol
/** Lens schema for UI rendering. @public */
export * from '@senars/protocol/lens-schema';
// Resources
/** Resource contracts for bounded containers. @public */
export * from '@senars/resources/index';

// Metrics
/** Prometheus metrics, HTTP server, and reasoning HTTP routes. @public */
export type {
  SystemStats,
  MetricsServerOptions,
  ReasoningAnswer,
  ReasoningHttpEngine,
} from '@senars/metrics/index';
export {
  MetricsCollector,
  handleMetricsRequest,
  getMetricsAsJson,
  getMetricsAsText,
  prometheusRegistry,
  recordCircuitBreakerState,
  recordDerivation,
  recordLmProbe,
  recordLmSpend,
  updateCognitiveStateMetrics,
  createReasoningRoute,
  DEFAULT_ASK_RUNS,
  MAX_ASK_RUNS,
  REASONING_HTTP_ENV,
  getMetricsServer,
  startMetricsServer,
  stopMetricsServer,
} from '@senars/metrics/index';

// Governance
/** Governance artifacts, risk-verdict gates, and policy engine. @public */
export * from '@senars/governance/index';

// Decision
/** Decision layer vocabulary and call sites. @public */
export * from '@senars/decision/index';

// Events
/** Unified event taxonomy, emission, and legacy EventBus. @public */
export * from '@senars/events/index';

// Kernel Terms Codec
/** Narsese parsing and formatting. @public */
export * from '@senars/terms/kernel-terms/codec/narsese';

// LM System One
/** System One manifold and heads. @public */
export { SystemOneManifold, createManifold, type ManifoldConfig } from '@senars/lm/system-one/manifold';

// Log
/** Event log replay and store. @public */
export { replay, type ReplayOptions, type ReplayResult } from '@senars/log/replay';
export { LogStore, type LogStoreConfig, createLogStore } from '@senars/log/store';

// OTEL
/** OpenTelemetry tracing setup. @public */
export * from '@senars/otel/index';

// Schemas
/** Cognitive event schemas. @public */
export * from '@senars/schemas/cognitive-events';

// Tools
/** AI SDK tool adapters for NAR operations. @public */
export {
  // AI SDK adapters
  type NARSToolDeps,
  type NARSToolsOptions,
  createGeneralTools,
  createNARSTools,
  type CodeExecDeps,
  createCodeExecTools,
  type CodemodDeps,
  type CodemodOptions,
  type CodemodResult,
  createCodemodTools,
  type CoverageConceptDeps,
  createCoverageConceptTools,
  type FileSystemDeps,
  createFileSystemTools,
  type RagQueryDeps,
  createRagQueryTools,
  // Scenario tools
  type ScenarioGenDeps,
  type ScenarioInjectEvent,
  type ScenarioResult,
  type ScenarioSpec,
  type ScenarioSuccessCriteria,
  createScenarioGenTools,
  // Scenario profiles & execution
  type ScenarioProfile,
  type ScenarioTemplateProfile,
  SCENARIO_PROFILES,
  type ScenarioRunnerDeps,
  runScenario,
  generateScenarioSpec,
  calculateScenarioReward,
  // Self tools
  type SelfToolsDeps,
  createSelfTools,
  type TestGenDeps,
  createTestGenTools,
  type TestRunnerDeps,
  createTestRunnerTools,
  type WebSearchDeps,
  createWebSearchTools,
  // Shadow worktree
  ShadowWorktreeManager,
  type TestRunResult,
} from '@senars/tools/adapters';

// Rules
/** Rule registry + indexing. @public */
/** Synchronous rule processor. @public */
/** Standard NAL rule set. @public */
/** Extended NAL rule set. @public */
export {
  BINARY_TRUTH,
  BUILTIN_DECLARATIONS,
  buildMetaRules,
  builtinEntries,
  createRulePattern,
  DerivationRecorder,
  DISABLED_RULES,
  diffArtifacts,
  getMetaBudgetStatus,
  type InferenceTable,
  inferRuleCategory,
  initializeMetaReasoning,
  loadBuiltinTable,
  META_AIKR_BOUNDS,
  META_REASONING_BELIEFS,
  META_RULES_NARSESE,
  NAL_EXTENDED_RULES,
  NALExtendedRules,
  NALRules,
  ProofStreamRing,
  type RecorderOptions,
  type RegisteredRule,
  RULE_BODIES,
  type RuleBodies,
  type RuleDef,
  type RuleEngine,
  type RuleFn,
  RuleIndex,
  type RuleInput,
  type RuleLoadFault,
  RuleProcessor,
  type RuleResult,
  RuleTableError,
  RuleTableStore,
  rankDerivations,
  registerMetaRules,
  resolveTable,
  resolveTruthFn,
  shouldActivateMetaReasoning,
  type TruthFn,
  tableArtifact,
  UNARY_TRUTH,
  VERIFIER_TRUTH_TABLE,
} from '@senars/rules/index';
// Verification
/** Derivation verification rules. @public */
export * from '@senars/rules/verifier-truth-table';
// Schemas (generated from genome)
/** Kernel contracts: truth, budgets, events, governance, etc. @public */
export * from '@senars/schemas';
export type { CognitiveEvent } from '@senars/schemas/cognitive-events';
// Self-Reasoning (Metacognition)
/** Reasoning about reasoning, architecture driver. @public */
export * from '@senars/self/index';
// Rewind checkpoints
/** Rewind checkpoints and the partial-restore report (CORE.19 C2.3). @public */
export { CHECKPOINT_RING_CAP, REWIND_BASE_GAPS, type RewindReport } from '@senars/state/checkpoint';
// State persistence
/** The persisted consistency boundary, readable without starting a NAR. @public */
export { DEFAULT_NAR_STATE_PATH, readPersistedBoundary } from '@senars/state/persisted';
// Strategies
/** Pluggable cognitive strategies (attention, derivation, sampling, premise, LM rule). @public */
export * from '@senars/strategies/index';
// Task
/** Task scheduling/queuing. @public */
export { TaskManager } from '@senars/task/index';
// Terms
/** Term construction + (de)serialization helpers. @public */
/** Narsese parser. @public */
/** Term predicate/accessor utilities. @public */
/** Term-to-graph-edge extraction. @public */
export {
  applySubstitution,
  atom,
  atomicSymbols,
  atomicTerms,
  atomKey,
  type BareInheritance,
  type BinaryKind,
  bareInheritancePair,
  binaryOf,
  COPULA_SYMBOLS,
  calculateSimilarity,
  canonicalTask,
  canonicalTerm,
  containsSubterm,
  deserializeStamp,
  deserializeTerm,
  foldTerm,
  fromNarsese,
  getAntecedent,
  getArgs,
  getConsequent,
  getPredicate,
  getSubject,
  getTermComplexity,
  hasCopula,
  hasNegatedPair,
  hasRepeatedArgs,
  hasVariable,
  INVALID_ATOM_CHARS_REGEX,
  isAtomic,
  isCompound,
  isConjunction,
  isDisjunction,
  isEquivalence,
  isImplication,
  isInheritance,
  isInvalidTaskTerm,
  isNegation,
  isOperation,
  isPredictive,
  isSequence,
  isSetExt,
  isSetInt,
  isSimilarity,
  isTautology,
  isValidAtomSymbol,
  isVariableSymbol,
  mentionsSymbol,
  OPERATORS,
  type OperationCall,
  type OperatorKey,
  type OperatorSymbol,
  observeStampId,
  operationNameOf,
  operationTerm,
  ParseError,
  type ParserResult,
  type ParseTaskResult,
  PUNCTUATION_BY_TASK_TYPE,
  parseTaskTolerant,
  parseTermToEdges,
  readOperationTerm,
  rolePair,
  type SerializedStamp,
  type StampType,
  type Substitution,
  sameKind,
  serializeStamp,
  serializeTerm,
  sharesInheritanceEnd,
  sharesSymbol,
  TASK_REDUCERS,
  type TaskReducer,
  type TaskTypeName,
  TERM_REDUCERS,
  TermBuilder,
  TermCollection,
  type TermEdge,
  TermFactory,
  TermMap,
  type TermMapEntry,
  type TermPair,
  TermParser,
  type TermReducer,
  TermSet,
  taskTypeForPunctuation,
  termDepth,
  termKey,
  termParser,
  termSize,
  termsEqual,
  toAtomSymbol,
  toNarsese,
  type UnaryKind,
  unaryOf,
  unify,
  VALID_ATOM_CHARS,
  validateTaskTerm,
  visitTerms,
  walkTerms,
} from '@senars/terms/index';
export { NarEventBus } from '@senars/types';
// Core types
export type {
  AtomicTerm,
  Budget,
  CompoundTerm,
  CoreConfig,
  Hash,
  Source,
  Task,
  TaskType,
  Term,
  TermSymbol,
  TruthType,
} from '@senars/types/core';
/** Core builders, task factories, and NAR error hierarchy. @public */
export {
  ConfigurationError,
  createSecondaryTask,
  createTask,
  createTaskWeight,
  DEFAULT_CONFIG,
  err,
  flatMap,
  getOrElse,
  isErr,
  isOk,
  map,
  OperationError,
  ok,
  ToolError,
  unwrapOrThrow,
  ValidationError,
} from '@senars/types/core';
export type {
  EventMap,
  EventReceiver,
  EventUnsubscribe,
  NAREventMap,
} from '@senars/types/events';
export type {
  Connection,
  ConnectionConfig,
  ConnectionDeps,
  ConnectionFactory,
  ConnectionState,
  IOMessage,
  MessageClassification,
  TransportDeps,
} from '@senars/types/transport';
