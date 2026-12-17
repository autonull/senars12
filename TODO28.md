# TODO28.md — Application-Ready Paths (Optional Development Tracks)

**Goal:** Map optional development paths that close the gaps between "working engine" and "real applications." Not a mandatory plan — a menu of tracked options with shared infrastructure identified, so prioritization can be evidence-based later.

**Context:** Post-TODO27 (Tiers 0–4 + consolidation + manifold head + Truth export done). NAR core is solid; gaps are packaging, API stability, deployment, and operational concerns.

**Survey Date:** 2026-12-17 — Comprehensive codebase survey complete (2 passes).

---

## 0. Gap Recap (from Architecture Review)

| # | Gap | Impact | Current State |
|---|-----|--------|---------------|
| G1 | **No stable public API** (`@senars/client`) | 5 | Facade is internal refactor; NARIO tied to internals |
| G2 | **No full state persistence** | 5 | NARIO.saveToFile() only serializes concepts + config |
| G3 | **No multi-tenant isolation API** | 4 | RuntimeInstance exists but no create/destroy/quota API |
| G4 | **No structured chat/tool API** | 5 | **PARTIAL**: Protocol schemas exist (`ChatMessage`, `ChatAgentStream`, `ReasoningSubmit/Ask/Step/Run/Retract/Revise/AddGoal/AdjustBudget/AdjustProvider`, `LMStatusRequest`, `LMSwitchMsg`) |
| G5 | **No HTTP/WS application server** | 4 | **PARTIAL**: MCP server (stdio/SSE/HTTP), HTTP/UI server, WS server exist with auth/rate-limit |
| G6 | **LM integration config-only** | 3 | **PARTIAL**: `LMSwitchMsg` protocol exists; runtime selection via WS |
| G7 | **No deployment artifacts** (WASM/Docker/single-file) | 4 | Device profile claims `wasmOnly: true` but no build target |
| G8 | **Observability internal only** | 3 | **PARTIAL**: `/metrics` via `@senars/metrics`, cognitive events via WS; no Prometheus `/metrics` on HTTP, no OTel, no structured JSON logs |
| G9 | **No config schema/validation for consumers** | 2 | File-based, implicit env mapping |
| G10 | **No state migration tooling** | 2 | No migration path for belief/schema changes |
| **G11** | **No dialogue/flywheel API for applications** | 4 | **EXISTS**: `DialogueCapture` + `retrospect` + `Reconsolidator` + curriculum probes — but no public API |
| **G12** | **No schema induction API for applications** | 4 | **EXISTS**: `SchemaInductor` + `DomainLearners` (Reflex, Scheduler, Preference, Config, Patch) — but no public API |
| **G13** | **No game/environment API for applications** | 3 | **EXISTS**: 14 games (Arithmetic, Bandit, Catch, Conversation, Dialogue, Focus, 2048, GridWorld, Reasoning, RPS, Snake, Tetris, TicTacToe, SelfMetaGame, MetaGame, ReasoningMetaGame) — but no public API |
| **G14** | **No imagination/treadmill API for applications** | 3 | **EXISTS**: `CognitiveTreadmill` + `ScenarioGenerator` (6 profiles) + `HiddenModelOracle` — but no public API |
| **G15** | **No verification/laws API for applications** | 2 | **EXISTS**: 15 verification laws (deduction, induction, revision, negation, truth-algebra, temporal, budget, projection, stamp-causality, gate-fail-closed, etc.) — but no public API |
| **G16** | **No economy/scheduler API for applications** | 3 | **EXISTS**: `Economy` (task economy with VoI, aging, overlays, drives) + `FocusBag` + `FocusScheduler` + `MetaFocus` — but no public API |
| **G17** | **No lens/visualization API for applications** | 2 | **EXISTS**: `LensSpec` + `ModulationSpec` AST + 4 builtin lenses — but no public API |
| **G18** | **No replay/determinism API for applications** | 2 | **EXISTS**: `ProposalReplay` (event log → state reconstruction) + `staleAdmissions` check — but no public API |
| **G19** | **No cortex/LLM synthesis API for applications** | 3 | **EXISTS**: `LLMCortex` + `PromptBuilder` + `ModelRunner` + `ChatStreamEvent` — but no public API |
| **G20** | **No federation/sbook API for applications** | 3 | **EXISTS**: `Repertoire` + `BookBuilder` + `.sbook` + `ProposalLifecycle` with cosignature — but only via MCP tools |

---

## 1. Development Paths (Optional Tracks)

Each path is a **coherent outcome** — not a task list. Paths share infrastructure; critical paths emerge from overlap.

---

### Path A: `@senars/client` — Stable Application API
**Outcome:** `npm install @senars/client` → `import { createClient } from '@senars/client'`

| Milestone | Description |
|-----------|-------------|
| A1 | Define `ClientInterface` (TypeScript): `chat()`, `believe()`, `goal()`, `query()`, `save()`, `load()`, `onEvent()` |
| A2 | Implement `NARClient` wrapping `NARIO` + `NARExecution` behind the interface |
| A3 | Add `ClientEvents` (typed): `beliefAdded`, `goalAchieved`, `contradiction`, `driveUpdate`, `toolCalled` |
| A4 | Add `ChatSession` abstraction: `session.chat(messages)` → `AsyncIterable<ChatChunk>` with tool calls |
| A5 | Publish `@senars/client` with proper `exports`, `types`, `package.json` |

**Shared Infrastructure:** `NARIO` (exists), `NARExecution` (exists), event bus (exists), `NARBuilder.fromProfile()` (exists)

---

### Path B: Full State Persistence
**Outcome:** `client.save()` / `client.load()` round-trips **entire cognitive state**

| Milestone | Description |
|-----------|-------------|
| B1 | Define `CognitiveState` schema: concepts, episodic memory, drives, RLFPT policy, self-model, schema inductor state, contrastive cache, mining bag, capability ontology, dialogue lessons, focus weights, economy state |
| B2 | Implement `StateSerializer` / `StateDeserializer` with version field |
| B3 | Add incremental checkpointing (WAL-style) + full snapshots |
| B4 | Integrate with `EpisodicMemory` (JSONL) + `RLFPLearner` policy export/import + `CapabilityOntology` export/import + `DialogueCapture` lessons + `FocusBag` weights |
| B5 | Add `client.save({ incremental: true })` and `client.load({ version: 'auto-migrate' })` |

**Shared Infrastructure:** `EpisodicMemory` (exists), `RLFPLearner` (exists), `SchemaInductor` (exists), `MiningBag` (exists), `ContrastiveMemory` (exists), `CapabilityOntology` (exists), `DialogueCapture` (exists), `FocusBag` (exists), `Economy` (exists)

---

### Path C: Multi-Tenant Isolation
**Outcome:** `server.createTenant(id, config)` → isolated `RuntimeInstance` with quotas

| Milestone | Description |
|-----------|-------------|
| C1 | `TenantManager` API: `createTenant(id, profile, quotas)`, `destroyTenant(id)`, `getTenant(id)` |
| C2 | Per-tenant resource quotas: max concepts, max derivations/cycle, memory bytes, CPU time |
| C3 | Namespace isolation: belief/goal prefixes per tenant (`tenant:42:...`) |
| C4 | Cross-tenant governance: shared schemas (opt-in), federation hooks (existing `FederationToolsContext`) |
| C5 | Admin API: `listTenants()`, `tenantStats(id)`, `rebalance()` |

**Shared Infrastructure:** `RuntimeInstance` (exists), `GateRegistry` (exists), `ThreadScope` (exists), `MeasurementPort` (exists), `FederationToolsContext` (exists)

---

### Path D: Structured Chat + Tool Calling API
**Outcome:** OpenAI-compatible `chat.completions.create()` + function calling + streaming

| Milestone | Description |
|-----------|-------------|
| D1 | `ChatMessage` / `ChatChunk` / `ToolCall` / `ToolResult` types (OpenAI-compatible) — **protocol already exists** (`ChatMessage`, `ChatAgentStream`, `ChatAgentComplete`, `LMStatusRequest`, `LMSwitchMsg`) |
| D2 | `ChatAdapter`: converts messages → Narsese tasks, runs NAR cycles, streams chunks — **partial**: `aggregateChatResponse` exists in UI server |
| D3 | `ToolRegistry` exposure: register application tools (not just internal debug tools) — **CapabilityOntology exists** |
| D4 | Function calling: `tool_calls` in response, `tool` role in requests, parallel calls |
| D5 | Streaming: `AsyncIterable<ChatChunk>` with `delta.content`, `delta.tool_calls` |

**Shared Infrastructure:** `NARIO.input()` (exists), `ToolManager` (exists), `SystemOne` dispatcher (exists), event bus (exists), `ChatMessage` protocol (exists), `CapabilityOntology` (exists)

---

### Path E: HTTP/WS Application Server (`@senars/server`)
**Outcome:** `npx @senars/server` → REST + WebSocket API with auth, quotas, observability

| Milestone | Description |
|-----------|-------------|
| E1 | **EXISTS**: HTTP server (`senars serve http`) — serves UI + WS upgrades on `/ws` + `/cognitive-stream` |
| E2 | **EXISTS**: WebSocket server (`senars serve ws`) — `ConnectionManager` + auth + agent binding |
| E3 | **EXISTS**: MCP server (`senars serve mcp`) — stdio/SSE/HTTP transports, API key auth, rate limiting (34 tools, 2 resources, 5 prompts) |
| E4 | **EXISTS**: Federation tools (`federation_status`, `federation_export`, `federation_import`, `federation_cosign`) |
| E5 | Unify into single `@senars/server` package: REST endpoints for chat/believe/query/state, OpenAPI spec, TypeScript client gen |
| E6 | Add multi-tenancy middleware (reuse C2 quotas) |
| E7 | Add structured JSON logging, Prometheus `/metrics` on HTTP, health/ready endpoints |

**Shared Infrastructure:** Path A (ClientInterface), Path C (TenantManager), Path D (ChatAdapter), Path H (Observability), existing HTTP/WS/MCP servers

---

### Path F: Programmable LM Integration
**Outcome:** `client.setLM(service)` / `client.setModel(id)` at runtime; per-request model selection

| Milestone | Description |
|-----------|-------------|
| F1 | `LMService` interface extraction (already exists in `@senars/lm/interfaces`) |
| F2 | `NARClient.setLMService(service: LMService)` — hot-swap without restart |
| F3 | Per-request model override: `chat({ model: 'gpt-4o', messages: [...] })` — **partial**: `LMStatusRequest`, `LMSwitchMsg` protocol exists |
| F4 | Streaming callbacks: `onToken(token)`, `onToolCall(call)`, `onComplete(usage)` |
| F5 | Model routing integration (existing `@senars/lm/routing`) exposed via client |

**Shared Infrastructure:** `LMService` (exists), `SeNARSRegistry` (exists), routing (exists), `SystemOne` adapter (exists), `LMSwitchMsg` protocol (exists)

---

### Path G: Deployment Artifacts
**Outcome:** `pnpm build:wasm`, `pnpm build:docker`, `pnpm build:single-file`

| Milestone | Description |
|-----------|-------------|
| G1 | WASM target: `tsc --target ES2022` + `wasm-bindgen` / `jco` for device profile — **oracles**: z3/minisat WASM builds exist upstream |
| G2 | **Dockerfile**: multi-stage, distroless, non-root, healthcheck — **easy** (single Node process) |
| G3 | Single-file executable: `esbuild` + `pkg` / `bun build --compile` |
| G4 | Device profile validation: WASM-only oracles (z3, minisat) actually work |
| G5 | CI/CD: publish WASM to npm, Docker to GHCR, binary to GitHub Releases |

**Shared Infrastructure:** `profiles/device` (exists, `wasmOnly: true`), `oracles` (z3/minisat WASM builds exist upstream), `RuntimeInstance` (isolated, no Node deps in core), existing HTTP/WS servers

---

### Path H: Observability (Prometheus + OTel + Structured Logs)
**Outcome:** `/metrics`, `/health`, `/ready`, OTel traces, JSON logs

| Milestone | Description |
|-----------|-------------|
| H1 | Prometheus metrics: `nar_cycles_total`, `nar_derivations_total`, `nar_concepts`, `nar_drive_*`, `nar_rlfp_reward`, `nar_gate_*` — **partial**: `@senars/metrics` package exists, `handleMetricsRequest` in UI server |
| H2 | `/health` (liveness) + `/ready` (readiness: gates healthy, LM reachable) — **partial**: `handleMetricsRequest` exists |
| H3 | OpenTelemetry: trace NAR cycles, gate decisions, tool executions, LM calls — **`@senars/otel` package exists**, `withSpan` used in builder |
| H4 | Structured JSON logging: `pino` / `stdout` with `level`, `scope`, `correlationId` |
| H5 | Grafana dashboard JSON (commit to repo) |

**Shared Infrastructure:** `MeasurementPort` (exists), `CycleTrace` (exists), `GateRegistry` (records to measurement), `EventBus` (exists), `@senars/otel` package (exists, used in builder), `@senars/metrics` package (exists)

---

### Path I: Config Schema + Validation
**Outcome:** JSON Schema for config, CLI validation, env var documentation

| Milestone | Description |
|-----------|-------------|
| I1 | Generate JSON Schema from `AppConfig` / `NARConfig` / `ProfileArtifact` (TypeBox / zod-to-json-schema) |
| I2 | `senars config validate --schema` CLI |
| I3 | Document all `SENARS_*` / `LM_*` env vars with types, defaults, examples |
| I4 | Config migration: `senars config migrate --from=1.2 --to=1.3` |

**Shared Infrastructure:** `AppConfig` (exists), `NARConfig` (exists), `ProfileArtifact` (exists), `loadConfig()` (exists), `config-schema.ts` in UI server (exists)

---

### Path J: State Migration Tooling
**Outcome:** `senars migrate --from-version=x --to-version=y` for beliefs + cognitive state

| Milestone | Description |
|-----------|-------------|
| J1 | Version field in `CognitiveState` (from B1) |
| J2 | Migration registry: `migrations.set('1.0→1.1', fn)` |
| J3 | Built-in migrations: term renames, truth format changes, schema promotions |
| J4 | Dry-run + backup + rollback |
| J5 | Test: migrate real checkpoint across versions |

**Shared Infrastructure:** Path B (StateSerializer), `Term` serialization (exists), `Truth` serialization (exists), `CapabilityOntology` provenance chains (exists)

---

### Path K: Capability Marketplace / Plugin System
**Outcome:** Dynamic capability installation, sharing, and monetization

| Milestone | Description |
|-----------|-------------|
| K1 | Capability package format (npm package with `senars.capability` field) |
| K2 | `senars capability install <pkg>` / `publish` / `search` CLI |
| K3 | Runtime capability loading via `CapabilityOntology.registerLearned()` with provenance |
| K4 | Capability provenance verification (digest + derivation chain) |
| K5 | Marketplace index / registry (separate service) |

**Shared Infrastructure:** `CapabilityOntology` (exists, with provenance, derivation chains, risk tiers), `CapabilitySpace` (exists, sandboxed execution, approval), `GovernanceResolver` (exists, adaptation ledger)

---

### Path L: Federation / Multi-Instance Sync
**Outcome:** Peer-to-peer cognitive sync, distributed reasoning

| Milestone | Description |
|-----------|-------------|
| L1 | **EXISTS**: Federation tools (`federation_export`, `federation_import`, `federation_cosign`, `federation_status`) via MCP |
| L2 | **EXISTS**: `.sbook` bundles (signed artifact collections), `BookBuilder`, `Repertoire` |
| L3 | **EXISTS**: `ProposalLifecycle` with cosignature flow |
| L4 | Auto-sync policies: push/pull intervals, conflict resolution |
| L5 | Federation dashboard: peer health, artifact flow, consensus state |

**Shared Infrastructure:** `FederationToolsContext` (exists), `Repertoire` (exists), `BookBuilder` (exists), `ProposalLifecycle` (exists), MCP transport (exists), `GovernanceResolver` (exists)

---

### Path M: Dialogue Flywheel API (NEW)
**Outcome:** Applications can capture dialogue, bind reactions, retrospect, and reconsolidate lessons

| Milestone | Description |
|-----------|-------------|
| M1 | Public `DialogueCapture` API: `capture.onExchange()`, `capture.bindReaction()`, `capture.lessons` |
| M2 | Public `retrospect(sessionId)` → `Retrospective` with strategy audit, corrections, causal chains |
| M3 | Public `Reconsolidator` → ingest lessons as Narsese self-beliefs (idempotent via digest ledger) |
| M4 | Public `selectProbes(source)` → curriculum probes (corrections, low-grade, lessons) |
| M5 | Integration with `CapabilityOntology`: lessons become `source: 'learned'` capabilities |

**Shared Infrastructure:** `DialogueCapture` (exists), `retrospect` (exists), `Reconsolidator` (exists), `selectProbes` (exists), `DialogueTextStore` (exists), `EpisodicMemory` (exists)

---

### Path N: Schema Induction + Domain Learning API (NEW)
**Outcome:** Applications can induce schemas from derivations and learn domain policies

| Milestone | Description |
|-----------|-------------|
| N1 | Public `SchemaInductor` API: `inductor.onDerivation(chain)`, `inductor.induceIfPressured()`, `inductor.induceNow()` |
| N2 | Public `DomainLearners`: `ReflexLearner`, `SchedulerAdapter`, `PreferenceRanker`, `ConfigOptimizer`, `PatchSelector` |
| N3 | `LearnerRegistry.dispatch(event)` for cross-domain reward propagation |
| N4 | Schema promotion → `CapabilityOntology.registerBuiltin('rule', ...)` + `GovernanceResolver` proposal |
| N5 | Integration with `SystemOne` manifold: induced schemas → embedding cache seeding |

**Shared Infrastructure:** `SchemaInductor` (exists, AIKR-bounded), `DomainLearners` (exist), `LearnerRegistry` (exists), `CapabilityOntology` (exists), `GovernanceResolver` (exists), `SystemOne` embedding cache (exists)

---

### Path O: Game / Environment API (NEW)
**Outcome:** Applications can run 14 built-in games as environments, sensors, and reward functions

| Milestone | Description |
|-----------|-------------|
| O1 | Public `GameRegistry` + `createGame(kind, config)` factory (14 games) |
| O2 | Public `Sensor` registry: `BagPressureSensor`, `DerivationBacklogSensor`, `GovernanceQueueSensor`, `HeadHealthSensor`, `SpendSensor`, `TaskTypeMixSensor`, `VetoHandoverRateSensor` |
| O3 | Public `Reward` composition: `composeReward`, `DEFAULT_REWARDS` (accuracy, regret, groundedness, spend-efficiency, task-settled, veto-penalty, ambiguity-reduction, consolidation) |
| O4 | Habitat packs: `WorldPackConfig` with pre/post FOL conditions for verification |
| O5 | Arcade registry: `createArcadeRegistry()` for multi-game evaluation |

**Shared Infrastructure:** 14 games (exist), `Sensor` types (exist), `Reward` functions (exist), `GameRegistry` (exist), `WorldPackConfig` (exist), `HabitatPack` (exist), `EvaluationCertificate` (exist)

---

### Path P: Imagination / Stress Testing API (NEW)
**Outcome:** Applications can generate cognitive scenarios and run treadmill stress tests

| Milestone | Description |
|-----------|-------------|
| P1 | Public `ScenarioGenerator`: 6 profiles (induction, transitive, contradiction_storm, overload, drift, narrative) |
| P2 | Public `HiddenModelOracle`: analytical ground truth for scenarios |
| P3 | Public `CognitiveTreadmill`: rate control, burst events, stress metrics, overload sweep |
| P4 | Public `ArchitectureDriver`: stress analysis → self-beliefs → proposals to `docs/proposals/` |
| P5 | CLI: `senars imagine --profile induction|transitive|...` (already exists as `senars demo imagine`) |

**Shared Infrastructure:** `ScenarioGenerator` (exists), `HiddenModelOracle` (exists), `CognitiveTreadmill` (exists), `ArchitectureDriver` (exists), `senars demo imagine` (exists)

---

### Path Q: Verification / Laws API (NEW)
**Outcome:** Applications can verify derivations against 15 formal laws

| Milestone | Description |
|-----------|-------------|
| Q1 | Public `verifyRecord(record)` — runs all applicable laws |
| Q2 | Law registry: deduction, induction-abduction-bounds, revision, negation, truth-algebra, temporal, budget-conservation, projection-inverse-roundtrip, projection-no-laundering, stamp-causality, gate-fail-closed, term-identity, conversion-symmetry, derivation-determinism, negation-laws |
| Q3 | Cross-engine verification: `CrossEngineVerifier` (NAR vs MeTTa vs Z3) |
| Q4 | Interpreter: `Interpreter.verify(program, spec)` |
| Q5 | Vectors: `VerificationVector` for batch verification |

**Shared Infrastructure:** 15 laws (exist), `CrossEngineVerifier` (exists), `Interpreter` (exists), `VerificationVector` (exists), `verifyRecord` (exists)

---

### Path R: Economy / Scheduler API (NEW)
**Outcome:** Applications can use the task economy (VoI, aging, overlays, drives) and focus scheduler

| Milestone | Description |
|-----------|-------------|
| R1 | Public `Economy` API: `schedule(state)`, `addTask()`, `calculateVoI()`, `calculateUtility()`, `rankTasksByUtility()`, `selectByVoI()` |
| R2 | Public `FocusBag`: `getFocusWeights()`, `rebalanceWeights()`, `createFocus()` |
| R3 | Public `FocusScheduler`: `tick()`, `FocusTree`, `MetaFocus`, `GameFocus` |
| R4 | Public `Economy` overlays: crisis, exploration, learning, maintenance, time-pressure |
| R5 | Public `Economy` aging: `applyAging()`, `getAgingPolicyForKind()`, `getTasksForReview()` |

**Shared Infrastructure:** `Economy` (exists), `FocusBag` (exists), `FocusScheduler` (exists), `FocusTree` (exists), `MetaFocus` (exists), `GameFocus` (exists), `EconomyState` (exists), drives/overlays (exist)

---

### Path S: Lens / Visualization API (NEW)
**Outcome:** Applications can define and use lenses for cognitive state visualization

| Milestone | Description |
|-----------|-------------|
| S1 | Public `LensSpec` + `ModulationSpec` AST (field/channel/when/union/const) |
| S2 | 4 builtin lenses: belief, goal, temporal, contradiction |
| S3 | `lensSpecToJsonSchema()` for editor validation |
| S4 | Integration with `UnifiedGraphProjection` for graph views |
| S5 | Protocol: `LensDefineMsg`, `LensSetMsg`, `LensFieldsMsg`, `LensListMsg` |

**Shared Infrastructure:** `LensSpec` (exists), `ModulationSpec` (exists), `builtinLensSpecs()` (exist), `UnifiedGraphProjection` (exists), protocol messages (exist)

---

### Path T: Cortex / LLM Synthesis API (NEW)
**Outcome:** Applications can use `LLMCortex` for derivation-aware natural language synthesis

| Milestone | Description |
|-----------|-------------|
| T1 | Public `LLMCortex`: `synthesize()`, `synthesizeStream()` |
| T2 | Public `PromptBuilder` interface for custom prompt composition |
| T3 | `CortexSynthesizeRequest`: stimulus, context (episodic/semantic/working), derivations, tools, tier |
| T4 | `ChatStreamEvent` types: text-delta, tool-call, tool-result, finish, error |
| T5 | Integration with `ModelRunner` (provider routing, budget, snapshot) |

**Shared Infrastructure:** `LLMCortex` (exists), `PromptBuilder` (exists), `ModelRunner` (exists), `ChatStreamEvent` (exists), `CortexSynthesizeRequest` (exists)

---

### Path U: Replay / Determinism API (NEW)
**Outcome:** Applications can replay event logs for debugging, testing, and audit

| Milestone | Description |
|-----------|-------------|
| U1 | Public `replayProposalStream(events)` → `ProposalReplayState` (admissions, rejections, revision, schema versions) |
| U2 | Public `staleAdmissions(events, committedRevision)` — staleness check |
| U3 | Schema version enforcement: `PROPOSAL_SCHEMA_VERSION` mismatch throws |
| U4 | Integration with `RuleTableStore.fromEvents()` for table reconstruction |
| U5 | CLI: `senars replay --log <file>` |

**Shared Infrastructure:** `replayProposalStream` (exists), `staleAdmissions` (exists), `ProposalReplayState` (exists), `ProposalReplayError` (exists), `RuleTableStore` (exists)

---

## 2. Shared Infrastructure Map (Critical Paths)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         SHARED INFRASTRUCTURE LAYER                          │
│  (Already exists — paths compose these, don't rebuild)                       │
├─────────────────────────────────────────────────────────────────────────────┤
│  RuntimeInstance          │ Gates, ThreadScope, CycleTrace, MeasurementPort │
│  NARIO / NARExecution     │ Input, run, query, event bus, drives, RLFP      │
│  EpisodicMemory           │ JSONL storage, consolidation                    │
│  ToolManager              │ Registration, execution, discovery              │
│  LMService / Registry     │ Model routing, streaming, providers             │
│  ProfileArtifact          │ Device, agent, logic, coprocessor, auditor      │
│  SchemaInductor / Mining  │ Learning consolidation, contrastive seeding     │
│  SystemOne / Manifold     │ Embedding cache, reward head, rule adapter      │
│  EventBus                 │ Structured events, correlation IDs              │
│  CapabilityOntology       │ Tool/rule/skill registry, provenance, sandbox   │
│  CapabilitySpace          │ Sandboxed execution, approval, policy, history  │
│  GovernanceResolver       │ Proposal routing, risk verdict, adaptation ledger│
│  FederationToolsContext   │ .sbook export/import, cosign, repertoire        │
│  Repertoire / BookBuilder │ Artifact admission, status, serialization       │
│  ProposalLifecycle        │ Validation, approval, cosignature, commit       │
│  MCP Server               │ stdio/SSE/HTTP, 34 tools, 2 resources, 5 prompts│
│  HTTP/UI Server           │ Static serving, WS upgrades, `/ws`, `/cognitive-stream` |
│  WS Server                │ ConnectionManager, AuthManager, agent binding   │
│  Protocol Schemas         │ ChatMessage, ReasoningSubmit/Ask/Step/Run, Sync │
│  @senars/metrics          │ Metrics collection, handleMetricsRequest        │
│  @senars/otel             │ withSpan, tracing (used in builder)             │
│  NARBuilder               │ Fluent assembly, fromProfile(), WiredNAR        │
│  Self/ReasoningAboutReasoning │ Meta-cognitive monitor, self-analyzer     │
│  CognitiveController      │ Strategy registry, attention, derivation        │
│  DialogueCapture          │ Exchange capture, reaction binding, lessons     │
│  SchemaInductor           │ AIKR-bounded chain induction (LM + symbolic)    │
│  DomainLearners           │ Reflex, Scheduler, Preference, Config, Patch    │
│  14 Games                 │ Arithmetic, Bandit, Catch, Conversation, etc.   │
│  Sensors / Rewards        │ 8 sensors, 8 reward functions, composeReward    │
│  ScenarioGenerator        │ 6 profiles, HiddenModelOracle                   │
│  CognitiveTreadmill       │ Rate control, burst, stress metrics, overload   │
│  ArchitectureDriver       │ Stress → self-beliefs → proposals               │
│  15 Verification Laws     │ Deduction, induction, revision, negation, etc.  │
│  Economy / FocusBag       │ VoI, aging, overlays, drives, scheduler         │
│  LensSpec / Modulation    │ Visualization AST, 4 builtin lenses             │
│  LLMCortex                │ Derivation-aware NL synthesis                   │
│  ProposalReplay           │ Event log → state reconstruction (deterministic)│
└─────────────────────────────────────────────────────────────────────────────┘
```

### Critical Path 1: **Application API Foundation** (A → D → E)
```
A1 (ClientInterface) → A2 (NARClient) → A3 (ClientEvents)
                                    ↓
                              D1–D5 (ChatAdapter + ToolCalling)
                                    ↓
                              E5–E7 (Unified @senars/server + REST + OpenAPI)
```
**Why:** Every other path needs a stable interface. Server (E) composes Client (A) + Chat (D) + Tenants (C).

### Critical Path 2: **State + Persistence** (B → J)
```
B1 (CognitiveState schema) → B2 (Serializer) → B3 (Incremental) → B4 (Integration)
                                    ↓
                              J1–J5 (Migration Tooling)
```
**Why:** Persistence (B) enables migration (J); both needed for production deployments.

### Critical Path 3: **Deployment + Observability** (G → H)
```
G1–G5 (Build targets) → H1–H5 (Metrics/Health/OTel/Logs)
```
**Why:** Deployable artifacts need observability; observability needs deployable endpoints.

### Critical Path 4: **Multi-Tenant Server** (C → E)
```
C1–C5 (TenantManager) → E6 (Tenancy middleware on unified server)
```
**Why:** Server (E) without tenancy (C) is single-tenant only.

### Critical Path 5: **Capability Ecosystem** (K → L)
```
K1–K5 (Capability packages + marketplace) → L4–L5 (Federation sync of capabilities)
```
**Why:** Capability ontology (exists) + federation (exists) = distributed capability sharing.

### Critical Path 6: **Learning Flywheel** (M → N → O)
```
M1–M5 (Dialogue Flywheel API) → N1–N5 (Schema Induction API) → O1–O5 (Game/Env API)
```
**Why:** Dialogue → lessons → schemas → capabilities → games for evaluation — full self-improvement loop exposed.

### Critical Path 7: **Verification + Determinism** (Q → U → T)
```
Q1–Q5 (Verification Laws API) → U1–U5 (Replay API) → T1–T5 (Cortex API)
```
**Why:** Verify → replay → synthesize — trustable cognitive pipeline for applications.

---

## 3. Dependency Matrix (Path × Shared Component)

| Component                    | A | B | C | D | E | F | G | H | I | J | K | L | M | N | O | P | Q | R | S | T | U |
|------------------------------|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| RuntimeInstance              |   |   | ● |   | ● |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |   |
| NARIO/NARExecution           | ● | ● |   | ● |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |
| EpisodicMemory               |   | ● |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |
| ToolManager                  |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |
| LMService/Registry           |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   | ● |   |
| ProfileArtifact              |   |   | ● |   | ● |   | ● |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |
| SchemaInductor/Mining        |   | ● |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |
| EventBus                     | ● |   |   | ● | ● |   |   | ● |   |   |   |   | ● |   |   |   |   |   |   |   |   |
| MeasurementPort              |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |
| CycleTrace                   |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |
| CapabilityOntology           |   | ● |   | ● |   |   |   |   |   |   | ● | ● | ● | ● |   |   |   |   |   |   |   |
| CapabilitySpace              |   |   |   | ● |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |
| GovernanceResolver           |   |   | ● |   |   |   |   |   |   |   | ● | ● |   | ● |   |   |   |   |   |   |   |
| FederationToolsContext       |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |
| Repertoire/BookBuilder       |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |
| ProposalLifecycle            |   |   |   |   |   |   |   |   |   |   |   | ● |   | ● |   |   |   |   |   |   |   |
| MCP Server                   |   |   |   |   | ● |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |
| HTTP/UI Server               |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |
| WS Server                    |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |
| Protocol Schemas             |   |   |   | ● | ● | ● |   |   |   |   |   |   |   |   |   |   |   |   | ● | ● |   |
| @senars/metrics              |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |
| @senars/otel                 |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |
| NARBuilder                   | ● |   | ● |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |
| Self/ReasoningAboutReasoning |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |
| CognitiveController          |   |   |   | ● |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |
| DialogueCapture              |   |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |   |
| SchemaInductor               |   |   |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |
| DomainLearners               |   |   |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |   |
| 14 Games                     |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |
| Sensors / Rewards            |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |   |   |   |
| ScenarioGenerator            |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |   |   |
| CognitiveTreadmill           |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |   |   |
| 15 Verification Laws         |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |   |
| Economy / FocusBag           |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |   |
| LensSpec / Modulation        |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● |   |   |
| LLMCortex                    |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● |   |
| ProposalReplay               |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   |   | ● |

---

## 4. Prioritization Framework (For Later Decision)

Score each path 1–5 on dimensions (same as TODO27 §0):

| Dimension | Weight | Guide |
|-----------|--------|-------|
| **Application Unblock** | 30% | 5=unblocks real app deployments, 3=improves DX, 1=internal only |
| **Revenue/Adoption Proxy** | 25% | 5=directly enables paying use case, 3=enables eval, 1=speculative |
| **Effort** | 20% | 5=<2 weeks, 3=2–8 weeks, 1=>2 months (inverse) |
| **Risk** | 15% | 5=zero regression, 3=localized, 1=core/invasive |
| **Compound Value** | 10% | 5=enables 3+ other paths, 3=enables 1, 1=standalone |

**Priority = Σ(dimension × weight)** → Rank descending.

### Preliminary Scoring (Rough — Refine When Choosing)

| Path | Unblock | Revenue | Effort | Risk | Compound | Est. Score | Critical Path |
|------|---------|---------|--------|------|----------|------------|---------------|
| **A: @senars/client** | 5 | 5 | 4 | 5 | 5 | **4.85** | CP1 root |
| **D: Chat + Tools** | 5 | 5 | 3 | 4 | 4 | **4.45** | CP1 |
| **E: Unified Server** | 4 | 4 | 3 | 3 | 5 | **3.95** | CP1 + CP4 |
| **B: Full Persistence** | 4 | 4 | 3 | 3 | 4 | **3.80** | CP2 root |
| **M: Dialogue Flywheel** | 4 | 4 | 3 | 4 | 4 | **3.80** | CP6 |
| **N: Schema Induction** | 4 | 4 | 3 | 3 | 4 | **3.80** | CP6 |
| **H: Observability** | 3 | 3 | 4 | 5 | 4 | **3.65** | CP3 |
| **F: Programmable LM** | 3 | 4 | 4 | 4 | 3 | **3.60** | — |
| **C: Multi-Tenant** | 4 | 3 | 3 | 3 | 4 | **3.55** | CP4 |
| **K: Capability Marketplace** | 3 | 4 | 2 | 3 | 5 | **3.50** | CP5 |
| **O: Game/Env API** | 3 | 3 | 3 | 4 | 4 | **3.35** | CP6 |
| **L: Federation Sync** | 3 | 3 | 3 | 3 | 4 | **3.20** | CP5 |
| **T: Cortex API** | 3 | 4 | 3 | 4 | 3 | **3.35** | CP7 |
| **Q: Verification API** | 2 | 3 | 3 | 5 | 4 | **3.15** | CP7 |
| **R: Economy/Scheduler** | 2 | 3 | 3 | 4 | 3 | **2.95** | — |
| **G: Deployment** | 3 | 3 | 3 | 3 | 3 | **3.00** | CP3 |
| **P: Imagination API** | 2 | 2 | 3 | 4 | 3 | **2.65** | — |
| **I: Config Schema** | 2 | 2 | 5 | 5 | 2 | **2.95** | — |
| **S: Lens API** | 2 | 2 | 4 | 5 | 2 | **2.85** | — |
| **U: Replay API** | 2 | 2 | 3 | 4 | 3 | **2.65** | CP7 |
| **J: Migration** | 2 | 2 | 3 | 4 | 3 | **2.65** | CP2 |

---

## 5. Recommended First Slice (If Starting Fresh)

**Minimal viable "real app" stack (updated with existing infrastructure):**

1. **A1–A3** — `@senars/client` with typed interface + events (~2 weeks)
2. **D1–D3** — ChatAdapter + basic tool calling (~2 weeks, builds on A) — **leverage existing `ChatMessage` protocol + `CapabilityOntology`**
3. **B1–B2** — CognitiveState schema + serializer (~1 week, independent)
4. **H1–H2** — Prometheus `/metrics` on HTTP + `/health` + `/ready` (~1 week, independent) — **leverage `@senars/metrics` + existing `handleMetricsRequest`**
5. **G2** — Dockerfile (~0.5 weeks, independent)
6. **E5** — Unify existing HTTP/WS/MCP into single `@senars/server` with REST + OpenAPI (~1.5 weeks) — **leverage existing servers**

**Total: ~8 weeks for deployable, observable, typed client + chat API + unified server.**

Then iterate: add tenancy (C), full persistence (B3–B5), WASM (G1), migration (J), capability marketplace (K), federation sync (L), dialogue flywheel (M), schema induction (N), game/env (O), cortex (T), verification (Q).

---

## 6. Non-Goals (Explicitly Out of Scope)

- **MeTTa/Narsese compiler as a service** — separate product
- **Visual IDE / no-code builder** — separate product
- **Hosted SaaS control plane** — separate product
- **New reasoning algorithms** — core is stable; this is packaging
- **Backwards compatibility for old TODO checkpoints** — no users yet

---

## 7. Decision Log (To Fill When Prioritizing)

| Date | Decision | Paths Affected | Rationale |
|------|----------|----------------|-----------|
| — | — | — | — |

---

## 8. Quick-Start Commands (When Ready)

```bash
# After Path A + D + B + H + G2 + E5:
pnpm add @senars/client
# In app:
import { createClient } from '@senars/client'
const client = await createClient({ profile: 'agent' })
for await (const chunk of client.chat([{ role: 'user', content: 'Hello' }])) {
  process.stdout.write(chunk.delta.content)
}
await client.save('./checkpoint.json')
```

```bash
# Server (Path E):
npx @senars/server --config ./server.yaml
# → HTTP :3000 (REST + /metrics + /health), WS :3001 (/ws + /cognitive-stream), MCP :3002
```

```bash
# Deploy (Path G):
docker run -p 3000:3000 -p 3001:3001 -p 9090:9090 ghcr.io/senars/server:latest
# or
npx @senars/wasm-runner --profile device --input 'believe (a --> b).'
```

```bash
# Federation (Path L):
senars serve mcp --transport http --port 8766 --api-key secret
# Peer: federation_import { sbook: "..." }
# Peer: federation_cosign { proposalId: "..." }
```

```bash
# Dialogue Flywheel (Path M):
client.dialogue.capture.onExchange({ correlationId, utterance, response })
client.dialogue.capture.bindReaction(turnId, 'correct', 'Actually, the answer is...')
const retrospective = await client.dialogue.retrospect(sessionId)
await client.dialogue.reconsolidate()
const probes = await client.dialogue.selectProbes({ limit: 10 })
```

```bash
# Schema Induction (Path N):
client.learning.schemaInductor.onDerivation(chain)
const schemas = await client.learning.schemaInductor.induceNow()
client.learning.registry.dispatch({ domain: 'self-scheduler', reward: 0.8, focusId: 'derivation' })
```

```bash
# Games/Env (Path O):
const game = client.games.create('bandit', { arms: 3, drift: true })
const perception = game.reset()
const action = client.reflex.propose(perception, game.legalActions())
const outcome = game.step(action)
client.reflex.learn({ perception, previousPerception, actionProposed: action, actionExecuted: action, reward: outcome.reward, terminal: outcome.done, overriddenBy: null })
```

---

**Status:** 2026-12-17 — Draft v0.3. Awaiting prioritization session. No work started.

**Survey Complete:** 76 packages, ~2,700 source files scanned (2 passes). Key findings: **21 major capability areas exist** but lack public APIs — MCP/HTTP/WS servers, CapabilityOntology + Federation, Protocol schemas, Observability packages, Dialogue Flywheel, Schema Induction, 14 Games, Imagination/Treadmill, 15 Verification Laws, Economy/Scheduler, Lens/Visualization, Cortex/LLM Synthesis, Proposal Replay. Gaps are **exclusively packaging, unification, and API stability** — not missing core infrastructure.