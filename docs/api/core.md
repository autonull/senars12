# @senars/core — public API

## `.`

- `isNarsese`

- `Agent`

- `BaseComponent`

- `AUTONOMY_POLICIES`

- `type AutonomyConfig`

- `type AutonomyConfigInput`

- `AutonomyHeartbeat`

- `type AutonomyPolicyId`

- `AutonomyPolicyOptimizer`

- `type AutonomyPolicyOptimizerOptions`

- `type AutonomyPorts`

- `type AutonomyProvenance`

- `type AutonomyTickOutcome`

- `type AutonomyTickReport`

- `type ConceptObservation`

- `createAutonomyHeartbeat`

- `DEFAULT_AUTONOMY_CONFIG`

- `resolveAutonomyConfig`

- `assertWasmPathContained`

- `CapabilityOntology`

- `CapabilitySpace`

- `containsPath`

- `createCapabilityOntology`

- `createNodeVMSandbox`

- `createWasiSandbox`

- `createWasmModuleSandbox`

- `DEFAULT_SANDBOX_TIMEOUT_MS`

- `SandboxTimeoutError`

- `sanitizePreopens`

- `withSandboxTimeout`

- `runCounterfactual`

- `createLMService`

- `createMockLMService`

- `LMService`

- `MiningBag`

- `Concept`

- `EpisodeConsolidator`

- `EpisodicMemory`

- `Memory`

- `symbolicSummary`

- `ProposalBag`

- `NAR`

- `NARLM`

- `createBotNAR`

- `createMinimalNAR`

- `createNAR`

- `createTestNAR`

- `MetricsCollector`

- `handleMetricsRequest`

- `getMetricsAsJson`

- `getMetricsAsText`

- `prometheusRegistry`

- `recordCircuitBreakerState`

- `recordDerivation`

- `recordLmProbe`

- `recordLmSpend`

- `updateCognitiveStateMetrics`

- `createReasoningRoute`

- `DEFAULT_ASK_RUNS`

- `MAX_ASK_RUNS`

- `REASONING_HTTP_ENV`

- `getMetricsServer`

- `startMetricsServer`

- `stopMetricsServer`

- `SystemOneManifold`

- `createManifold`

- `type ManifoldConfig`

- `replay`

- `type ReplayOptions`

- `type ReplayResult`

- `LogStore`

- `type LogStoreConfig`

- `createLogStore`

- `// AI SDK adapters
  type NARSToolDeps`

- `type NARSToolsOptions`

- `createGeneralTools`

- `createNARSTools`

- `type CodeExecDeps`

- `createCodeExecTools`

- `type CodemodDeps`

- `type CodemodOptions`

- `type CodemodResult`

- `createCodemodTools`

- `type CoverageConceptDeps`

- `createCoverageConceptTools`

- `type FileSystemDeps`

- `createFileSystemTools`

- `type RagQueryDeps`

- `createRagQueryTools`

- `// Scenario tools
  type ScenarioGenDeps`

- `type ScenarioInjectEvent`

- `type ScenarioResult`

- `type ScenarioSpec`

- `type ScenarioSuccessCriteria`

- `createScenarioGenTools`

- `// Scenario profiles & execution
  type ScenarioProfile`

- `type ScenarioTemplateProfile`

- `SCENARIO_PROFILES`

- `type ScenarioRunnerDeps`

- `runScenario`

- `generateScenarioSpec`

- `calculateScenarioReward`

- `// Self tools
  type SelfToolsDeps`

- `createSelfTools`

- `type TestGenDeps`

- `createTestGenTools`

- `type TestRunnerDeps`

- `createTestRunnerTools`

- `type WebSearchDeps`

- `createWebSearchTools`

- `// Shadow worktree
  ShadowWorktreeManager`

- `type TestRunResult`

- `BINARY_TRUTH`

- `BUILTIN_DECLARATIONS`

- `buildMetaRules`

- `builtinEntries`

- `createRulePattern`

- `DerivationRecorder`

- `DISABLED_RULES`

- `diffArtifacts`

- `getMetaBudgetStatus`

- `type InferenceTable`

- `inferRuleCategory`

- `initializeMetaReasoning`

- `loadBuiltinTable`

- `META_AIKR_BOUNDS`

- `META_REASONING_BELIEFS`

- `META_RULES_NARSESE`

- `NAL_EXTENDED_RULES`

- `NALExtendedRules`

- `NALRules`

- `ProofStreamRing`

- `type RecorderOptions`

- `type RegisteredRule`

- `RULE_BODIES`

- `type RuleBodies`

- `type RuleDef`

- `type RuleEngine`

- `type RuleFn`

- `RuleIndex`

- `type RuleInput`

- `type RuleLoadFault`

- `RuleProcessor`

- `type RuleResult`

- `RuleTableError`

- `RuleTableStore`

- `rankDerivations`

- `registerMetaRules`

- `resolveTable`

- `resolveTruthFn`

- `shouldActivateMetaReasoning`

- `type TruthFn`

- `tableArtifact`

- `UNARY_TRUTH`

- `VERIFIER_TRUTH_TABLE`

- `CHECKPOINT_RING_CAP`

- `REWIND_BASE_GAPS`

- `type RewindReport`

- `DEFAULT_NAR_STATE_PATH`

- `readPersistedBoundary`

- `TaskManager`

- `applySubstitution`

- `atom`

- `atomicSymbols`

- `atomicTerms`

- `atomKey`

- `type BareInheritance`

- `type BinaryKind`

- `bareInheritancePair`

- `binaryOf`

- `COPULA_SYMBOLS`

- `calculateSimilarity`

- `canonicalTask`

- `canonicalTerm`

- `containsSubterm`

- `deserializeStamp`

- `deserializeTerm`

- `foldTerm`

- `fromNarsese`

- `getAntecedent`

- `getArgs`

- `getConsequent`

- `getPredicate`

- `getSubject`

- `getTermComplexity`

- `hasCopula`

- `hasNegatedPair`

- `hasRepeatedArgs`

- `hasVariable`

- `INVALID_ATOM_CHARS_REGEX`

- `isAtomic`

- `isCompound`

- `isConjunction`

- `isDisjunction`

- `isEquivalence`

- `isImplication`

- `isInheritance`

- `isInvalidTaskTerm`

- `isNegation`

- `isOperation`

- `isPredictive`

- `isSequence`

- `isSetExt`

- `isSetInt`

- `isSimilarity`

- `isTautology`

- `isTruthEqual`

- `isValidAtomSymbol`

- `isVariableSymbol`

- `mentionsSymbol`

- `OPERATORS`

- `type OperationCall`

- `type OperatorKey`

- `type OperatorSymbol`

- `observeStampId`

- `operationNameOf`

- `operationTerm`

- `ParseError`

- `type ParserResult`

- `type ParseTaskResult`

- `PUNCTUATION_BY_TASK_TYPE`

- `parseTaskTolerant`

- `parseTermToEdges`

- `readOperationTerm`

- `rolePair`

- `type SerializedStamp`

- `type StampType`

- `type Substitution`

- `sameKind`

- `serializeStamp`

- `serializeTerm`

- `sharesInheritanceEnd`

- `sharesSymbol`

- `TASK_REDUCERS`

- `type TaskReducer`

- `type TaskTypeName`

- `TERM_REDUCERS`

- `TermBuilder`

- `TermCollection`

- `type TermEdge`

- `TermFactory`

- `TermMap`

- `type TermMapEntry`

- `type TermPair`

- `TermParser`

- `type TermReducer`

- `TermSet`

- `Truth`

- `taskTypeForPunctuation`

- `termDepth`

- `termKey`

- `termParser`

- `termSize`

- `termsEqual`

- `toAtomSymbol`

- `toNarsese`

- `type UnaryKind`

- `unaryOf`

- `unify`

- `VALID_ATOM_CHARS`

- `validateTaskTerm`

- `visitTerms`

- `walkTerms`

- `NarEventBus`

- `ConfigurationError`

- `createSecondaryTask`

- `createTask`

- `createTaskWeight`

- `DEFAULT_CONFIG`

- `err`

- `flatMap`

- `getOrElse`

- `isErr`

- `isOk`

- `map`

- `OperationError`

- `ok`

- `ToolError`

- `unwrapOrThrow`

- `ValidationError`

## `./bin/senars`

_Re-export barrel._
