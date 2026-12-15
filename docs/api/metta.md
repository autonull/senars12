# @senars/metta — public API

## `.`

- `createMettaPort`

- `Concept`

- `ConceptBag`

- `createConfig`

- `type MeTTaConfig`

- `presets`

- `MeTTaError`

- `MeTTaReason`

- `atomKey`

- `equalAtoms`

- `hashAtom`

- `clearOps`

- `defineOp`

- `type GroundedOp`

- `getOp`

- `hasOp`

- `registerOp`

- `InMemorySpace`

- `MettaStamp`

- `EGraph`

- `type RewriteRule`

- `MeTTaInterpreter`

- `MettaEngine`

- `PatternMatcher`

- `ReductionPipeline`

- `applySubst`

- `type Substitution`

- `unify`

- `type PersistedSpaceData`

- `PersistentSpace`

- `type PersistentSpaceOptions`

- `deserialize`

- `serialize`

- `SharedMemoryQueue`

- `parseMeTTa`

- `parseMetta`

- `globalJIT`

- `JITCompiler`

- `parallelMap`

- `parallelReduce`

- `createMeTTa`

- `createMetta`

- `MeTTaBuilder`

- `MeTTaRuntime`

- `bootstrapStdLib`

- `AtomKind`

- `expr`

- `isExpression`

- `isGrounded`

- `isNumber`

- `isString`

- `isSymbol`

- `isVariable`

- `num`

- `str`

- `sym`

- `varr`

- `composeSubst`

- `freshType`

- `occursCheck`

- `resetTypeIds`

- `TypeChecker`

- `unifyTypes`

- `isTypeCon`

- `isTypeFun`

- `isTypeVar`

- `TypeKind`

- `typecon`

- `typefun`

- `typevar`

## `./agent/MettaCommandParser`

- `LLM_COMMANDS`

- `LlmCommand`

- `ParsedCommand`

- `MettaCommandParser`

## `./agent`

- `MettaEngine`

- `LLM_COMMANDS`

- `MettaCommandParser`

- `createMettaPort`

## `./agent/port`

- `createMettaPort`

## `./core/concept-bag`

- `ConceptBag`

- `Concept`

## `./core/config`

- `MeTTaConfig`

- `presets`

- `createConfig` — Overrides over the defaults, at any depth.

## `./core/errors`

- `MeTTaReason`

- `MeTTaError`

## `./core/hash`

- `hashAtom`

- `atomKey` — String form of {@link hashAtom}, for the map and set keys that need one. Two

- `ATOM_EQUALITY` — How a structural comparison reads a MeTTa atom.

- `equalAtoms` — Structural equality: a variable is a named node and equals only itself.

- `matchesAtom` — Structural match of `atom` against `pattern`: a variable anywhere in the

## `./core`

- `Concept`

- `ConceptBag`

- `Stamp`

## `./core/ops`

- `GroundedOp`

- `registerOp`

- `getOp`

- `hasOp`

- `clearOps`

- `defineOp`

## `./core/space`

- `Space`

- `InMemorySpace`

## `./core/stamp`

- `Stamp`

## `./engine/MettaEngine`

- `MettaEngine`

## `./engine/egraph`

- `RewriteRule`

- `EGraph`

## `./engine/interpreter`

- `DEFAULT_MAX_STEPS`

- `MeTTaInterpreter`

## `./engine/match`

- `PatternMatcher`

## `./engine/reduce`

- `ReductionPipeline`

## `./engine/unify`

- `Substitution`

- `unify` — Unify `a` and `b`, extending `subst`. Returns `null` when they do not

- `applySubst`

## `./extensions`

- `type PersistedSpaceData`

- `PersistentSpace`

- `type PersistentSpaceOptions`

## `./extensions/persistent-space`

- `PersistedSpaceData`

- `PersistentSpaceOptions`

- `PersistentSpace`

## `./ipc/protocol`

- `IPCMessage`

- `serialize`

- `deserialize`

## `./ipc/shared-memory`

- `SharedMemoryQueue`

## `./parser/runtime`

- `parseMeTTa`

## `./performance`

- `globalJIT`

- `JITCompiler`

- `parallelMap`

- `parallelReduce`

## `./performance/jit`

- `JitCacheEntry`

- `JITCompiler` — Hot-pattern detector and compiled-code store over bounded recency caches.

- `globalJIT`

## `./performance/parallel`

- `ParallelOptions`

- `parallelReduce`

- `parallelMap`

## `./runtime/builder`

- `MeTTaBuilderStep` — MeTTa builder step record.

- `MeTTaBuilder`

- `MeTTaRuntime`

- `createMeTTa`

## `./runtime/context`

- `MeTTaContext`

- `DEFAULT_MEMORY_LIMIT`

## `./stdlib`

- `bootstrapStdLib`

## `./types/ast`

- `AtomKind`

- `SymbolAtom`

- `VariableAtom`

- `NumberAtom`

- `StringAtom`

- `ExpressionAtom`

- `GroundedAtom`

- `MeTTaAtom`

- `sym`

- `varr`

- `num`

- `str`

- `expr`

- `isSymbol`

- `isVariable`

- `isNumber`

- `isString`

- `isExpression`

- `isGrounded`

## `./types/inference`

- `freshType`

- `resetTypeIds`

- `applyTypeSubst`

- `composeSubst`

- `occursCheck`

- `unifyTypes`

- `TypedExpr`

- `TypeChecker`

## `./types/space`

- `MeTTaSpace`

- `ImmutableSpace`

## `./types/syntax`

- `VariableName`

- `OperationName`

- `TypeName`

- `Keyword`

- `ValidateAtomType`

- `ValidAtomName`

- `VariablePattern`

- `MatchPattern`

## `./types/type`

- `TypeKind`

- `TypeVar`

- `TypeCon`

- `TypeFun`

- `Type`

- `TypeScheme`

- `typevar`

- `typecon`

- `typefun`

- `isTypeVar`

- `isTypeCon`

- `isTypeFun`

- `TypeEnv`

- `Subst`
