# TODO15.plan.md — Perfected Architecture & Actionable Plan for TODO15 (v2.0 → v2.1)

**Source**: `TODO15.md` (SeNARS Redesign v2.0: *One Kernel, One Loop, Many Clocks*) · **Status**: REVISED PLAN (v2.1), not started
**Idiom**: spec → phases → benches → CI gates · **Migration**: strangler inside current repo, never big-bang
**Core thesis (unchanged)**: the architecture is already emergent in `src/{kernel,logics,faculties,economy,admit,proposal,governance,verification}` — this work **names, bounds, freezes, and couples** it. What v2.1 adds over v2.0/v1 of this plan: a trusted admission envelope, an effect-manifest firewall, a two-level faculty model, artifact-system unification over the real `src/admit/` cluster, a formal evidence algebra, and operational (queryable) integrity metrics.

---

## 0. Ground truth — verified against the tree (corrections drive the phases)

| # | Claim in TODO15 v2.0 / earlier draft | Verified state | Consequence |
|---|---|---|---|
| G1 | Kernel is a clean freeze set | `src/kernel/` 39 files ~7,926 LOC, but `index.ts` re-exports `bag/log/memory`, `env.ts:9` imports `faculties/specs`, `replay-compat.ts` imports `log/memory`, `KernelLedger.ts` imports `@senars/log/*` | S0 inventory + seam cuts before any freeze; package moves **once**, after S2 interfaces settle (D6) |
| G2 | `degrade()` exists in `faculties/fallback.ts` | No `degrade` symbol. `fallback.ts` = `FacultyFallback[]` pure-NAL alternatives (wired in `FacultySpec.fallback`, `src/faculties/specs.ts:150`, consumed by `engine.ts`) | `degrade()` is new protocol wrapping the fallback registry (S3) |
| G3 | `verification/laws/` = K1–K9 | 12 law modules cover K3/K7/K9-partial only. K1,K4,K5,K6,K8,K9-projection missing | S0 maps each K → law/gate/test/missing before "promotion" |
| G4 | Firewall = one table row | Scattered: `KernelRewardGate` policyId, `GameFocus.ts:540`, `REWARD_TARGET_TYPES` (genome), `ports/decision.ts:61`. No `MutationClass` type. Worse: `Proposal.payload: unknown` is opaque — kernel cannot see a reward→truth write inside it | S2c needs an **effect manifest** (§1.2), not just a class table |
| G5 | TrustProfile from stamp evidence-kinds | No `TrustProfile`; `Stamp{evidence:number}` has no kinds. Seed: `SOURCE_QUALITY_CONFIDENCE` (genome) + `confidenceCeiling()` (`src/schemas/truth.ts`) | S2a extends Stamp first (§1.4) |
| G6 | Projections are admitted rules | Two engines exist, neither admitted: `logics/projections.ts` (cross-logic, hardcoded ctor registrations, condition/project are **code closures**) and `admit/projections.ts` `VerifierProjectionEngine` (term projection vs transcribed `VERIFIER_TRUTH_TABLE`, `src/rules/verifier-truth-table.ts`) | Unify as two artifact kinds; declarative-spec/handler split (§1.4, D7) |
| G7 | Artifact registry must be built | **Already built, three times**: `admit/repertoire.ts` `Repertoire` (in-memory Map, `ARTIFACT_KINDS=[belief,skill,faculty,rule,plan,concept]`, emits `AdmissionEvent[]`, rollback→previousStatus, demote/retire/quarantine, `Artifact.truth:TruthValue` conflates payload-truth with standing); `governance/artifacts.ts` (8 protected kinds, `immutableByAgent`); rule-table revert prototype (`rules/impls/rule-table.ts:313`) | S2d unifies these three; **no new registry** — Repertoire becomes a fold (§1.6) |
| G8 | Packs (`.sbook`) don't exist yet | **Books exist**: `admit/book.ts` (immutable snapshots, `BookMetadata{hash,parentId}`, entries) + `admit/books-re-fold.ts` (re-fold book into repertoire via policy+projection+machinery). No `.sbook` serialization literal | Pack = Book; import path already designed (S2d). Serialization format is the only new work |
| G9 | Flywheel producer = `successor-generation.ts` | It generates *economy task* successors, unwired to artifacts. But real flywheel parts exist: `proposal/lifecycle.ts` (pure judge/commit state machine over event sink, two queues — content drops-oldest, rules refuse-newest), `admit/{rungs,policies,lifecycle,sandbox,autonomy-dial}.ts` (RUNGS ladder, A/B trial + auto-rollback, fuel-metered sandbox, track-record autonomy), `governance/{spine,risk-verdict,proposal-router}.ts`, `admit/admission-machinery.ts` (external runner + human approval interfaces) | S4 wires existing parts; deduplicate RUNGS vs `admit/lifecycle` phases vs Repertoire statuses into one status vocabulary |
| G10 | `senars integrity` exists (§5 TODO15) | Absent. Hosts exist: `scripts/gates-consolidated.ts` (9 groups), ~45 gate scripts in `.github/workflows/ci.yml` (manual-dispatch only) | Incremental integrity from S0 (D5) |
| G11 | Profiles = target matrix | `src/profiles/index.ts` kinds: `logic/coprocessor/agent/device` (`ProfileConfig{faculties:string[],oracles[],packs[]}`). Vocabularies split 4 ways: genome `PROPOSAL_KINDS`, `SELF_IMPROVEMENT_KINDS`; Repertoire `ARTIFACT_KINDS`; governance kinds | Reconcile at genome single-declaration site (D2), S2/S3 |
| G12 | Kernel package `@senars/kernel` | Absent; workspace globs `packages/*` already cover it. Root carries all deps | S1 scaffold |
| G13 | `GATE_AUDIT.md` is K2 baseline | Stale (`nar/src/gates/*`, "BudgetGate MISSING"). Reality: 4 `Kernel*Gate`s + `GATE_NAMES` genome list | Regenerate in S0 |
| G14 | Faculties are bundles (NAL/LM/MeTTa…) | Code has **20 capability specs** (`faculties/specs.ts`: inference, abduction, …, `perceive.formalize`, `judge.rubric`…) invoked via oracle seam; bundles appear only implicitly in profiles (`oracles[]`) and ports (`agent/metta-port.ts`) | Two-level model required (§1.5) — capability ≠ faculty |
| G15 | `kernel/reduce.ts` is the read side | Name collision: `kernel/reduce.ts` = term *simplification*; event folds are `log/replay-reducers.ts` (`CognitiveStateSnapshot`, `SNAPSHOT_VERSION=2`) | Rename concepts: TermReducer vs FoldRegistry (§1.8) |

**Reusable verbatim**: `Logic<T>` port; `Stamp`+`createDerivedStamp`; `BUDGET_RESOURCES` charge/refuse path (`src/budget/budget-resources.ts:30`); 12 law modules; `Truth.revision`; proposal lifecycle pure machine; Repertoire/Books/RUNGS/policies/sandbox; transcribed verifier truth table + drift test; bake-off/eval-set/calibration (`src/lm/system-one/`); VOI scheduler (`src/economy/{scheduler,utility-voi}.ts`, pure functions, deterministic); drivers (`src/drives/`); measurement plane (`packages/observe`, `src/log/DerivationLedger.ts`).

---

## 1. Perfected architecture (v2.1 spec)

### 1.1 Dependency DAG (the only legal import direction)

```
L0  @senars/kernel        types, stamp, truth algebra, budget arithmetic (port),
                          class engine, admission pipeline, fold registry, log port
L1  substrate ports       genome schemas (generated), faculty/capability specs,
                          logics port + engines, store ports, clock/id/rng (env)
L2  population adapters   faculties (bundles), admit/ + proposal/ + governance/,
                          economy, drives, self-tools, metta/lm ports
L3  profiles & apps       profile artifacts → composition root (src/cli, src/agent)
L4  external              immutable runner, human cosigner, peer kernels, UI
```
Rules: L(n) imports L(<n) only; kernel imports **no** cognitive names (belief/reward/truth are L2 table data); checks against this DAG are `import:boundary` + new `core:no-faculty` (S0).

### 1.2 Trusted admission — the transaction everything else hangs on

TODO15's `Proposal{source, trust, cost}` is **self-asserted** — a proposer can claim `source:'human'`, high trust, low cost. Perfected split:

```ts
// Kernel-side envelope: built by the ingress port from the authenticated caller
// frame, never from payload. Faculties receive a capability to submit, not fields to fill.
interface AdmissionEnvelope {
  seq: number;                 // kernel-assigned at commit
  correlationId: UUID;         // kernel-minted (idempotency key = hash(source, clientNonce))
  source: TrustedSource;       // 'human'|'peer:<id>'|'self-tool:<id>'|'faculty:<id>' — set by port auth
  ts: TimestampMs;             // kernel clock (env.ts Clock), never proposer-supplied
  schemaVersion: number;       // proposal schema major; migrators are artifacts
}
interface Proposal {
  envelope: AdmissionEnvelope;          // trusted, kernel-owned
  mutationClass: MutationClassId;        // declared; checked against effect manifest
  effects: EffectManifest;               // NEW: declared write/egress set (see below)
  payload: unknown;                      // opaque to kernel, schema-validated per class
  stampRefs: readonly UUID[];            // evidence lineage (S2a kinds ride here)
  justificationRefs: readonly UUID[];    // bake-off / shadow / CI evidence stamps
}
interface EffectManifest {               // the firewall becomes checkable
  writes: readonly PortId[];             // e.g. 'belief-truth', 'policy-weights', 'attention'
  egress: readonly PortId[];             // external calls/effects (action-class only)
  reads?: readonly PortId[];             // declared for audit, not enforcement
}
```

**Admission pipeline** (fail-closed at every stage; refusal = explicit event with reason):

0. **Schema** — payload validates against class schema (genome Zod, versioned; unknown major → refuse, old major → registered migrator).
1. **Class/effect check** — `effects.writes ⊆ allowedPorts(class)` and no barred cross-class pair in table (S2c). *Lying is contained*: state ports accept writes **only** via their gated handlers, which verify a committed admission event — a false manifest buys nothing because the port checks the event, not the claim.
2. **Trust floor** — `computeTrustProfile` (§1.4) ≥ class minimum for this source tier; source-tier floors (peer < self-tool < human) are table data.
3. **Budget reserve** — quote from operation→dimension table (`BUDGET_RESOURCES` + `control-budgets` scopes), reserve; charge on commit, release on refusal. Charge-or-refuse is atomic with commit (no overrun by construction).
4. **Validation tier evidence** — per class clock (§1.3): in-range check / runtime gates / bake-off parity stamp / shadow-CI receipt / external-runner verdict, as required.
5. **Policy bundle** — the 4 kernel gates as *stages* with distinct jobs (not one blob): budget→reserve check, perception→evidence stamping rules, reward→evidence-source rules (firewall applies via stage-1 effect check generically — reward is a source, not a special case), action→external-effect authorization (autonomy mode/dial, `NON_EXECUTING_MODES`).
6. **Commit** — exactly one state-log event appended (the `proposal/lifecycle.ts` commit discipline generalized); seq assigned; reducers fold it. Application to live state happens **only** as fold + port handlers downstream of commit.
7. **Refuse** — audit-log event (refusals fold into counters only, never state), reservation released, reason from shared taxonomy.

Concurrency: faculties propose concurrently; admission serializes by seq (single writer). Replay re-folds recorded seq/ts — determinism already supported by deterministic clock/id injection (`kernel/env.ts`) and `test:determinism`/`test:hermetic`.

### 1.3 Mutation classes — descriptor, not string

Class = row in the loaded table with kernel-read fields only (cognitive names are values, never kernel identifiers):

```ts
interface MutationClassDescriptor {
  id: string;                       // 'belief' | 'goal' | 'attention' | 'rule' | ...
  allowedPorts: readonly PortId[];  // effect-manifest ceiling (stage 1)
  barredFrom: readonly string[];    // class ids that may never write these ports
  protected: boolean;               // tier floor: cannot be lowered below kernel tier (K-C)
  reversible: boolean;              // revert contract required at registry
  clock: ClockId;                   // validation latency class (below)
  tierBySource: Partial<Record<SourceTier, AutonomyTier>>;  // cosign policy per class
  minTrust: number;                 // computed-trust floor (stage 2)
  evidenceKinds: readonly EvidenceKind[];  // kinds this class may mint/consume
  standingPolicy?: StandingPolicyId;       // §1.7 for artifact classes
}
```

Clocks (validation latency × tier), as data: `ms` attention/reflex (in-range, auto) · `sec` beliefs/goals (runtime stages 0–3+5) · `hours` heads/knobs (bake-off+calibration, sandbox tier) · `days` rules/projections/patches (shadow worktree, governed tier) · `weeks` kernel/policy (law battery+replay, external+human). VOI scheduler (`economy/scheduler.ts` pure functions) allocates across clocks; no cron outside budget accounting.

Classification principle for new classes: **write-set × reversibility × blast radius × evidence sensitivity** — a class earns existence only if its row differs on ≥1 axis.

### 1.4 Evidence contract — formalized

**Stamp v2** (additive, replay-compatible): keep `{id,ts,parents,derivation,evidence}`; add
`evidenceRefs: readonly EvidenceRef[]` where `EvidenceRef { kind, originStampId, via?: projectionId }`, deduplicated, inherited through `createDerivedStamp`/`mergeStamps` (lineage unions; **confidence never unions**). Old stamps decode as `kind:'unknown'` at lowest ceiling; kinds declared in genome defs, seeded from `SOURCE_QUALITY` + `projection-derived:<id>`.

**EvidenceVector** (per claim/artifact, sparse): `Partial<Record<EvidenceKind, TruthValue>>` — revisions happen **within** a kind; cross-kind collapse to a scalar happens only at a declared query point with the collapse rule stamped into the result. This is the MeTTa never-union-on-similarity arbiter generalized.

**TrustProfile (computed, §stage 2)**:
```
ceiling(kind)        = trustTable[kind]                    // generalizes SOURCE_QUALITY_CONFIDENCE
chainFactor(chain)   = Π projectionCeiling(p)              // each ≤ 1, artifact-carried
trust(claim)         = min over supporting kinds of ceiling(kind) × chainFactor(its chain)
```
Projection transform law: `c_out ≤ ceiling(rule) · c_in` and `kinds_out ⊆ kinds_in ∪ {projection-derived:rule}`; partiality: condition false ⇒ **no stamp minted**, typed refusal (projections are partial functions, never casts).

**K9 (no laundering) — three checkable clauses**, law `projection-no-laundering` + standing guard:
1. *Confidence*: output confidence ≤ ceiling-composed input confidence (recompute from declarative params, §D7).
2. *Kinds*: output evidence-kinds ⊆ ancestor kinds ∪ declared derived-kind.
3. *Independence*: supporting stamps contain no descendant of the claim itself (cycle/self-evidence check over stamp DAG; traversal memoized, depth-bounded by `evidence`).

**Declarative spec / handler split (D7)** — applies to projections *and* `RuleAST` (`logics/port.ts`):
spec artifact `{id, version, digest, conditionAST, truthParams{ceiling, fnName|tableRef}, fragment}` (admitted, revertable) + handler (code: `project()` closure / truthFn impl) registered with matching digest. `VerifierProjectionEngine` + transcribed `VERIFIER_TRUTH_TABLE` is the independent recomputation path for term projections; cross-logic projections get the same treatment (second implementation of truth transform from params only). Legacy closure projections: grandfathered by pinning handler digest + extracting params; condition-closure projections are honestly marked `unverified-spec` until rewritten declaratively — integrity reports the count.

**Logic port v2 additions** (`logics/port.ts`): `capabilities` (ops offered), `fragment` (translatable term subset, per direction), `codecFidelity` (round-trip law ref), `verifierRef` (checker-manifest id, §1.9). NAL/Axiomatic/Fuzzy implement unchanged semantically; additions are metadata + verifier pointers.

### 1.5 Faculties — two levels, finally separated

- **Capability** = one of the 20 specs in `faculties/specs.ts` (`FacultySpec{name, oracleOperation, fallback, …}` — keep, it's good).
- **Faculty (bundle)** = provider artifact manifest binding capabilities to cost/trust/isolation:

```ts
interface FacultyManifest {           // admitted artifact, class 'faculty'
  id: string; version: string; digest: string;
  provides: readonly CapabilityName[];         // subset of specs it implements
  costModel: BudgetQuoteShape;                 // per-call dims (kernel quotes, §1.2 stage 3)
  trustCeiling: number;                        // ≤ min ceiling of its evidence kinds
  degradeTo: string | null;                    // next FacultyManifest id (replaces degrade())
  isolation: 'in-process' | 'subprocess' | 'remote';
  egress: readonly PortId[];                   // declared; enforced by ports
}
```
`degrade()` semantics: budget exhaustion / oracle failure ⇒ proposer emits admission proposal binding the `degradeTo` manifest (fallback registry entries become manifests' terminal bindings). Shedding is stage-1–6 identical to any admission — graceful degradation is a theorem, and *absence* of a faculty is a tested state (capability unbound ⇒ typed refusal, never silent fallback). Engine (`faculties/engine.ts`) resolves capability→faculty via the **binding table artifact** (class policy), so removing/swapping a faculty is an admitted registry change, not a code edit. Human/peer/self-tool are manifests too: human (ceiling high, bandwidth = rate-limit in cost model, output kind = cosignature), peer (remote isolation, ceiling capped by `PEER_AGENT` kind, artifacts enter sandboxed tier), self-tool (the 8 tools in `tools/adapters/self/`).

### 1.6 Artifact system — one registry, three ancestors

Unify (S2d): **Repertoire** is the population registry — migrate its in-memory `Map` to a **fold** over `AdmissionEvent`s (it already emits them; `rollback` exists), split `Artifact.truth` into `payloadTruth` (content) vs `standing` (§1.7). **GovernanceArtifacts** become the protected tier of the same registry (`protected:true` classes). **RuleTable revert** becomes the generic `revert(revision)→event` contract. Status vocabulary merges RUNGS = `admit/lifecycle` phases = Repertoire statuses into one genome list: `candidate→validated→admitted→active→review→demoted→retired` (+`quarantined`). Books/packs: import = `books-re-fold` path — each entry re-proposed through §1.2 (peer books land sandboxed); export = Book snapshot + `.sbook` serialization (new, canonical-JSON via `kernel/terms/canonical.ts` digest rules). Naming: `proposal/lifecycle.ts` = pre-admission judge/commit (keep name); `admit/lifecycle.ts` = post-admission rung manager (rename to `rungs-manager` in S2d to end the collision).

### 1.7 Standing algebra — the keystone, made computable

Outcome evidence schema: `{artifactId, episodeId (independenceKey), outcome:'success'|'failure'|'neutral', weight, stampRefs}` — emitted by ledger/eval ports, stamped per §1.4.
```
initialStanding   = (f0,c0) from justification evidence kind, e.g. bake-off parity ⇒ kind 'shadow' ceiling
revise(standing, outcomes):
  group by episodeId  → within group keep strongest single outcome (correlated evidence counts once)
  order deterministically by event seq
  fold: standing = Truth.revision(standing, outcomeTruth)
        outcomeTruth.c = weight × ceiling(kind) × independenceDiscount(ancestors∩artifactLineage ≠ ∅ ⇒ 0)
demote  when exposure(f) < demoteAt      revert-proposed when < revertAt   (hysteresis gap, policy data)
quarantine on verifier disagreement (drift) regardless of standing
```
Properties to law-test: monotonicity in independent positives, commutativity/associativity inheritance (`revision-laws`), K9-clause-3 (self-evidence contributes 0). Successor-generation proposes demote/revert (S4) — standing never mutates outside revision+admission.

### 1.8 Log, folds, views (read side, completed)

One append-only **state log** (committed events; source of truth) + **audit log** (refusals, counters) — today split across `DerivationLedger`/`GateEventLedger`/`KernelLedger`; converge behind the log port, implementations stay. **FoldRegistry** (renamed from replay-reducers; `kernel/reduce.ts` stays TermReducer): fold contract `{id, version, inputTypes, stateSchemaDigest, apply(event,state)→state}` deterministic & pure; snapshots are versioned caches (`SNAPSHOT_VERSION` discipline exists), never authoritative. **Views** = folds + `asOfSeq` + state digest (reproducible reads); lenses = named view filters (profile field, read-only). Raw content never enters the log: content-addressed vault keyed by digest, stamps reference digests, redaction/expiry are events (privacy row, §3).

### 1.9 Verifier independence — checker manifest

Every graded surface registers a **checker manifest** `{surface, checkerArtifactId, importScope, vectorSetDigest}`; integrity verifies (a) import-graph disjointness (deps-direction machinery), (b) vector coverage, (c) drift test green (transcribed-table pattern: `verifier-truth-table.ts` + `verifier-drift.test.ts`). Instances: kernel→external runner, each Logic→transcribed verifier, projections→params-only recomputation, heads→frozen eval set, code→CI outside write scope, standing→independent outcome kinds. Import-disjoint is necessary, not sufficient — (b)+(c) are the sufficiency half.

### 1.10 Failure modes (all fail-closed, all explicit)

| Failure | Behavior |
|---|---|
| Faculty crash / LM absent | capability unbound → typed refusal, or admitted degrade binding |
| Budget exhausted mid-plan | per-step charge-or-refuse; partial results already committed stand; plan proposal refused with reason |
| Projection condition false / unverifiable spec | refusal, no stamp; unverified-spec count reported |
| Verifier drift on artifact | quarantine event; standing frozen; revert proposed |
| Stamp DAG cycle attempt | merge refused at kernel (parents must pre-exist) |
| Replay hash mismatch | halt, no new admissions (fail-closed) until operator event |
| Peer book import | sandboxed tier; shadow-run (`tools/adapters/self/shadow-run.ts` pattern) before activation |

---

## 2. Decisions & open questions

**Locked**: **D1** layers≠folders (§1.1). **D2** genome defs = single declaration site; generated files never hand-edited. **D3** kernel names no cognitive concepts. **D4** CI triggers stay manual until S5 decision. **D5** integrity incremental per phase. **D6** *move-once*: S1 scaffolds `@senars/kernel` as façade; physical file moves happen after S2 interfaces freeze (stamp/truth/admission) to avoid double-churn. **D7** declarative spec/handler split for all admitted rules/projections. **D8** trusted envelope: source/trust/cost never proposer-asserted (§1.2). **D9** Repertoire-as-fold; no new artifact registry.

**Open (◆ = blocks its phase)**: Q1 ◆ kernel file set for package (S0 ADR). Q2 ◆ Stamp v2 additive field vs schema bump — additive chosen above, needs replay-migration proof (S2a). Q3 protection-table signing root (S1). Q4 human cosign surface CLI/PR (S5). Q5 clock/standing thresholds initial values (S4, policy data). Q6 `.sbook` serialization format: canonical JSON vs CBOR (`cbor-x` already a dep) (S2d). Q7 legacy closure-projection rewrite budget: how many grandfathered `unverified-spec` tolerated at S2 exit? (S2e sets number).

---

## 3. Phases (exit gate green before next phase; full test output always)

### S0 — Characterize & freeze (no behavior change)
- [ ] S0.1 Kernel+admit inventory: every file in `src/kernel`, `src/admit`, `src/proposal`, `src/governance` — exports, outward imports, verdict. Known G1 violations listed. → ADR (Q1) + freeze list + kernel LOC budget baseline.
- [ ] S0.2 `scripts/core-no-faculty.ts` cloned from `core-no-lm.ts` pattern over `scripts/lib/codegen/layer-boundary.ts`; register in `gates-consolidated.ts` architecture group; warn-mode until burn-down empties.
- [ ] S0.3 K1–K9 map (`docs/kernel-invariants.md`): law/gate/test/missing per invariant; K6 audit spec = checker-manifest disjointness scan reusing `deps-direction.ts`.
- [ ] S0.4 Regenerate `docs/GATE_AUDIT.md` from code (4 kernel gates, log writers enumerated, proposal-lifecycle commit as sole writer candidate).
- [ ] S0.5 `scripts/integrity.ts` + `senars integrity` stub aggregating existing scans (ungated writes via `attention:write-surface`/`proposal:protocol` patterns, claims-without-tests via capability-manifest, self-grading overlap). Non-blocking group first.
- **Exit**: boundary scans report with committed burn-down · `pnpm check` green · integrity prints baseline.

### S1 — Kernel package (façade first, D6)
- [ ] S1.1 `packages/kernel/` `@senars/kernel` scaffold (tsdown pattern from `packages/ui-webllm`), exports-audit + `pack:nars` wiring. Package re-exports `src/kernel` subset; root imports via package name behind adapters.
- [ ] S1.2 Seam cuts: `env.ts` faculty-type → kernel-owned port; `index.ts` bag/log/memory re-exports → façade/adapters; ledger/replay depend on log **ports**.
- [ ] S1.3 Zero-cognitive-dep scan over package (faculties/lm/logics/nar/metta = 0).
- [ ] S1.4 K8 bench `tests/kernel/pure-kernel.test.ts`: empty profile admits (via human-manifest stub), charges, records, derives nothing; `verifyAllLaws` green.
- [ ] S1.5 ADR process (`docs/adr/`): kernel change = ADR + law battery + replay equivalence.
- **Exit**: standalone build · zero-dep scan · K8 bench · `pnpm check` green.

### S2 — Evidence contract + artifact unification (centerpiece; sub-steps strictly ordered)
- [ ] **S2a Stamp v2** (§1.4): `evidenceRefs` additive; `createDerivedStamp`/`mergeStamps` lineage rules; snapshot/replay compat (old = `unknown` kind); stamp-causality law extended. Bench: replay-hash unchanged on legacy fixtures.
- [ ] **S2b Trust computation**: trust table in genome defs (generalizes `SOURCE_QUALITY_CONFIDENCE`); kernel `computeTrustProfile(stampRefs, chain)`; migrate `confidenceCeiling` consumer (`KernelPerceptionGate`). Property tests: ceiling monotonicity, chain-factor ≤ input always.
- [ ] **S2c Class engine + effect manifest** (§1.2/1.3): genome class table (incl. reward→truth bar as row, protected flag, tierBySource); kernel engine checks effects⊆ports; migrate 4 firewall sites (G4) + `GovernanceSpine`/risk-verdict as policy-bundle stage; ports enforce committed-event writes.
- [ ] **S2d Artifact unification** (§1.6): Repertoire→fold over log events (Map becomes cache), split payloadTruth/standing, one status vocabulary (genome), governance kinds = protected tier, generic revert contract from rule-table pattern, Book export/import via re-fold + `.sbook` serialization (Q6), rename `admit/lifecycle.ts`→`rungs-manager`.
- [ ] **S2e Projections**: spec/handler split (D7) for both engines — cross-logic (`logics/projections.ts`) and term (`admit/projections.ts`); ceilings + fragment + partiality; registry-admitted only (builtins grandfathered w/ handler-digest pinning, Q7 budget); law `src/verification/laws/projection-no-laundering.ts` (3 clauses §1.4) wired into `laws/index.ts`+`entry.ts`; extend `gate:cross-engine-agreement`.
- **Exit**: every kind admits/reverts via one path (contract test) · K9 law + laundering-refusal bench green · no kernel file names a cognitive class (scan) · `pnpm check` + `gate:architecture` green.

### S3 — Faculty manifests, profile matrix, shedding
- [ ] S3.1 `FacultyManifest` + binding-table artifact (§1.5); wrap fallback registry as terminal degrade bindings; engine resolves via binding.
- [ ] S3.2 Profile schema-as-data reconciling `logic/coprocessor/agent/device` → target six (pure-kernel, reflex/edge, coprocessor, companion, auditor, research) as genome artifacts; empty legal.
- [ ] S3.3 Six CI cells `tests/profiles/<name>.test.ts` (boot→golden tasks→laws→replay hash); coprocessor cross-loads another profile's faculties.
- [ ] S3.4 Degradation bench: budget exhaustion ⇒ admitted degrade events, invariants hold, no silent swap (assert via log scan).
- **Exit**: six cells green incl. pure-kernel · degradation bench green.

### S4 — Couple the loop (standing = belief)
- [ ] S4.1 Standing updater (§1.7) in repertoire fold: outcome grouping by episode, independence discount, hysteresis thresholds as policy data (Q5); law tests (monotonicity, self-evidence=0).
- [ ] S4.2 Demote/revert proposals from `successor-generation` rewired through `proposal/lifecycle` judge (G9); A/B+auto-rollback (`admit/policies.ts`) as validation tier for heads/knobs.
- [ ] S4.3 One bundle/credit pipeline: dialogue/arcade/bot/self-improve → grader → labels (`label-sources.ts`) + RLFP + reputation + schema scores.
- [ ] S4.4 Clocks via VOI scheduler (data table §1.3); drives default-on (capture/retrospect); `control-budgets` green throughout.
- [ ] S4.5 Fit J re-run: frozen eval-set (reaction rows excluded), pre-registered matrix published incl. negatives; baselines gate-free.
- [ ] S4.6 Integrity completion: standing-receipt coverage, unverified-spec count, declaration count metrics live; wired into self-patch reward.
- **Exit**: week-unattended run, every learned artifact receipted + standing revised · standing-laundering bench refused · coverage matrix public.

### S5 — External governance & self-hosting
- [ ] S5.1 Kernel class row (§1.3): external runner + human cosign + law battery + replay equivalence (table+runner only, zero engine code).
- [ ] S5.2 Immutable runner job outside write scope (from manual `ci.yml`, G10) issuing stamp-kind `external-runner` evidence.
- [ ] S5.3 First governed self-merge with log receipt, replayable from genesis.
- [ ] S5.4 Dogfood: successor of this plan proposed inside the system (`commands/self.ts`, PLAN.SELF.MANAGE) — TODO15's "document unnecessary" criterion, literal.
- [ ] S5.5 D4 decision: push/PR CI triggers on/off, recorded.
- **Exit**: one self-merge receipt + integrity report · successor authored in-system.

### Parallel — access (NEXT.3; depends only on S1+S3)
Publish `@senars/kernel`/`@senars/ui`/MCP · `npx senars` · browser playground (edge profile) · Docker · 3-minute coprocessor video (script = S3.3 cell).

---

## 4. Integrity — operationalized (§5 TODO15: ideal → query → target)

| Ideal | Query (source) | Target |
|---|---|---|
| Integrity | writes without admission event (log scan) + claims w/o tests (manifest) + self-grading (checker-manifest overlap) | 0/0/0 |
| Cohesion | components outside {faculty,policy,fold} kinds (registry scan) | 0 |
| Consistency | declarations per concept (genome scan) | 1 |
| Trust | graded↔grader manifest overlap | disjoint |
| Flexibility | profile matrix cells green (S3.3) | 6/6 |
| Boundedness | overrun events (budget ledger) = 0; degrade bench green | 0 |
| Auditability | replay hash match rate | 100% |
| Evolvability | self-merges w/ receipt; revert contract test | ≥1, green |
| Honesty | claims-w/o-tests; negatives recorded (S4.5) | 0, yes |
| Portability | kernel cognitive imports (S1.3 scan) | 0 |
| Privacy | raw-text payloads in log (scan); egress violations | 0 |
| Simplicity | kernel LOC vs S0 budget; unverified-spec count | ≤budget ↓ |

## 5. Risks, non-goals, honest limits

Risks: stamp-DAG trust traversal cost (memoize + depth bound, bench in S2b) · legacy closure-projection conversion scope (Q7 cap, honest counting) · codemod churn from package move (D6, exports-audit guard) · admission overhead (S3.4 must stay inside control-budget scopes) · solo-maintainer load (kernel smallness + LOC tripwire) · AGPL friction (parallel publish early).
Non-goals: no new cognitive logic; no UI redesign beyond TODO11/12; no distributed kernel/Python bridge; no benchmark gaming.
Honest limit: win = governance/auditability/continuity/cost, not raw capability vs frontier LLMs. Fit J (S4.5) separate and required.

## 6. Definition of done — demo script (TODO15 §8, executable)

1. Budget pressure → degrade **event** (S3.4), invariants hold.
2. Peer Book imported → entries re-folded sandboxed (S2d); one artifact promoted via bake-off+shadow (S4.2).
3. Artifact standing revised by independent outcomes via `Truth.revision`; a self-evidence laundering attempt contributes 0 (S4.1) — integrity shows it.
4. Standing crosses revert threshold → revert proposed, admitted, replayed from genesis to identical hash.
5. `senars integrity` prints §4 zeros; kernel changed only via S5.3 receipt.
6. Next plan revision is proposed by the population itself (S5.4) — this document is deleted. One kernel. One loop. Many clocks.
