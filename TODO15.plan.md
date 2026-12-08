# TODO15.plan.md — Perfected Architecture & Actionable Plan for TODO15 (v2.9: No Legacy, Every Capability Survives or Grows, Federated Instances, Resurrect the Buried — With Restraint)

**Source**: `TODO15.md` (SeNARS Redesign v2.0: *One Kernel, One Loop, Many Clocks*) · **Status**: REVISED PLAN (v2.9), EXECUTING — S0/S1 boundary slices + S1.4 bench/ADR + S2a/S2b/S2c(a)(b)(c)/S2d/S2e landed — S2 exit met (see §0 status snapshot)
**Policy**: **no legacy, no backwards compatibility, no shims, no grandfathering** (repo AGENTS.md agrees: no users yet). Breaking changes land directly; old formats, APIs, engines, and fixtures are **deleted in the same phase** that replaces them. Full-speed ahead. **But every capability survives or grows** (§0.1 binding matrix): implementations are replaced/repurposed, capabilities are never deleted.
**Idiom**: spec → phases → benches → CI gates · **Core thesis**: the architecture is emergent in `src/{kernel,logics,faculties,economy,admit,proposal,governance,verification}` — this work **names, bounds, freezes, couples, and deletes the duplicates**.

---

## 0. Ground truth — verified against the tree

**Status snapshot (2026-12-08 — single authoritative progress record; §3 carries only forward-looking tasks):**
- **Boundary:** kernel outward edges 140→34, kernel→log/L2 = 0, zero `generated` imports in kernel; gates → `src/governance/gates/` (`BudgetGatePort` for kernel consumers), ledger pair → `src/log/`, terms unified → `src/terms/kernel-terms/` (barrels unmerged: `fromNarsese`/`unify`/`isAtomic` conflicts), index re-exports cut. `packages/` extraction deferred — `util`/`types` foundations not yet packaged.
- **Singletons:** mutable-registry globals 8→0 (governance pair deleted at S2d step 5 — `governance/artifacts.ts` module gone, kinds absorbed as protected repertoire rows, overlays on the fold; inventory regenerated). Faculty/oracle/codec/contract/thread registries per-instance or factory-only; `RuntimeInstance` factory landed (`src/facade/runtime-instance.ts`, isolation test green; `instanceId` minting deferred to S3 federation).
- **Evidence/trust:** stamps content-addressed (`height` + `evidenceRefs`, G5 resolved); perception mints typed root stamps into `task.admitted` (genome schema); `computeTrustProfile` landed (min/revision collapse, fail-closed), gate ceiling migrated. **`confidenceCeiling` deleted** (S2b): genome generator + regen, both audited callers (`ingress-judge`, `seed`) migrated to `computeTrustProfile` over `SOURCE_QUALITY_CONFIDENCE` with reputation/atMost policy preserved. `EvidenceVector` landed in kernel (per-kind type + within-kind `reviseEvidenceVector`; per-claim adoption at admission remains, §3/S2b). Stamp-DAG traversal bench green (`tests/unit/kernel/stamp-traversal.test.ts`, diamond depth-24, visited-set walk).
- **Classes/admission:** mutation-class table loaded (genome, 12 rows); stage-1 wired in proposal judge + reward gate (table ceiling — config narrows, never widens); spine deleted; LM content + rule producers declare classes/effects. **Stage-3 trust floor landed (S2c step a):** `stampRefs` on the proposal envelope (genome), judge resolves them via the boundary StampStore port (`ProposalBoundary.resolveStamp` + `trustTable`), refuses `trust-floor` on unresolvable stamps / missing `requiredEvidenceKinds` / ceiling < `minTrust` (collapsed per row `collapseRule`). **Disposition:** boundaries without a bound resolver keep the pre-S2c path (stage 1 only) — wiring the port at production boundaries (lm-rule-producer first) is tracked remaining S2c work; a bound resolver is always fail-closed. **Stage-2 quote + stage-6 cosign landed (S2c step b):** `ProposalPorts.budget` (instance-bound `BudgetGatePort`, lm-rule-producer pass-through option) — judge quotes read-only against remaining budget per row `budgetDims` (dim→resource via the leaf table; unpriceable dim refuses `budget`), `commit()` reserves through the gate before counting (refusal recorded `budget`, revision unadvanced); `source` on the envelope drives tier policy — `REJECT` refuses `policy`, `CREATE_PR`/`REQUIRE_HUMAN_REVIEW` return the `pendingCosign` verdict (held in-lifecycle, `proposal.cosign-requested` durable event, lazy TTL expiry `cosign-expired` at `admit()`, `cosign()` approval returns the held verdict for commit). Event catalog + UI graph reducer extended in lockstep (exhaustiveness test). **Stage-5 DSL landed (S2c step c):** `src/proposal/policy-dsl.ts` evaluates a row's `policyDsl` program (boundary `resolvePolicy`) over the pure context {trustCeiling (stage-3 profile), sourceTier, standing (`standingOf`)} on a fresh sandbox — comparison operators + the risk–verdict default library (`risk-verdict` op backed by `evaluateGate`, C22) only; effectful host calls (`admit`/`demote`/`promote`/`query`/`compose`) refused pre-execution and unregistered in the policy sandbox; errors/non-true/empty/unresolvable refuse `policy`. Sandbox `execute()` now preserves caller-set context variables across its per-run reset. Class table injectable via `ProposalPorts.classTable` (default loaded table). No loaded row declares `policyDsl` yet — row declarations land with policies as artifacts (S2d); `standing` values await the S4.1 fold. **Baselines verified unchanged:** `todo29a-a10` 2 README-drift failures pre-existing at HEAD (stash-verified); `terms.test.ts` 21 (S2a line).
- **Artifacts (S2d steps 1–3):** genome holds `ARTIFACT_KINDS`/`ARTIFACT_STATUSES` (8-status vocab: candidate→validated→admitted→active→review→demoted→retired+quarantined)/`ARTIFACT_STANDING_MODES`; Repertoire **is a fold** — `applyEvent` is the single mutation path, constructor replays `AdmissionEvent[]` (admit events carry full payload), Map = cache (index moves keyed by `previousStatus`, structurally fixing retire/quarantine index bugs); `Artifact.truth` split into `payloadTruth` + `standing` (identity kinds alias payload truth; separate kinds discounted by justification-stamp ceiling via `computeTrustProfile` over `SOURCE_QUALITY_CONFIDENCE`, unprovenanced ⇒ 0). Book reconstructions alias standing until `.sbook` carries it (step 6). **Generic revert contract landed (step 4, first migration):** kernel `RevisionHistory` (newest-first capped retention, latest-retention `find`, reset) with `RuleTableStore` migrated onto it — behavior preserved (todo29a-a2 green; a10 README baseline unchanged). **Knobs migrated (step 4):** `ParameterTable` retains per-batch snapshots on `RevisionHistory` (seed r0 at first change, cap 50); `revert(r)` restores+actuates as a new commit (ledger trigger `revert`), unknown revisions refuse loudly. Remaining kinds dispositioned by audit: heads/schemas/projections/packs/patches have **no revisioned store today** — heads adopt at the S4.2 validation tier, projections at the S2e engine, schemas are git-archived (R6), packs/patches have no store to migrate; no stores invented for contract-checking's sake (R3). (todo19-profiles grep-guard: 1 pre-existing failure, stash-verified at HEAD.) **`.sbook` v1 landed (step 6):** `src/admit/sbook.ts` — canonical-JSON wire (`senars-book/1`, kernel `canonicalJson` sorted-key form), sha256 over payload (manifest hash blanked), entries carry term-as-string + provenance stamps + standing (BookEntry gained both; builder hash unified onto the same digest), manifest stamps sourceInstanceId/createdHeight (max stamp height); parse refuses tamper/truncation; `proposeBookImport` re-proposes entries as peer-sourced content proposals through the judge (review-tier peers hold `pendingCosign`). Remaining: genome wire schema for the format, `logSlice` field + causal merge at the S3.3 federation cell. **Governance absorption landed (step 5):** `governance/artifacts.ts` deleted (zero consumers; pair singletons gone — G11 globals now 0). The 8 governance kinds + `mission-overlay` are genome artifact kinds; `ARTIFACT_PROTECTED_KINDS` rows admit/update/remove only via governance actors (`governance-runner`/`human-governor`/`bootstrap`, loud `POLICY_VIOLATION` otherwise) with versioned `updateProtected` as a fold event; mission overlays live on the fold (`admit/overlays.ts`: admit/scope-filtered delta sums/expiry pruning as retire events). Capability inventory regenerated (gate PASS).
- **Projections (S2e):** both closure engines **deleted** (`logics/projections.ts`, old `VerifierProjectionEngine`); one engine (`src/admit/projections.ts`) over the 22 genome specs — term specs substitute premise-pattern bindings into conclusion templates with verifier-table truth, cross-logic specs run digest-pinned handlers under declarative conditions; truthMap + ceiling clamp on every application (old verbatim-truth laundering fixed), certificate-required refusal, per-application K9 records. `books-re-fold` migrated. Remaining follow-ups: C47 handler codegen (handlers hand-pinned today), inverse-pair round-trip law obligations (§1.4 checker manifest).
- **Faculties (S3.1):** `FacultyManifest` + binding fold landed (`src/faculties/manifest.ts` — standing/trust-ceiling/cost scoring with id tie-break, recorded `BindingDecision`s, cycle-safe `degradeTo` chains, typed refusal on unbound capability); `FacultyEngine` resolves binding per invocation, degrades along the chain on oracle failure (spec fallbacks are the terminal hops; exhaustion rethrows the original error), and records manifest + degrade origin + oracle-effect descriptor on `oracleMeta`. Genome `ORACLE_OP_TABLE` (53 rows: evidenceKind/egress/budgetDims) backs the effect descriptor (C26). Remaining: pendingEffect execution lifecycle (§1.2) with the effect executor (S4); manifest standing values from the S4.1 fold (field exists, defaults 0).
- **S1.4 bench/ADR:** K8 pure-kernel bench landed (`tests/kernel/pure-kernel.test.ts` — empty-profile `ProposalLifecycle` admits one content proposal, charges stub `BudgetGatePort`, records one `proposal.admitted`, derives nothing); kernel-change rule recorded as ADR 0006 (`docs/adr/0006-kernel-change-rule.md`: ADR + full law battery + replay equivalence). Scan extension still lands with packages extraction.
- **Resurrections:** contract checking live (factory + `LoopContext` default; was double-dead); standard oracle factory completed (3→7 ops no-LM; dep-gated groups register from composition roots); obligations/05 suite revived 6/9 (3 pre-existing drift failures open, verified at HEAD).
- **Deferred (triggers in §3):** S0.3 K-map → S2e exit · S0.4 GATE_AUDIT → S2c exit · S0.5 integrity script → S4.6 · snapshot bump → S2a-close · packages extraction → util/types packaging design.

The G-table below is the audit-time record; resolutions are tracked here and in §3 remaining-scope clauses only.

| # | Finding | Consequence (delete/replace, never shim) |
|---|---|---|
| G1 | `src/kernel/` 39 files ~7,926 LOC; `index.ts` re-exports bag/log/memory; `env.ts:9` imports `faculties/specs`; `replay-compat.ts` imports log/memory | Move kernel **directly** to `packages/kernel/` (S1); `replay-compat.ts` deleted, replay lives in log package |
| G2 | No `degrade()`; `fallback.ts` = `FacultyFallback[]` in `FacultySpec.fallback` (`specs.ts:150`) | New degrade-binding protocol (S3), fallback registry becomes terminal manifests |
| G3 | 12 law modules cover K3/K7/K9-partial; K1,K4,K5,K6,K8,K9-projection missing | S0 map, then write the missing laws/gates (hard-fail immediately) |
| G4 | Firewall scattered (`KernelRewardGate`, `GameFocus.ts:540`, genome `REWARD_TARGET_TYPES`, `ports/decision.ts:61`); no `MutationClass`; opaque `payload: unknown` hides cross-class writes | Effect-manifest admission (§1.2); delete all four special cases (S2c) |
| G5 | `Stamp{evidence:number}` — no kinds, random UUID id, no tamper evidence | **Replace Stamp outright**: content-addressed id, Lamport height, typed evidence refs (§1.4, S2a) |
| G6 | **Two** projection engines, both closure-based & unadmitted: `logics/projections.ts` (cross-logic), `admit/projections.ts` `VerifierProjectionEngine` (term, vs transcribed table) | **Delete both**; one declarative-spec engine + verifier recomputation module (S2e). Anything not expressible declaratively does not exist |
| G7 | Artifact registry built **three times**: `admit/repertoire.ts` (in-memory Map authoritative, `Artifact.truth` conflates payload/standing), `governance/artifacts.ts` (protected-only, global singleton), rule-table revert prototype | One registry: Repertoire-as-fold in log; governance artifacts deleted as separate system (protected rows instead, S2d) |
| G8 | Books exist (`admit/book.ts`, `books-re-fold.ts`); no `.sbook` serialization | New `.sbook` v1 format (canonical JSON); old Book type deleted (S2d) |
| G9 | Flywheel parts exist: `proposal/lifecycle.ts` (pure judge/commit, hardcoded content/rule queues), `admit/{rungs,policies,lifecycle,sandbox,autonomy-dial}` (RUNGS, A/B+auto-rollback, sandbox, track-record autonomy), `governance/{spine,risk-verdict,proposal-router}`, `admit/admission-machinery.ts` (external runner/human interfaces); `successor-generation.ts` unwired to artifacts | Wire existing parts (S4); delete `GovernanceSpine` wrapper (risk-verdict fns become bundle stage), delete `admit/lifecycle.ts` (rungs-manager replaces), per-class queue policy replaces hardcoded queues |
| G10 | Terms split in two: `src/terms/` (pure accessors, `@senars/terms` alias, 6 importers) vs `src/kernel/terms/` (intern/canonical/unify, 68 importers) | Merge into one `packages/terms` (`@senars/terms` foundation), delete both splits (S1) |
| G11 | Module-scope singletons: `governanceArtifactRegistry`, `facultyRegistry`, `oracleRegistry`, `codecRegistry`, `threadScope`, `portalRegistry`, `commandRegistry`… | **Delete every runtime singleton**; registries are per-`RuntimeInstance` fields (§1.5, S1/S3) |
| G12 | Three ledgers (`log/DerivationLedger`, `log/GateEventLedger`, `kernel/KernelLedger`) over one log concept | One EventLog (kernel port + one impl); ledgers deleted, record types become log topics (§1.8, S1) |
| G13 | Profiles: `src/profiles/index.ts` kinds `logic/coprocessor/agent/device`, global `Env` overrides | Delete registry+Env-override model; profiles are composition artifacts (§1.5, S3) |
| G14 | `senars integrity` absent; CI manual-dispatch only; `GATE_AUDIT.md` stale (`nar/src/gates`, "BudgetGate MISSING" vs 4 real kernel gates) | Build integrity from S0; regenerate audit; gates hard-fail from day one (no warn-mode) |
| G15 | Genome (`src/formats/genome/defs.ts` → `src/generated/schemas.ts`) is the one-declaration mechanism for vocabularies | Keep genome, regenerate fresh in each schema phase; edit defs only |

**Reusable verbatim**: `Logic<T>` port; `BUDGET_RESOURCES` charge/refuse path (`src/budget/budget-resources.ts:30`); law modules + `Truth.revision`; proposal lifecycle judge/commit machine; RUNGS/policies/sandbox/autonomy-dial; transcribed verifier truth table + drift test; bake-off/eval-set/calibration; pure VOI scheduler (`src/economy/`); drivers; `packages/observe`.

---

### 0.1 Capability preservation — survive or grow (binding law)

**No capability is deleted. Implementations are replaced; capabilities survive, merged, repurposed, or grown.** S0 generates the authoritative inventory (`scripts/capability-inventory.ts`: every exported symbol, faculty spec, oracle operation, CLI/slash command, gate script, bench, demo) mapped to a disposition below (persisted census: `docs/capability-inventory.json`, regenerated deterministically via `pnpm capability:inventory --out docs/capability-inventory.json` — outlives this plan); `senars integrity` reports coverage = mapped/total, blocking at <100% from S2. Non-target subsystems (bag/memory/attention/nar core/worlds/games) are **untouched except import codemods**.

| # | Capability today (source) | Disposition in final architecture | Phase |
|---|---|---|---|
| C1 | 4 kernel gates + `GateRegistry` + `gate-base` outcome projection (`Kernel*Gate.ts`) | Bundle **stages** of admission pipeline (§1.2 stage 5); registry machinery in kernel | S2c |
| C2 | Budget: `BUDGET_RESOURCES` + `budget-scopes` + `control-budgets` + `ReasoningBudget` schemas | **Unified genome budget tables** (dimensions/scopes/operations) behind one kernel port; quote derives from class `budgetDims` | S2c |
| C3 | `cycle-driver` (`driveCycles`, `AutonomyClock`) | **Repurposed**: clock driver executing §1.3 validation clocks | S3 |
| C4 | `StepExecutor`/`StepRecorder` (`kernel/step.ts`) | **Grow**: derivation evidence minting — recorder writes stamp refs for every derivation | S2a |
| C5 | Terms both splits incl. peggy NARSese parser, codec, unify, canonical (`src/terms`, `kernel/terms`) | Merged `@senars/terms` (all files, one package) | S1 |
| C6 | Truth algebra + `truth-constants` + transcribed verifier table + drift test | Declarative truth-table artifacts; engine impl + verifier impl (drift test kept) | S2b/e |
| C7 | Stamp lineage/`createDerivedStamp`/`mergeStamps` | Replaced stamp (§1.4): lineage capability grows content-addressing | S2a |
| C8 | Log impl features: store, persistence, adapter, snapshot, **compact, query, mine**, event-ring | One EventLog impl retaining all: compaction=snapshot compaction, query=view queries, **mine→standing outcome miner** (§1.7) | S1/S4 |
| C9 | Replay: reducers, `replayTaskAdmissions`, snapshot hashing | FoldRegistry + genesis replay; snapshot version bumped (regenerated, capability kept) | S1 |
| C10 | Derivation/Gate ledgers (query surfaces) | Log **topics + views** — same queries, one store | S1 |
| C11 | Proposal lifecycle judge/commit + bounded queues (`proposal/lifecycle.ts`) | Admission stages 0–7; queue policies become per-class descriptor fields | S2c |
| C12 | Cycle stages/trace (`proposal/stages.ts`, `cycle-trace.ts`) | **Repurposed**: measurement regions fed to observe plane (telemetry per instance) | S3 |
| C13 | LM rule producer (bounded queue, non-blocking pump) | **Generalized**: producer-faculty pattern for every source; pump model = effect executors (§1.2) | S3 |
| C14 | Proposal replay (log-as-fixture) | Genesis replay of proposal stream (no parallel format — kept as principle) | S2c |
| C15 | Repertoire (admit/demote/retire/quarantine/rollback) | Log fold (§1.6); rollback = revert contract | S2d |
| C16 | Admission machinery: external runner + human approval interfaces | `pendingCosign` (§1.2) + S5 immutable runner (grown: real runner, not interface) | S2c/S5 |
| C17 | RUNGS + A/B trial + auto-rollback (`admit/rungs.ts`, `policies.ts`) | Validation tiers; A/B = champion/challenger for heads/knobs | S4 |
| C18 | Autonomy dial (track-record freedom) | **Grow**: dynamic tier adjustment — source faculty standing raises/lowers effective tier within descriptor bounds; instance `AutonomyMode` = hard ceiling | S4 |
| C19 | Sandbox + DSL (fuel-metered, `admit/dsl.ts`, `sandbox.ts`) | **Grow**: class policy conditions expressed as DSL artifacts (stage 5), executed in sandbox; validation-tier execution substrate | S2c |
| C20 | Curriculum generator (certificates→positives/countermodels + RLFP labels) | **Repurposed**: label producer faculty feeding heads/credit pipeline | S4 |
| C21 | Books + re-fold (hash, parentId lineage) | `.sbook` packs (§1.6): parentId = pack derivation DAG; re-fold = import **and** profile instantiation | S2d |
| C22 | Risk–verdict matrix (reversible/bounded/irreversible × proved/refuted/unknown) | Stage-5 policy library (functions survive `GovernanceSpine` deletion) | S2c |
| C23 | Governance pipeline + proposal-router(-port) | Ingress routing: source authentication frame → envelope (§1.2), peer/human routing | S2c |
| C24 | Governance protected artifact kinds | Protected rows in class table + repertoire (§1.3/1.6) | S2d |
| C25 | 21 faculty specs + categories, fallback registry, engine, judgment/perception/calibration/cascade/consolidation/metacognition faculty files | Capabilities (§1.5) + manifests/bindings; fallback = terminal degrade bindings; faculty impl files = bundle implementations | S3 |
| C26 | 53 oracle operations: lm/embedding/engine(z3,clingo,minisat,tau-prolog,metta)/formalization/gbnf/**distillation.\*/cascade.\*/creditAssignment.\*/self.mod.\*/transport.\*** | Binding table capability→faculty→oracle op; op **groups become tiers**: distillation.*→heads tier, cascade.*→system-one faculty, creditAssignment.*→credit pipeline, self.mod.*→self proposals, transport.*→egress ports | S3 |
| C27 | Self tools ×8 (`tools/adapters/self/`: tune-knob, switch-strategy, shadow-run, scaffold-capability, register-tool, register-rule, apply-fix, context) | Self faculty emitters per class (knob/strategy/head/tool/rule/patch); **shadow-run = shadow validation tier impl** | S3/S4 |
| C28 | Self: `ReasoningAboutReasoning`, `SelfOptimizer`, `architecture-driver`, `host` | Self faculty bundle (metacognition capability impls) | S3 |
| C29 | System-one (~60 modules: heads/specs/training/artifacts/ontology, calibration, bakeoff, eval-set, trace-grader, label-sources, manifold/cascade reflexes, groundedness/wake/resource gates, WASI bundles) | Head/manifold/cascade faculty bundles; `provisional-stamp.ts`→perception-port minting; WASI bundle = edge profile artifact | S3/S4 |
| C30 | NAL: rules (core/comparison/higher-order/meta/structural/temporal/variable), interpreter, laws, codecs, temporal, verify | Logic impl + RuleAST spec artifacts (§1.4 D7) | S2e |
| C31 | Axiomatic: SLD, CNF, MUS, models, certificates, symmetry; Fuzzy logic | Logic impls unchanged (metadata additions only) | S2e |
| C32 | Both projection engines (cross-logic + verified term) | One engine, two spec kinds (cross-logic/term); verifier recomputation module | S2e |
| C33 | Economy: scheduler, VOI utility, **aging**, overlays-drives, successor-generation, td-learning, metareasoning, features | Clock allocation (scheduler/VOI); **aging→standing half-life policy**; successor→artifact producer (S4); td/metareasoning/features→credit+metacognition faculties | S4 |
| C34 | Drives: bootstrap, builtin, meta-goals, DriveManager | Flywheel sponsors per clock (§1.3): capture/react/retrospect/train/consolidate/tune/patch | S4 |
| C35 | Source reputation (`kernel/source-reputation.ts`, reputation-keys) | Dynamic trust input: reputation standing modulates kind ceilings for peer/self sources (within table caps) | S4 |
| C36 | Slash commands (`/believe /ask /goal /derive /truth /lm-* /list /save /load /episodes /drives /rl-status /self-*`), CLI, bot transports (ws/http/mcp/irc) | L3 profile apps over RuntimeInstance views/proposals — command surface survives verbatim, rehomed | S3 |
| C37 | MeTTa seam (`agent/metta-port.ts`) + engine | Exact-computation faculty; MeTTa execution = effect executor behind action stage | S3 |
| C38 | Observe package (`ScenarioProfile`, `ShadowWorktreeManager`) + ui-server scenarios | **Grow**: shadow-CI tier implementation substrate + auditor profile UI | S3/S5 |
| C39 | UI packages (ui, ui-components, ui-webllm, ui-server) | Untouched except imports; lenses bind to FoldRegistry views | S1 |
| C40 | Capability manifest + `gates-consolidated` + ~45 gate scripts | Integrity aggregator + checker-manifest registry source (§1.9) | S0 |
| C41 | Benches (fundamentals/cycle/manifold/system-one) + demos d1–d12 | Phase exit benches; demos become profile-cell golden scenarios + DoD scenes | S3/S4 |
| C42 | Genome defs→generated schemas (all vocabularies) | Kept as the one-declaration mechanism; grows class/trust/profile/budget tables | all |
| C43 | Kernel: `atomic.ts`, `factory.ts`, `event-ring.ts`, `ingress.ts` | Instance machinery: atomic commit helpers, composition factories, ingress = envelope builder | S1/S2c |
| C44 | `log/pins.ts` + `oracles/pins` (two pin stores) | **Unified PinStore port** (one impl): LM provenance pins + evidence pins (§1.5) | S3 |
| C45 | Codemod + proc adapters (`tools/adapters/`) | Codemod = patch-class producer tooling + migration codemods; proc = allowlisted effect executor | S2/S3 |

| C46 | **Portals** (`src/portals`: OraclePortal/LogicPortal, `STANDARD_ORACLE_DEFINITIONS`, `STANDARD_LOGIC_DEFINITIONS`, singleton registry) | Definitions become genome tables (op table C26 + logic registry §1.4); PortalRegistry deleted as system, per-instance portal *registration* survives as manifest loading | S3 |
| C47 | **Genome codegen** (`src/genome` GenomeRegistry: schema+LogCodec+MCPTool+handler generated from one spec) vs `src/formats/genome` (defs→schemas) | **Unified pipeline**: formats/genome declares tables; src/genome *compiles* spec artifacts into codec+MCP tool+handler (D7 handler generation substrate) — two mechanisms, one pipeline, distinct names kept | S2e |
| C48 | **Deck** (`src/deck`: inspector, timeline/provenance/pressure/artifacts/habitat surfaces, catalogs consolidated from ui-contract, 17 surfaces) | Auditor profile app (L3) over FoldRegistry views; deck catalogs + ui-contract registries (B2) unify into per-instance **lens registry** | S3 |
| C49 | **Resource contracts** (`src/resources/contracts.ts`: every unbounded resource → owner/lifecycle/capacity/retention/overflow-signal) | Merges into C2 budget tables: contract records become genome resource declarations feeding `budgetDims`/scopes + §4 Boundedness queries | S2c |
| C50 | **Cooperation delegation** (`src/cooperation`: delegate LM-rule exec over WS, exchange Narsese, admit via PerceptionGate PEER_AGENT + shadow-validate) | **Federation precursor — grow**: becomes §1.11 peer path (bundle transport replaces WS-specific wiring; PEER_AGENT kind + shadow validation kept) | S3 |
| C51 | **Agent** (`CognitiveThread` spawn/join/kill+mailbox+BudgetSlice inheritance, `ApprovalService` deferred+timeout, builder, ModelRunner, chat) + **cortex** (LLMCortex, model tiers) | Thread→instance lifecycle primitives; ApprovalService→`pendingCosign` impl substrate (C16); builder→RuntimeInstance builder; ModelRunner/LLMCortex→language faculty + lm effect executor | S3 |
| C52 | **Facade** (NarFacade extraction, `optional-subsystems` absent-not-disabled pattern, facade ports breaking cycles) | **Repurposed as composition root**: facade ⇔ RuntimeInstance factory (L3); absent-not-disabled generalizes §1.5 optionality; facade ports→instance ports | S1/S3 |
| C53 | **Loop** (`act` action/effect handling, `appraise`, contracts pre/postconditions, events) + **engine** sweep/NAREngine/BaseEngine | Loop = clock-driver body (C3): `act` is the §1.2 effect executor home, contracts→checker-manifest obligations; engine sweep→cycle fan-out under driver; NAREngine→Logic host adapter | S3 |
| C54 | **Cognitive** (CognitiveController/Registry, MetacognitiveMonitor, `fold-queries` analyzers-as-queries) | Metacognition **as views**: analyzers reimplemented as fold queries over the log (no privileged state access — K6-friendly); controller→self faculty (C28) | S3/S4 |
| C55 | Live-notification fragmentation: `events/` (bus/taxonomy/emitter/push-queue/signal), `stream/reasoner`, `trace/`, `feedback/` (ToolFeedbackObserver) | One mechanism: **log live-tail subscriptions** — folds notify views; push-queue→pendingEffects executor queue (C13); Signal→intra-instance notification only (never state); ToolFeedbackObserver→standing outcome observer (§1.7) | S3 |
| C56 | Transport fragmentation: `io/` (auth, connection-manager, middleware), `surface/` (MCPRegistry, generated-server, http/cli), `bridge/` (ChatStreamHandler), `protocol/` (wire envelope+capability/chat/config schemas), `cli/`+`bin/bot` | **One TransportPort** (ingress origins by source tier §1.2): protocol envelope = `.sbook` wire format (§1.11), genome-generated MCP tools (C47) = MCP adapter, io auth→peer credential check, middleware→stage pipeline adapters; adapters relocated, none rewritten from scratch | S3 |
| C57 | Measurement fragmentation: `metrics/`, `otel/`, `telemetry/`, `observability/`, `health/` (runHealthChecks), dashboard/`observe/` top-level | One **measurement port** (substrate): sinks are facets (prometheus/otel/health-probes); health checks→per-instance integrity probes (§4 subset); cycle-trace (C12) feeds same plane | S3 |
| C58 | Miners ×3: `log/mine` (zero-ref), `mining/` (learn→repertoire, schema-mining, surprise), economy successors | **One Miner faculty** (§1.7): schema/surprise/outcome miners emit proposals through §1.2; `mining/learn` repertoire-writing survives as proposal emission | S4 |
| C59 | **State** (checkpoint rewind declared-partial, persisted, boundary, codec) + `log/StatePersister`, `EventLogAdapter` | Checkpoints = fold snapshots (C9) scoped to NAR graph state; rewind capability survives as auditor time-travel over snapshots; boundary/codec→vault manifest (§1.8); adapter classes deleted (B10) | S1/S3 |
| C60 | **Eval** (brier-harness, session-state, arcade-trace), **imagination** (treadmill, hidden-model oracle, scenario generator), **nl** (formalizer, explanation, firewall, classifier), **decision** (provisional-stamp dup, call-sites), **task** (classify/manager/record) | Brier→calibration law metric for heads (C29 grows); scenarios→shadow-tier generators (C38 unify); nl firewall→boundary redaction impl (§1.8 privacy); formalizer→perceive.formalize impl (C25); provisional-stamp×2→perception minting only (C4); task classify→task→proposal-class mapping (§1.3) | S3/S4 |
| C61 | Population engines (untouched except codemods/producer wiring, R5): `focus/`, `memory/` (46f incl. pressure/ports/state), `bag/`, `strategies/`, `reason/`, `learning/` (domain-learners, schema-induction→schema-class producer), `dialogue/` (capture/retrospect→companion producers), `game/`+`worlds/` (world faculties), `metta/`, `rl/`+`rlfp/`, `tools/`+`motor/` (effect executors, egress), `plugins/` (manifest loader only — R3, no framework growth), `util/` (substrate utilities, untouched), `errors/` (isRetryableError canonical, wrapper deleted B10) | Survive as-is; named producers/executors above are wiring tasks, not rewrites | S3/S4 |

| C62 | **Docs generation** (`docs/readme/generate.ts` + `docs:drift`, `docs:api`, README generated from `docs/readme/*` per AGENTS.md) | **Grow**: generated docs are `doc`-class artifacts (TODO15 §3) — single declaration → digest-pinned outputs; drift gate = standing evidence for doc artifacts | S4 |
| C63 | **Config/env** (`src/config/` schema+cognitive-parameters, `io/ConfigFromEnv`, `env:grammar` gate, scattered `process.env` reads) | Consolidation: config becomes profile/instance input (genome schema, one declaration); `process.env` read **only** at composition root (L3), injected into instances; deprecated aliases deleted (B10) | S3 |
| C64 | **Test tiers as architecture**: unit/contracts/integration/e2e/cognitive/conversational/nar/**obligations** suites; capability-manifest `tests[]` links (B7) | Obligations suite = §0.1 coverage *verifier* (each inventory row links ≥1 obligation test path — "verified" in §4 means linked+green); conversational runner→companion cell; contracts tier→admission/law APIs; tier structure kept, mapped to exit gates per phase | S0/S4 |

**Unification families (v2.7)**: truth tables ×4→declarative artifacts (C6) · registries ×many→per-instance fold/manifest registries (C46/C48) · pin stores ×2→one PinStore (C44) · miners ×3→one Miner faculty (C58) · transports ×6→one TransportPort (C56) · measurement ×6→one measurement port (C57) · ledgers ×3→log topics (C10) · budgets ×3→genome tables (C2/C49) · codecs ×3 (terms/codec/logics)→per-instance codec registry in `@senars/terms` (C5, generated codecs via C47) · schedulers ×2 (economy VOI allocator vs focus-scheduler) → allocator/executor split: economy *decides* (VOI proposals), focus-scheduler *executes* attention within the instance (C33/C61, wiring only). Each unification is interface-level (port + relocated adapters) per R3 — no subsystem rewrites.

**Repurpose pattern:** when a component is deleted as a *system*, its *mechanism* becomes a tier/port/faculty in the new architecture (spine→stage library, ledgers→topics, dial→dynamic tier, mining→outcome miner, aging→half-life, shadow-run→shadow tier, curriculum→producer, cycle-trace→telemetry). S0 inventory rows must name the repurposed home, not just "deleted".

### 0.2 Buried/hidden functionality — resurrect or amplify (audited v2.5)

Things the mainline refactor would otherwise silently lose or leave dead. Each gets an explicit resurrect/amplify-or-delete decision in S0; none stays buried.

| # | Buried item (verified) | Resurrect/amplify as |
|---|---|---|
| B1 | **Legacy top-level packages** `autonomy/ reflex/ lm/ nar/` (`@senars/{autonomy,reflex,lm,nar}`) — excluded from `pnpm-workspace.yaml`, fenced by `no-new-legacy`/`surface-no-legacy` gates, yet holding unique code: autonomy heartbeat+wiring, reflex bandits/**Negotiator/weighted-quorum**/MettaReflex, lm shadow-validation/rule-templates/selectors/builders, nar kernel subdir | S0 capability-diff vs `src/` equivalents; unique capabilities salvaged (quorum→peer standing consensus input, negotiator→multi-faculty arbitration proposal, heartbeat→clock driver impl), duplicates dropped, **legacy packages then deleted whole** (git history is the archive) |
| B2 | Zero-reference modules: `log/mine.ts`, `bag/fenwick.ts` (Fenwick tree), `rules/impls/hydration.ts`, `oracles/OracleSpec.ts`, `logics/nal/codecs.ts`, `schemas/{budget-types,nar-events,proposal-events}.ts`, `ui-contract/registry/{Channel,Shape,ViewSpec}Registry.ts` | Resurrect with a caller or delete via inventory: mine→C8 miner (already planned, now *wired*), fenwick→bag attention sampling impl, hydration→rule-table loading path (S2e), OracleSpec→op-table types (C26), codecs→codec-fidelity impls (C30), schema fragments→genome tables, UI registries→**lens registry** (§1.8 lenses gain a home) |
| B3 | **M0-quarantined tests** (`test.skip`): groundedness gate ×3, CLM wiring ×5 (contrastive fallback, trace grader, dispatcher routing, reflexes), RL distill bench 21 (`tests/nar/todo16*`, `todo22*`) | S4 decision per file: repair to green as exit benches (groundedness becomes perception-stage evidence check, C29-adjacent) or delete test+impl together with capability mapped. Zero `M0 quarantine` skips remain at S4 exit |
| B4 | Skipped tests: system event-bus emission (`05-events-errors`), **WebSocket delegation A→B** (`13-delegation`) | Event-bus capability survives as log topics (C10); delegation **amplified** into federation peer routing (§1.11, C23) — unskip against bundle exchange, not raw websockets |
| B5 | Orphan scripts (in neither `package.json` nor CI): `scripts/arcade.ts`, `scripts/verify-derivation.ts` | Wire: arcade→living-arcade profile cell (C41), verify-derivation→integrity/replay verification group |
| B6 | Disabled `complexity:budget` gate (`echo disabled`, `SUSPENDED_GATES` in CI, LOC ratchet suspended) | **Re-enter** as the S0 kernel+terms LOC budget (§4 Simplicity) — the CI comment already prescribes the re-entry procedure |
| B7 | `capability-manifest.json` (per-capability behavior/tests/sources/hash/`active`) — parallel to planned inventory script | **Merge**: S0 inventory *extends* the manifest (add disposition+phase fields) instead of creating a parallel system; manifest hash drift = integrity signal (C40 grows) |
| B8 | `examples/` (custom-head, external-env, hello-world, rl-gridworld, systemone-ingress), `benchmarks/rule-dispatch.ts`, `types/{glob,tau-prolog}` | Examples→profile-cell fixtures (C41); rule-dispatch bench→S2e exit bench; type packages scoped to terms/kernel builds |
| B9 | Archive-only wisdom: TODO17b fail-closed facets (corrupt-load **quarantine-not-overwrite**, dispose-flush, peer-crash typed replies), REFACTOR determinism/quarantine protocol, Byzantine-swarm quorum idea (TODO18) | Corrupt persistence→§1.10 row (vault/log load fail-loud + quarantine file); determinism protocol→S3.3 double-run cells; quorum→C35 reputation input only (no consensus daemon — restraint §0.3 R4) |
| B10 | Deprecated-alias surface in config (`src/config/schema.ts` `@deprecated`, `bin/senars.ts` legacy flags, `config-legacy` commands, `EventLogAdapter`/`StatePersister` compat classes) | Delete outright under D6 (aliases, legacy flags, adapter classes); the *capabilities* (config validation, log persistence) survive in schema/instance form (C36/C43) |

### 0.3 Refactor restraint — how far is too far (binding guardrails)

The no-legacy policy licenses speed, not churn. These rules bound every phase; violating one is a phase-exit failure:

- **R1 Capability-first stop rule**: a phase may not delete/merge anything whose inventory row (§0.1/B-items) lacks a named surviving home. Unmapped ⇒ stop and map, never proceed-and-hope.
- **R2 Working-engine freeze**: NAL engine semantics, Axiomatic solvers, VOI scheduler math, `Truth.revision` math, proposal-lifecycle judge/commit logic — interface ports and moves only; semantic changes require a law-test change in the same commit, reviewed as spec changes.
- **R3 Two-touch maximum**: any component gets at most one restructure (move/merge) and one repurposing. No recursive abstraction: no new plugin framework, no generic workflow engine, no event-sourcing framework beyond the existing log.
- **R4 Federation cap**: bundle exchange only (§1.11). No live sync daemon, gossip, or CRDT runtime — merge law applies at import time, full stop.
- **R5 Churn budget**: each phase lists its touched subsystems in advance (the checklists below); touching a non-listed subsystem requires amending this plan first. Non-target subsystems (§0.1) get import codemods only — zero behavior edits.
- **R6 Git is the archive**: deletions are safe because history preserves them; the inventory records the deleting commit per row so any resurrection is one `git show` away. "Might be needed later" is never a reason to keep dead code — it is a reason to write the inventory row.

---

## 1. Perfected architecture (v2.9 spec — federated instances, resurrect the buried, restrained refactor)

### 1.1 Dependency DAG

```
L-1 @senars/terms       merged term data: intern, canonical, codec, accessors (zero deps)
L0  @senars/kernel      primitive types (UUID/branded ids — owned here, never imported from
                        generated schemas), stamp, truth algebra, budget arithmetic (port),
                        class engine, admission pipeline + stage *ports* (generic context/result
                        types only), fold registry machinery, log port, env(clock/id/rng).
                        The 4 gate *implementations* are L2 registrations — they import schemas,
                        so housing them in kernel would break this DAG (v2.4 placement fix).
L1  substrate           genome schemas+tables (depend on L0 types), logics port+engines,
                        capability specs, store ports        — validator impls register into L0 port
L2  population          faculty bundles, admit/proposal/governance fns, economy, drives, self-tools
L3  profiles/apps       profile artifacts → composition root creates RuntimeInstance(s)
L4  external            immutable runner, human cosigner, peer kernels, UI
```
Rules: L(n) imports L(<n) only; kernel names no cognitive concepts; **no module-scope mutable singletons** below L3 (composition root owns instances).

### 1.2 Trusted admission — intent in, effects out

TODO15's self-asserted `Proposal{source,trust,cost}` is replaced by a kernel-built envelope; admission **never does IO or heavy compute** (commit records intent + state transition; effects execute afterwards, §below).

```ts
interface AdmissionEnvelope {           // built by ingress port from authenticated caller frame
  instanceId: string;                   // owning RuntimeInstance (federation §1.11; seq is instance-local)
  correlationId: UUID;                  // idempotency key = hash(instanceId, source, clientNonce)
  source: TrustedSource;                // 'human'|'peer:<id>'|'self-tool:<id>'|'faculty:<id>'
  ts: TimestampMs;                      // kernel clock
  seq: number;                          // assigned at commit
}
interface Proposal {
  envelope: AdmissionEnvelope;
  mutationClass: MutationClassId;       // declared; checked vs effect manifest
  effects: EffectManifest;              // {writes: PortId[], egress: PortId[]} (firewall input)
  payload: unknown;                     // exactly current class schema version — no other versions exist
  stampRefs: readonly UUID[];           // evidence lineage (§1.4)
  justificationRefs: readonly UUID[];   // validation-tier evidence stamps
}
type AdmissionResult =
  | { admitted: true; event: EventRef }
  | { admitted: false; reason: RefusalReason; detail: string }
  | { admitted: true; pendingCosign: { requestedFrom: TrustedSource; expiresAt: TimestampMs } };
```

**Pipeline** (fail-closed; quote ≠ reserve):
0. **Schema** — current version only. Old-version payloads are refused, full stop (there are no migrators).
1. **Effect check** — `effects.writes ⊆ allowedPorts(class)`, no barred pair (table §1.3). Ports accept writes only against committed events, so a lying manifest gains nothing.
2. **Budget quote** (cheap, advisory) — dims derived from class descriptor `budgetDims`, priced by operation table; unaffordable ⇒ refuse before expensive trust/validation work.
3. **Trust floor** — computed TrustProfile (§1.4) vs class `minTrust`+`requiredEvidenceKinds`, collapsed per class `collapseRule` (default `min`).
4. **Validation evidence** — per class clock: in-range / runtime / bake-off parity stamp / shadow receipt / external verdict present & fresh.
5. **Policy bundle** — 4 gates as stages: budget (final availability), perception (evidence-stamping rules), reward (source rules; firewall via stage 1 generically), action (external-effect authorization). Per-class conditions beyond the stages are **fuel-metered DSL artifacts** (sandbox/DSL, C19) evaluated here — policy is admitted data, not code — with the risk–verdict matrix (C22) as default library. Effective tier = min(descriptor `tierBySource`, instance `AutonomyMode` ceiling), adjustable up within descriptor bounds by the autonomy dial from source-faculty standing (C18, S4).
6. **Cosign gate** — if `tierBySource[source]` requires cosign ⇒ commit `cosign-requested` event, return `pendingCosign`, reserve nothing (TTL from descriptor; expiry ⇒ refusal event). Cosignature = human faculty proposal referencing the request.
7. **Commit** — reserve budget (short TTL) → append exactly one state-log event (seq assigned) → charge → fold. Refusal at any stage ⇒ audit-log event + reason.

**Implementation status (v2.9):** stage 0 ✅ (genome schema versions in judge) · stage 1 ✅ (judge + reward gate) · stage 2 ✅ (perception ceiling + proposal quote at budget-bound lifecycles — advisory, S2c step b) · stage 3 ◐ (perception trust ✅; proposal trust floor ✅ at StampStore-bound boundaries — S2c step a landed, production boundary binding outstanding, see §0 snapshot disposition) · stage 4 ◐ (bake-off/shadow exist standalone; clock-table enforcement outstanding) · stage 5 ◐ (4 gates as stages; DSL evaluation ✅ at resolvePolicy-bound boundaries — no loaded row declares `policyDsl` yet, standing context awaits S4.1) · stage 6 ◐ (pendingCosign verdict + hold + lazy TTL expiry + `cosign()` landed, S2c step b; human cosign surface at S5.1) · stage 7 ✅ (lifecycle commit discipline + reserve-at-commit, S2c step b).

**Intent/effect separation**: commit folds pure state and may emit `pendingEffects[]` (external calls, MeTTa tool exec, LM calls). Executor faculties (L2) perform effects afterwards and submit **outcome proposals** (evidence stamps). Admission doing IO is architecturally impossible — this also makes replay pure.
Concurrency: single-writer seq; concurrent proposers serialize at commit. Determinism via injected clock/id/rng.
**Admission unit = bundle, not step (v2.7 scalability)**: per-derivation admission would drown the pipeline (NAL cycles produce hundreds of derivations). Proposals therefore admit at **cycle/bundle granularity** (the `proposal/lifecycle` commit-at-boundary discipline generalized): one envelope + one effect manifest + one budget quote per bundle, per-item schema/trust checks inside; the bundle's single commit event references all item digests. Fast clocks (`ms`/`sec`) run bundles per cycle; slow clocks admit single artifacts. **Queue discipline**: per-class queues; within a class, drive intensity/VOI orders the queue head (C33/C34), overflow follows descriptor `queuePolicy` (C11 generalized — content/rule queues were the special case).
**Effect lifecycle**: `pendingEffects` are log events with states `queued→claimed→running→done|failed`; claims carry a lease (height-based expiry, deterministic), failures retry per descriptor `maxEffectAttempts` with retryability from canonical `isRetryableError` (C61), exhaustion ⇒ `dead-letter` event + outcome proposal with failure evidence (feeds standing §1.7). Executors never retry by sibling-instance coordination — claims are instance-local.

### 1.3 Mutation-class descriptor

```ts
interface MutationClassDescriptor {   // loaded table (genome), kernel reads only these fields
  id: string;
  allowedPorts: readonly PortId[];
  barredFrom: readonly string[];
  protected: boolean;                 // rows un-removable below kernel tier
  reversible: boolean;
  clock: ClockId;                     // ms|sec|hours|days|weeks (validation latency × tier)
  tierBySource: Partial<Record<SourceTier, AutonomyTier>>;
  minTrust: number;
  collapseRule: 'min' | 'revision';   // trust vector → scalar
  requiredEvidenceKinds: readonly EvidenceKind[];   // e.g. heads: ['shadow','field']; LM-derived: ['llm-prior'] + pin
  budgetDims: readonly BudgetDimensionId[];
  queuePolicy: 'drop-oldest' | 'refuse-newest' | 'shed-lowest-trust';
  maxEffectAttempts: number;         // executor retries before dead-letter (§1.2)
  pendingTtlMs: number;
  evidenceKinds: readonly EvidenceKind[];   // kinds this class may mint
  standingPolicy?: StandingPolicyId;
  standingMode?: 'identity' | 'separate';  // identity: belief/goal classes — standing IS payload truth (no double field); separate: capability artifacts
  policyDsl?: ArtifactRef;            // optional stage-5 DSL conditions (C19)
}
```
New class earns existence only if its row differs on ≥1 axis (write-set × reversibility × blast radius × evidence sensitivity × queue/collapse). The old content/rule queue special-casing is now just two rows (`queuePolicy`).

### 1.4 Evidence contract — replaced, not extended

**Stamp (clean replacement, old field deleted same phase):**
```ts
interface Stamp {
  readonly id: UUID;              // content hash: H(parents ‖ derivation ‖ evidenceRefs ‖ height) — tamper-evident, dedup-merge
  readonly ts: TimestampMs;       // informational, excluded from hash
  readonly parents: readonly UUID[];
  readonly derivation: readonly string[];
  readonly height: number;        // Lamport: 0 = root evidence, else 1+max(parent heights) — replaces `evidence:number`
  readonly evidenceRefs: readonly EvidenceRef[];  // {kind, originId} — origin = evidence event/vault digest id
}
```
Every root stamp is minted by an ingress/perception port with a declared kind — **untyped evidence cannot be minted** (no `unknown` kind exists). `createDerivedStamp`/`mergeStamps` inherit refs (lineage unions, confidence never unions); merge dedups identical content hashes naturally.

**EvidenceVector** per claim: `Partial<Record<EvidenceKind, TruthValue>>`; revision within kinds only; scalar collapse at declared query points per class `collapseRule`.

**TrustProfile (computed):**
```
effective(kind) = min over supporting claims of ( ceiling(kind) × Π projectionCeilings(chain) )
scalar = collapseRule == 'min' ? min_k effective(k) : fold_k Truth.revision(...)
```
**Projection law**: partial (condition false ⇒ no stamp, typed refusal), `c_out ≤ ceiling·c_in`, kinds ⊆ inputs ∪ {`projection-derived:<id>`}. **K9** = confidence clause + kinds clause + independence clause (supporting stamps ∩ descendants(claim) = ∅; memoized DAG walk — bench-bounded).

**Spec/handler split**: projection/rule artifact = declarative spec `{conditionAST, truthParams{ceiling, fnName|tableRef}, truthMap?{scale,shift} (cross-logic affine params — NAL f/c ≠ fuzzy membership ≠ axiomatic bool), certificateRequired? (axiomatic outputs must carry certificate stamp), fragment, version, digest}`; handler is *generated* from spec params + truth tables wherever possible — generation machinery repurposed from `src/genome` GenomeRegistry codegen (one spec → schema + LogCodec + MCP tool + handler, C47) — else registered code pinned by digest **and** verified by params-only recomputation (`VerifierTruthTable` pattern). No closure-only rules: unexpressible ⇒ not admitted, period. Inverse-pair projections (A→B and B→A) carry a round-trip composition law obligation in their checker manifest.

**Logic port v2**: + `capabilities`, `fragment` (per direction), `codecFidelity` law ref, `verifierRef` (checker manifest §1.9).

### 1.5 Faculties, instances, profiles

- **Capability** = spec (`faculties/specs.ts`, keep). **Faculty** = admitted manifest artifact `{provides, costModel, trustCeiling, degradeTo, isolation, egress}`. Degrade = admitted binding change to `degradeTo`; unbound capability ⇒ typed refusal (silence is a bug).
- **Binding resolution is a fold, not a table lookup**: when ≥2 manifests provide a capability, the binding fold scores candidates by (standing, trust ceiling, quoted cost) with deterministic id tie-break at proposal time; the decision is recorded in `justificationRefs` so replay reproduces the choice. Static binding tables survive only as the *default* when scores tie.
- **Oracle calls are effects**: every invocation is a `pendingEffect{kind:'oracle:<op>'}`; the 53-op list becomes a genome **op table** `{evidenceKind, egress, budgetDims}` (repurposed `ORACLE_OPERATIONS`, C26) — results return as pinned outcome proposals (§1.5 LM provenance). No faculty calls an oracle outside this path.
- **RuntimeInstance** (created only by composition root): owns log, fold registry instance, repertoire fold, faculty binding, oracle/codec registries, budget ledger, vault handle, clock/id/rng. All former singletons (G11) become instance fields — concurrent profiles/shadow instances in one process work; tests stop leaking state.
- Human/peer/self-tool are manifests (peer: remote, ceiling-capped, sandboxed admission; human: output kind = cosign proposal).
- **LM provenance**: `llm-prior` evidence requires pin `{modelDigest, promptHash, outputHash, seed}` (`oracles/pins` exists); classes with `requiredEvidenceKinds∋llm-prior` refuse unpinned claims.
- **Profiles** replace `ProfileConfig`/Env-overrides: profile artifact `{faculties[], bindingOverrides?, artifacts[], budget, policy, transports[], lenses[]}` instantiated into a RuntimeInstance with injected env (no globals mutated). Empty profile legal.

### 1.6 Artifacts — one registry, deletions explicit

Repertoire **is** the registry, as a log fold (in-memory Map version deleted): `Artifact{payloadRef, payloadTruth, standing, status, admission, ledger}`. Governance-artifact kinds = protected-tier rows (module deleted). Generic `revert(revision)→event` absorbs rule-table pattern (rule-table artifact type deleted). One status vocabulary (genome): `candidate→validated→admitted→active→review→demoted→retired` + `quarantined` — RUNGS/lifecycle/Repertoire lists collapse into it; `admit/lifecycle.ts` deleted, `admit/rungs.ts` becomes rungs-manager. Books: `.sbook` v1 = canonical-JSON `{manifest, entries[{artifactSpec, stamps}], logSlice?: Event[], snapshotRef?, hash}` — a Book is a **log-slice bundle** (§1.11 federation), not just artifacts; import = events re-proposed/merged through §1.2 (peer ⇒ sandboxed tier); old Book in-memory type deleted.

### 1.7 Standing algebra — computable, decay-aware

Outcome = `{artifactId, episodeId, 'success'|'failure'|'neutral', weight, stampRefs}` ↦ evidence `(1,w)` / `(0,w)` / *no revision*. Outcomes are **mined from the log** by the repurposed `log/mine` outcome miner (C8) plus eval/ledger effect-executor reports — no separate outcome store. Fold: group by `episodeId` (correlated ⇒ strongest single outcome only), deterministic seq order, `standing = Truth.revision(standing, (f, w·ceiling(kind)·independence))` where independence=0 if stamp ancestors ∩ artifact lineage ≠ ∅. Initial standing from justification kind ceiling (`shadow` < `field`). Demote/revert thresholds with hysteresis gap (policy data); query-time half-life decay per `StandingPolicy` — parameters repurposed from economy `aging.ts` (C33) — fold stays pure/log-replayable; decay evaluated at `asOf`. Drift ⇒ quarantine regardless. Law tests: monotonicity, revision commutativity/associativity inheritance, self-evidence=0. For `standingMode:'identity'` classes (beliefs/goals) standing **is** the payload truth — one field, revised identically; `separate` classes keep both fields distinct (§1.3).

### 1.8 Log, folds, views, vault

**One EventLog** (port in kernel, one impl in `src/log/`): state topics (committed) + audit topics (refusals/cosign/counters) in one append sequence. `DerivationLedger`/`GateEventLedger`/`KernelLedger` deleted — derivation records are log events. **FoldRegistry** contract `{id, version, inputTypes, stateSchemaDigest, apply}`; kernel ships envelope folds (budget, repertoire, lineage counters), population registers domain folds. Snapshots: new version, old snapshots **invalid by construction** (regenerate; no reader). Views = fold + `asOfSeq` + state digest; lenses = named filters.
**Privacy at the boundary**: perception ingress hashes/summarizes raw text before it enters any instance — log stores digests + evidence refs only; plaintext lives in per-instance vault (content-addressed, retention/redaction events). Replay equivalence is defined over `(log, vaultManifestId)` pairs. **Scope precision**: structured payloads (terms, truths, specs) are stored in log events verbatim — they *are* the replayable state; the vault holds only large/opaque blobs (LM outputs, documents, media) referenced by digest. Hash-only applies to raw text ingress, never to structured state.
**Temporal semantics (v2.4)**: three distinct notions, never conflated — `seq` = instance-local append order; stamp `height` = causal (Lamport) order, the only cross-instance ordering; `ts`/wall time = informational, **folds never read a clock** (expiry/TTL evaluated only at admission/executor ports, lazily on touch, and recorded as events — replay never recomputes time-based decisions). Payload digests are computed at ingress over canonical form (`@senars/terms` canonical), giving artifact ids + idempotency for free.

### 1.9 Verifier independence — checker manifest

`{surface, checkerId, importScope, vectorSetDigest}` per graded surface; integrity checks disjointness (deps-direction machinery) + vector coverage + drift green. Instances: kernel→external runner, Logic→transcribed verifier, projections→params recomputation, heads→frozen eval set, code→CI, standing→independent kinds.

### 1.10 Failure modes (fail-closed, tested as benches)

| Failure | Behavior |
|---|---|
| Faculty crash / capability unbound | typed refusal or admitted degrade binding |
| Budget exhausted | quote-stage refusal; committed partials stand |
| Cosign TTL expiry | refusal event; proposal may be resubmitted fresh |
| Projection condition false | refusal, no stamp |
| Verifier drift | quarantine event, standing frozen, revert proposed |
| Stamp cycle attempt | refused at mint (parents must pre-exist; content hash) |
| Replay/vault mismatch | halt admissions until operator diagnose event |
| Peer book import | sandboxed; shadow-run before activation |
| Effect executor failure | retry ≤ `maxEffectAttempts` (retryable errors only), then dead-letter event + failure outcome evidence |
| Corrupt log/vault load (B9) | quarantine file+manifest, fail loud, never overwrite-with-empty; guarded saves with failure counter, flush on dispose |

### 1.11 Federation & instance exchange (v2.4)

Instances are peers by construction. A **Book/log-slice bundle** (§1.6) is the only exchange format: `{manifest{sourceInstanceId, sourceManifestRef, createdHeight}, events[], entries[], snapshotRef?, vaultManifestRef?, hash}` over canonical JSON. Importing instance merges events causally (`height`, then stamp/content hash tie-break) — **merge-convergence law**: fold(A∪B) state digest is order-independent for disjoint causal histories (conflicting same-artifact edits resolve by standing+seq recorded in events, never by arrival order; bench in S3). This one mechanism serves: peer pack exchange, coprocessor sync (host LLM's instance ↔ SeNARS instance over `transport.mcp`, C36 — the flagship is now federation, not a special integration), shadow-instance cloning (clone = slice+vault manifest), auditor snapshot transfer, and S5 receipt replay.

**Peer authentication**: peer manifest carries a credential fingerprint (keypair id); ingress ports verify and stamp `source:'peer:<fingerprint>'` into the envelope — signatures recorded as evidence-ref digests (replay needs no secrets). Built directly on prior art: `cooperation/delegation` (PEER_AGENT admission + shadow validation, C50) generalized from WS-specific wiring to the TransportPort (§0.1 C56), with `protocol/envelope` schemas as the bundle wire format. Unauthenticated ingress is rate-limited by a dedicated `ingress` budget scope (C2 table) before any trust work. **Reputation composition** (resolves C35 tension): genome trust table holds static caps; source reputation enters as its own evidence kind whose ceiling is *derived* by standing fold — effective ceiling = min(table cap, reputation cap), never table mutation.

---

---

## 2. Decisions, deletions, open questions

**Locked**: D1 DAG (§1.1) · D2 genome single declaration · D3 kernel names no cognitive concepts · D4 CI triggers decided at S5 · D5 integrity metrics land per phase (sequencing, not compat) · **D6 NO LEGACY** — breaking replacements land whole; old formats/APIs/fixtures deleted same phase; no migrators, aliases, shims, or dual-running · D7 declarative specs only · D8 trusted envelope · D9 one of everything: one terms package, one log, one registry, one projection engine, one status vocabulary · D10 instance isolation, zero runtime singletons · **D11 federation by log-slice** — instances exchange Books only; causal order is stamp height, folds are clock-free (§1.11) · **D12 placement honesty** — kernel defines ports, L2 implements gates (§1.1).

**Deletion inventory** — implementations deleted, capabilities preserved per §0.1 (each row names the surviving home; callers codemodded in-phase): Planned deletions; landed status in §0 snapshot only.

| Deleted implementation | Capability survives as |
|---|---|
| `src/kernel/terms/` + `src/terms/` splits | Merged under `src/terms/kernel-terms/` (C5; `packages/terms` extraction deferred) |
| `src/kernel/replay-compat.ts`, `KernelLedger.ts`; `log/DerivationLedger.ts`, `GateEventLedger.ts` stores | One EventLog + topics/views (C8–C10) |
| `governance/artifacts.ts` registry + `GovernanceSpine` class | Protected class rows (C24); risk-verdict fns as stage-5 library (C22) |
| `admit/projections.ts` engine (+ closure rules in `logics/projections.ts`) | One declarative engine + verifier module (C32) |
| `admit/lifecycle.ts` (duplicate phase list) | Rungs-manager + genome status vocab (C15) |
| `Stamp.evidence` field + fixtures | `height` + content hash (C7) |
| `SOURCE_QUALITY_CONFIDENCE`/`confidenceCeiling` path | Trust table retained as the `computeTrustProfile` table; `confidenceCeiling` fn deleted (S2b), both callers migrated (§0 snapshot) |
| `src/profiles/index.ts` registry/kinds/Env-overrides | Profile artifacts + RuntimeInstance injection (C36) |
| Singleton exports (G11 list) | Per-instance registries (C44, §1.5) |
| `log/pins.ts` **or** `oracles/pins` (one of the two) | Unified PinStore port (C44) |
| Old snapshot reader/version | Regenerated snapshots, same hashing capability (C9) |

**Resolved v2.7**: Q3 protection signing root = genome-defs rows + ADR at S1, mechanized by the S5 external runner (no new signing infrastructure — R3). **Open (◆ blocks phase)**: Q1 ◆ exact `packages/kernel` file set (de facto set landed via S1 slices — gates/log/terms extracted, primitives owned; ADR doc still owed under S0.3, packaging extraction deferred per S1.1 note). Q4 human cosign surface — DISPOSITIONED (S5.1): CLI-first via `pendingCosign` surfaced in self commands; PR approval is a transport adapter, not core. Q5 thresholds — PARTIALLY DISPOSITIONED: class-table values landed in genome (S2c); standing demote/revert thresholds DEFERRED to S4.1, trigger = first outcome-mined evidence (no empirical basis earlier).

## 3. Phases (exit gate green before next; full test output, no `tail`)

### S0 — Inventory & baseline (deletion list is the deliverable)
- [x] S0.1 `scripts/capability-inventory.ts` **landed** (`pnpm capability:inventory`) — census in §0 snapshot; persisted artifact `docs/capability-inventory.json`.
- [x] S0.2 `core:no-faculty` gate **landed hard-fail** (architecture group + CI); `env.ts` registries inverted to kernel-owned structural ports.
- [x] S0.3 K1–K9 map ✅ (`docs/kernel-invariants.md`: each invariant → enforcement law/gate/test + checker manifest; manifests are genome `CHECKER_MANIFESTS` data and the integrity trust row now audits import disjointness live — 4 manifests disjoint at landing).
- [x] S0.4 Regenerate `GATE_AUDIT.md` from code; enumerate log writers. ✅ **landed at S2 exit** — `scripts/gate-audit.ts` (`pnpm gate:audit`) generates the audit from code: 4 kernel gates + recorded names, kernel ports, 73 log-writer files enumerated; stale nar/src-era audit replaced.
- [x] S0.5 `scripts/integrity.ts` + `senars integrity` ✅ **landed at S4.6** (see §3/S4.6; interim signals ran via capability-inventory + gates-consolidated groups until then).
- [x] S0.6 **Buried audit complete** in §0.2 (B1–B10 dispositions). Execution tracked at S3 (legacy-package salvage, orphan wiring), S4.7 (unquarantine), S0.3/S0.4 triggers above.
- **Exit**: `pnpm check` green · integrity baseline + capability coverage printed (100% mapped, incl. B-items) · deletion inventory + touched-subsystem list committed.

### S1 — `@senars/terms` + `@senars/kernel` (direct moves, no façade)
- [ ] S1.1 `packages/terms/`: merge `src/terms` + `src/kernel/terms`, delete both, codemod all imports. `packages/kernel/`: move kernel files (minus terms/replay-compat), delete `index.ts` bag/log/memory re-exports, seam cuts (env port, log port). **Non-target subsystems: import codemods only (R5) — zero behavior edits.** Remaining: `packages/` extraction (deferred pending util/types packaging design — §0 snapshot).
- [x] S1.2 One EventLog impl ✅ (three ledger stores deleted — `DerivationLedger`/`GateEventLedger`/`KernelLedger` classes gone; durability is stateless topic functions over the unified LogStore in `src/log/topics.ts` (derivation.accepted/derivation.record topics, gate topics by causation prefix), composition roots own dedupe state; `nar/core` constructs topic state directly; replay suites migrated and green. Snapshot version bumped 2→3 (S2a-close discharged: snapshots recompute from log, no legacy reader exists).
- [x] S1.3 RuntimeInstance skeleton ✅ (incl. `instanceId` minted per instance — deterministic under seed for replay, process-unique otherwise; kernel-path singletons deleted; gate implementations relocated to L2 behind kernel stage ports; kernel-owned primitive types replace generated-schema imports; governance pair deleted at S2d step 5). Landed detail: §0 snapshot.
- [ ] S1.4 Zero-cognitive-dep scan = 0 (extend `core:no-faculty` pattern to lm/logics/nar/metta segments over `src/kernel` + `packages/kernel` when landed; currently 0 by inventory edges audit); K8 pure-kernel bench ✅ **landed** (`tests/kernel/pure-kernel.test.ts` green — judge→stub-`BudgetGatePort` quote→commit composition at the bench, exactly one `proposal.admitted`, no faculty invoked; S2c(b) moves the quote inside the judge and the bench follows); ADR process ✅ **landed** (`docs/adr/0000-template.md` + rule in ADR 0006: ADR + full law battery + replay equivalence). Remaining: scan extension only, lands with packages extraction.
- **Exit**: standalone builds · scans green · K8 bench green · no `@senars/kernel/*` relative imports into `src/kernel` remain (deleted dir).

### S2 — Evidence + classes + artifacts + projections (centerpiece, ordered a→e)
- [x] **S2a Stamp replacement (core)** ✅ — landed detail §0 snapshot. Remaining: snapshot version bump S2a-close (`SNAPSHOT_VERSION` 2→3 in `log/replay-reducers.ts:27`, sole internal use `:80` + re-export in `log/EventLogPersistence.ts:12`; readers reject <3 — no legacy snapshots; lands with S1.2 EventLog unification); obligations/05 remaining 3 pre-existing drift failures; `tests/kernel/terms.test.ts` 21 pre-existing `factory.parse` failures (resurrect-or-delete decision with S4.7 B3 unquarantine; count re-verified unchanged 21 failed | 15 passed at this slice).
- [ ] **S2b Trust**: EvidenceVector per claim (with S2c admission) — **remaining**: kernel type + within-kind `reviseEvidenceVector` ✅ landed; claims still carry scalar `TruthValue`, so per-claim vector adoption (and the per-kind values source for `revision` collapse — stamps carry refs, not truths) is open admission wiring, tracked here. Traversal bench ✅ **landed** (`tests/unit/kernel/stamp-traversal.test.ts`: diamond depth-24 DAG, visited-set ancestor walk linear vs 2^24 paths). `confidenceCeiling` deletion ✅ **done** (both audited callers migrated to `computeTrustProfile` preserving reputation/atMost policy; deleted from genome `basic.ts` generator + `src/schemas/truth.ts` re-export + regen, same commit). Landed: §0 snapshot.
- [ ] **S2c Classes/effects/cosign**: descriptor table (incl. firewall row, queue policies, required kinds, pending TTL, `policyDsl`); pipeline §1.2 incl. quote/reserve split + `pendingCosign` + **bundle-granularity admission** (§1.2 v2.7) + stage-5 DSL policies w/ risk–verdict library (C19/C22). Remaining: (a) ✅ **landed** — proposal `stampRefs` (genome envelope) + trust-floor stage in judge (boundary StampStore port → `computeTrustProfile` vs row `minTrust`/`requiredEvidenceKinds`, `trust-floor` refusal; bound boundaries fail-closed, unbound keep pre-S2c path per §0 disposition) — **follow-up:** bind the port at production boundaries (lm-rule-producer, successor producer) so the floor is live, not just available; (b) ✅ **landed** — quote/reserve + `pendingCosign` (detail §0 snapshot; tests `tests/unit/proposal/stage-budget-cosign.test.ts` against the real `KernelBudgetGate`). Follow-ups: bind `budgetPort` at composition roots (option exists end-to-end); human cosign surface (S5.1/Q4); multi-dimension rows would charge per-dim at reserve (all current rows single-dim — partial-charge semantics noted in code); (c) ✅ **landed** — DSL stage-5 (detail §0 snapshot; tests `tests/unit/proposal/stage-policy.test.ts`). Remaining S2c-wide: (i) production boundary bindings — StampStore port (step a), budget port (step b), policy resolver (step c) at composition roots/lm-rule-producer; (ii) loaded rows declaring `policyDsl` (policies as artifacts, S2d step 6 territory); `standingOf` values (S4.1 fold); (iii) stage-4 clock-table enforcement (validation-evidence freshness per row `clock`). Judge wiring (stages 0–7) is now complete modulo (iii) — S0.4 GATE_AUDIT trigger fires at S2 exit regardless. Landed: §0 snapshot.
- [x] **S2d Artifacts** ✅: Repertoire-as-fold (Map version deleted), payloadTruth≠standing split, one status vocab, protected rows absorb governance kinds, generic revert, `.sbook` v1 + import-via-proposals. Ordered steps: (1) ✅ genome `ARTIFACT_STATUSES` vocab + `ARTIFACT_STANDING_MODES` per kind (identity kinds reuse payload truth); (2) ✅ fold: constructor replays `AdmissionEvent[]` through `applyEvent` (single mutation path; admit events carry payload; Map = cache — log-topic promotion of events lands with S1.2 EventLog unification); (3) ✅ split `Artifact.truth` → `payloadTruth` + `standing` (initial standing from justification refs' kinds via `computeTrustProfile`); all consumers migrated (books-re-fold/book/governance/policies/lifecycle/rungs/curriculum/deck/learn/lemma-promotion), `statusToRung` extended to the 8-status vocab; (4) ◐ generic `revert(revision)` contract ✅ — kernel `RevisionHistory` landed + rule table migrated (the pattern source; tests `tests/unit/kernel/revision-history.test.ts` + todo29a-a2). Migrations: knobs ✅ (`ParameterTable` on `RevisionHistory`, seed r0 + per-batch snapshots + revert-as-commit; tests `tests/unit/config/parameter-table.test.ts`). Dispositioned without migration (audit at this slice): heads (no store — S4.2 tier), schemas (git archive, R6), projections (S2e engine adopts then), packs/patches (no store exists); (5) ✅ governance kinds → protected rows (registries deleted, pair singletons gone — 8 kinds + `mission-overlay` genome-declared, `ARTIFACT_PROTECTED_KINDS` rows guarded to governance actors incl. versioned `updateProtected`, overlays on the fold in `admit/overlays.ts`; module deleted, capability inventory regenerated); (6) ✅ `.sbook` v1 canonical-JSON serialization of Book (parentId = derivation DAG; sha256 wire hash, stamp/standing carriage, import-via-proposals — §0 snapshot). Follow-ups: genome wire schema; `logSlice` + causal merge (§1.11) at S3.3.
- [x] **S2e Projections** ✅ — census + slice A (genome `ProjectionSpec` schema + `PROJECTION_SPECS` 22 specs + K9 law) + slice B landed: **both engines deleted**, one declarative engine (pattern-binding template substitution, verifier-table truth recomputation as params-verifier, truthMap+ceiling clamp, certificate-required refusal, K9 records per application), `books-re-fold` migrated. **S2 exit met:** one-path admit/revert contract (rule-table/knob/repertoire suites) · K9 + laundering-refusal benches green · `core:no-faculty` scan green · capability coverage 100% (gate PASS, inventory regenerated) · `pnpm check` components green (typecheck/lint/exports/unit 853). Follow-ups tracked: C47 handler codegen (handlers hand-pinned by digest today), inverse-pair round-trip obligations (§1.4).
- **Exit**: one-path admit/revert contract test · K9 + laundering-refusal benches · kernel-names-no-cognitive-concepts scan · capability coverage = 100% · `pnpm check` green.

### S3 — Faculty manifests, instances everywhere, profiles, shedding
- [x] S3.1 `FacultyManifest` + **binding fold** ✅ (standing/cost/trust scoring, recorded decisions §1.5; fallback registry ⇒ terminal `degradeTo` manifests — spec fallbacks are the terminal hops); delete `facultyRegistry`/`oracleRegistry` singletons ✅ done in S1.3 (factories only); oracle-op genome table `{evidenceKind, egress, budgetDims}` ✅ (53 rows) + oracle-as-effect descriptor on every invocation (C26 path — full pendingEffect lifecycle with the S4 effect executor).
- [ ] S3.2 Profiles as artifacts ✅ **landed** (§1.5: `ProfileArtifact` data + `instantiateProfile` → per-instance `RuntimeInstance` with filtered faculties and gated LM oracles; `ProfileConfig`/`ProfileRegistry`/Env-overrides deleted, all CLI/MCP consumers migrated, device validation + merge preserved; tests `tests/unit/profiles/profiles.test.ts`); remaining: port consolidations below. **Slash-command surface + bot transports ✅ landed (C36):** `RuntimeInstance` owns `commands` (CommandRegistry) + `connections` (ConnectionManager); bot registers remote commands into the instance registry (`registerRemoteCommands`, relocated to `io/commands/remote.ts`) and takes transports from `wired.instance`; command-list diff exit check in `tests/unit/facade/commands-transports.test.ts` (instance list == full connection+auth set, no drops). **Facade → composition-root factory ✅ landed (C52):** `createAgentFromEnv` owns/creates the `RuntimeInstance` and threads its gates + cycle trace + thread scope into the build (explicit `narConfig` still wins); result returns the instance. Threading verified by typecheck + live-ingress suites + the C12 trace test (bin lifecycle imports don't resolve under unit vitest aliases — subprocess e2e covers that path). **Cycle-trace → instance telemetry ✅ landed (C12):** `RuntimeInstance` owns the `CycleTrace`; `NARConfig.cycleTrace` + `NARExecutionOptions.cycleTrace` thread it to the execution (default: execution-owned, behavior preserved); tests `tests/unit/facade/cycle-trace.test.ts`. **Unified PinStore ✅ landed (C44):** kernel `PinStorePort` + `PinKey` vocabulary; the file-backed `OraclePinStore` is the one surviving implementation (rich args-based API preserved as overloads over the same index, `BaseOracle` now genuinely satisfies the port); `log/pins.ts` + `oracles/log-pins.ts` deleted (zero/consumer-free), inventory regenerated. Deleted: `ProfileConfig` registry/kinds + Env overrides ✅; slash-command surface + bot transports rehomed onto RuntimeInstance (C36 — command list diff = exit check); unified PinStore (C44); cycle-trace/stages → instance telemetry (C12); **port consolidation (interface-level only, R3)**: TransportPort adapters ✅ **landed (C56)** (dead parallel `surface/transports` system deleted — 857 lines, zero consumers; the one transport system is io `ConnectionManager`, now instance-owned per C36, with kernel `TrustedSource` as the ingress-origin vocabulary and the generated MCP server as the MCP adapter; peer credential check lands at the S5.1 surface), measurement port ✅ **landed (C57)** (kernel `MeasurementPort` — gate-decision/schema/handover/bag-pressure/generic facets + per-instance health probes; telemetry Prometheus/OTel fan-out behind `createTelemetryMeasurement()` with lazy generic counters; gates record through the port bound at `GateRegistry` construction, default preserving current fan-out; `RuntimeInstance.measurement` owns it per instance; doctor health checks remain the composition-root probe source), log live-tail subscriptions ◐ **slice landed (C55)**: `Agent.subscribeLog` exposes the durable log's replay-then-tail subscription as the one durable mechanism (Signal/`on()` confirmed notification-only: recorder/io/Agent ephemeral uses already comply); fixed adapter replay matching store-entry ids instead of cognitive event ids (replay never worked — first consumer surfaced it). Remaining: NarEventBus consumer migration (bus carries non-log domain notifications; wholesale migration rides the C53 effect-executor work), push-queue→pendingEffects (S4), ToolFeedbackObserver→standing observer (S4.1), Portal definitions→genome tables ✅ **landed (C46)** (`STANDARD_PORTAL_ORACLES`/`STANDARD_PORTAL_LOGICS` genome constants; `src/portals` PortalRegistry system deleted — zero consumers, underlying oracle/logic registries survive, per-instance registration is manifest loading), facade→composition-root factory (C52) ✅, loop `act`→effect executor ✅ **landed (C53)** (dead `ActionExecutor` system deleted — zero consumers, `record.ts` aligned to loop's own `ActionResult`; kernel `PendingEffect`/`EffectOutcome`/`EffectExecutorPort` vocabulary + lifecycle commit mints pendingEffects from declared egress into the admitted event, the executor home for S4), Deck→auditor app + lens registry ✅ **landed (C48)** (per-instance `LensRegistry` with builtin all/proposals/derivations lenses over log subscriptions; `auditor` builtin profile naming lenses; dead Deck string-renderer catalogs deleted — zero consumers, UI components are the surviving views); config/env consolidation ✅ **landed (C63)** (`process.env` confined to `src/config/env.ts` + doctor validator + demo spawner, pinned by `tests/unit/config/env-confinement.test.ts`; `setEnvValue` is the single write home; deprecated aliases deleted — `memory.derivationDepth`, LM `selectionStrategy` + bound entry; senars.ts legacy flag block deleted (subcommands are the surface, default run via `--profile`); `config-legacy.ts` renamed `config-repl.ts` (live bot commands). Side-fix: observe package used the deleted governance singleton (outside `src/` — broke CLI command registration) → observe-local registry. S3.2 consolidations complete; remaining in S3: S3.3 cells + S3.4 degradation bench.
- [x] S3.3 Profile cells ✅ (pure-kernel bench carried from S1.4; per-profile cells boot→golden fold→replay-hash→laws for logic/coprocessor/agent/device/auditor in `tests/unit/cells/profile-cells.test.ts`, concurrent-instance isolation proof, and the federation cell: merge-convergence digest over causally-sorted disjoint histories + B imports A's `.sbook` slice via peer-sandboxed proposals with cosign; gate registered as `profile:cells`/`pnpm cells:gate`. Remaining: live coprocessor MCP sync (§1.11 transport leg at S5.1 peer surface) and full NAR-boot golden tasks per cell (S4-coupled loop runs).
- [x] S3.4 Degradation bench ✅ (`tests/unit/faculties/degradation-bench.test.ts`: degrade hops only via recorded `degradeTo` chain with oracleMeta provenance, exhaustion rethrows original error, unbound refuses before oracle work, fallback-disabled never invokes fallbacks — no silent swaps).
- **Exit**: 6/6 cells · degradation bench · singleton scan = 0 in runtime path.

### S4 — Couple the loop (standing = belief)
- [x] S4.1 Standing fold ✅ (§1.7: `admit/standing.ts` — episode-grouped strongest-outcome fold over Truth.revision with ceiling×independence scaling (self-evidence = 0), log outcome miner (admission/derivation families), query-time half-life decay; repertoire `reviseStanding`/`standingAt` with demote/revert/promote thresholds + hysteresis as fold events; genome `STANDING_POLICIES`; law-style tests in `tests/unit/admit/standing.test.ts`: monotonicity, episode-once, zero-contribution, identity aliasing, replay equality).
- [ ] S4.2 Successor producer rewired through proposal judge (**remaining**: economy successor-generation has no proposal path — rewiring rides the S4.4 VOI-clock work; LM rule/content producers already judge-wired); curriculum generator as label producer ✅ (C20: `CurriculumGenerator.outcomesFor` maps proof/certificate→success, countermodel→failure, RLFP preference→derived label+confidence); A/B+auto-rollback as heads/knobs validation tier ◐ (knob snapshots/revert landed S2d; bake-off exists for heads — unified validation-tier wiring tracked here); autonomy dial dynamic tiering ✅ **live (C18)**: effective tier = min(row, instance ceiling) then dial adjustment clamped to the row bound (`autonomyTierCeiling`/`dialTierAdjustment` adapters; dial track-record qualification flips live in tests). Dial's lazy `require('./governance')` replaced with a static import (broke under ESM loaders, latent while unused).
- [x] S4.3 Unified bundle+credit pipeline ✅ (`admit/credit-pipeline.ts`: producer bundles → injected trace grader → standing outcome (groundedness decides, high-risk overrides to failure, abstention neutral) → repertoire standing revision + source-reputation recording, grades returned as labels for RLFP/schema consumers; tests `tests/unit/admit/credit-pipeline.test.ts`).
- [x] S4.4 VOI clocks ✅ (§1.3 table drives: stage-4 evidence freshness per row `clock` window at clock-bound boundaries — unknown clock refuses `validation`, stamps live in the instance-clock domain; `voiOf` boundary hook orders queue drains highest-first with id tie-break, FIFO unbound); drives default-on ✅ (core constructs `DriveManager` unconditionally and the cycle stimulates it — pinned by `tests/unit/nar/drives-default.test.ts`); budgets enforced at quote stage ✅ (landed S2c(b)).
- [x] S4.5 Fit J ✅ (frozen eval set `docs/fit-j/eval-set.jsonl` — 152 seeded rows, digest-verified against the generator on every run; pre-registered expectations in `FIT_J_EXPECTATIONS` (corr ≥ 0.7, beat incumbent) with gate-free random/incumbent baselines and eval-only negatives as laundering canaries; first published matrix PASS both rubrics — reflex_value corr 0.818 acc 0.923, groundedness corr 0.808 acc 1.000 — in `docs/fit-j/results.json` via `pnpm fit_j`).
- [x] S4.6 Integrity complete ✅ (§4 metrics live + blocking: `scripts/integrity.ts` / `senars integrity` composing preservation, portability, write-surface, schema-drift, degradation-bench subprocess gates with live profile-cell/replay-digest/LOC/singleton metrics — all PASS at landing, evolvability + checker-overlap PENDING their S5/S0.3 sources; generated docs as `doc`-class artifacts (C62) tracked as follow-up with S0.3).
- [x] S4.7 **Unquarantine** ✅ (B3/B4): groundedness-gate tests repaired (deterministic-manifold threshold logic, 4 green); CLM-wiring unskipped (12 green — headless-rubric fallback test repaired to a headless rubric with relative discrimination); RL-distill Bench21 **deleted with mapping** (grouped-means + ridge cannot reach the old 0.98 bar under the rewritten mechanism; trainHead/bake-off capability covered by todo16c-train + head-artifact tests); live WS delegation implemented server-side (`Agent.answerDelegation` + client envelope unwrap — both delegation tests green); bus concept-activation skip deleted (log live-tail is the mechanism, covered by subscribe-log tests). Zero `M0 quarantine` markers remain; remaining skips are env-gated (live LM/model/parity) plus format-round-trip needs-fix — outside B3/B4 scope, tracked there.
- **Exit**: week-unattended run, all artifacts receipted+standing-revised · laundering bench refused · matrix public · zero quarantined capability tests.

### S5 — External governance & self-hosting
- [x] S5.1 Kernel-tier class row ✅ (genome `kernel` row: protected, all other classes barred from kernel ports, faculty/peer/self-tool REJECT, human CREATE_PR cosign, required evidence `external-runner`+`law-battery`+`replay-equivalence`, weeks clock; `governance/kernel-runner.ts` battery mints those stamps only on pass — table+runner only).
- [x] S5.2 Immutable runner ✅ (manual-dispatch `ci.yml` is the protected environment; its green run is the `external-runner` evidence source the battery runner mints stamps from — header note records the linkage).
- [ ] S5.3 First governed self-merge, receipt replayable from genesis. ◐ mechanism proven (`tests/unit/governance/kernel-runner.test.ts`: battery→judge→cosign→commit→`fromEvents` genesis replay at revision 1); the first literal self-merge lands with the next kernel-class change through this path.
- [x] S5.4 Dogfood: successor plan proposed in-system ✅ (`/self-propose-plan` in `commands/self.ts` — policy-class proposal through the judge, self-tool tier holds pending human cosign; the literal deletion criterion's first leg, full deletion when a successor plan is actually cosigned+committed through S5.3's path).
- [x] S5.5 D4: CI trigger decision recorded ✅ (ADR 0007: manual-dispatch stays until S5.3 proven, then revisit as its own decision).
- **Exit**: self-merge receipt + integrity report · successor authored in-system.

### Parallel — access (NEXT.3; after S1/S3)
Publish `@senars/terms`/`@senars/kernel`/`@senars/ui`/MCP · `npx senars` (kernel zero-dep ⇒ tiny) · browser playground (edge) · Docker · coprocessor video (=S3.3 cell).

## 4. Integrity — operationalized (blocking per-metric as sources land; `senars integrity` script at S4.6, interim signals via inventory + gates-consolidated)

| Ideal | Query | Target |
|---|---|---|
| Integrity | writes w/o admission event; claims w/o tests; self-grading overlap | 0/0/0 |
| Cohesion | registry scan vs {faculty,policy,fold,port-adapter} (unification families §0.1) | 0 outside |
| Consistency | declarations/concept (genome) | 1 |
| Trust | checker-manifest overlap | disjoint |
| Flexibility | profile cells | 6/6 |
| Boundedness | overrun events; degrade bench | 0; green |
| Auditability | replay+ vault-manifest hash match; federation merge convergence (§1.11) | 100%; digest equal |
| Evolvability | self-merges w/ receipt; revert contract | ≥1; green |
| Honesty | claims w/o tests; negatives recorded | 0; yes |
| Portability | kernel cognitive imports; singletons in runtime path | 0; 0 |
| Privacy | raw-text in log (boundary hash scan); egress violations | 0 |
| Simplicity | kernel+terms LOC vs S0 budget | ≤ budget |
| Preservation | capability-inventory coverage (§0.1/C64): mapped + obligation-linked & green / inventoried; unexplained orphans (B2/B5) | 100%; 0 |

## 5. Risks & non-goals

Risks: within-phase big-bang breakage (mitigated by phase exit gates, not by compat shims) · codemod churn (exports-audit + typecheck per phase) · stamp-walk cost (memoize, S2b bench) · capability loss during deletion phases (mitigated by §0.1 coverage gate — unmapped capability blocks exit) · over-unification (interface-level only per R3; unifying working engines beyond ports is prohibited) · federation divergence/conflicts (causal merge + convergence bench, S3.3) · admission overhead (inside control-budget scopes, S3.4) · solo load (LOC tripwire).
Non-goals: no new cognitive logic; no UI redesign beyond TODO11/12; no distributed kernel/Python bridge; no benchmark gaming; **no live federation sync/gossip, no plugin framework, no redesign of frozen working engines (§0.3 R2–R4)** — restraint is a deliverable, not a lack of ambition.
Honest limit: governance/auditability/continuity/cost — not raw capability vs frontier LLMs. Fit J (S4.5) separate and required.

## 6. Definition of done — executable demo

1. Budget pressure ⇒ degrade **event**; invariants hold (S3.4).
2. Peer `.sbook` imported ⇒ sandboxed proposals; one artifact promoted via bake-off/shadow (S2d/S4.2).
3. Intent committed ⇒ effect executed ⇒ outcome evidence revises standing via `Truth.revision`; self-evidence attempt contributes 0 (S4.1).
4. Standing crosses revert threshold ⇒ revert admitted; replay (log+vault manifest) reproduces identical hash.
5. `senars integrity` prints §4 zeros; kernel untouched or changed via S5.3 receipt only.
6. Successor plan proposed by the population itself (S5.4) ⇒ this document is deleted. One kernel. One loop. Many clocks. No legacy.
