# TODO15.plan.md — Actionable Plan for TODO15 (v2.0: One Kernel, One Loop, Many Clocks)

**Source**: `TODO15.md` (SeNARS Redesign v2.0) · **Status**: PLAN, not started · **Idiom**: spec → phases → benches → CI gates (per TODO15 §6)
**Thesis**: extraction-heavy, not invention-heavy. The architecture is already emergent in
`src/{kernel,logics,faculties,economy,verification}`; this plan **names, bounds, freezes, and couples** it.
Strangler migration inside the current repo — explicitly not a big-bang rewrite (not "senars13").

---

## 0. Ground truth — corrections to TODO15 v2.0 claims (verified against tree)

TODO15 §0/§2 claims several pieces are "already built". Most are; the gaps below change the work. **Do S0 characterization before freezing anything.**

| # | TODO15 claim | Verified state | Plan consequence |
|---|---|---|---|
| G1 | Kernel is a clean frozen set | `src/kernel/` = 39 `.ts` files, ~7,926 LOC (incl. `terms/`), but `src/kernel/index.ts` re-exports `../bag/index`, `../log/replay-reducers`, `../memory/pressure/index`; `src/kernel/env.ts:9` imports `FacultyRegistry` type from `../faculties/specs`; `replay-compat.ts` imports `../log/*`, `../memory/*` | Freezing as-is freezes violations. S0/S1 must first cut these seams (invert `env.ts`, move re-exports to adapters) |
| G2 | `degrade(): Faculty \| null` exists (`faculties/fallback.ts`) | **No `degrade` symbol exists.** `src/faculties/fallback.ts` is a `FacultyFallback[]` registry of deterministic pure-NAL alternatives used on oracle failure (`src/faculties/engine.ts`) | `degrade()` is **new protocol** wrapping the fallback registry, not a rename. S3 |
| G3 | `src/verification/laws/` holds K1–K9 | 12 law modules exist (`budget-conservation`, `gate-fail-closed`, `stamp-causality`, `revision-laws`, `truth-algebra`, …) — i.e. K3/K7/K9-partial. K1, K4, K5, K6, K8 have **no** law module; K9's projection half does not exist | S0 maps K1–K9 → module-or-gate-or-test; only then "promote" |
| G4 | Firewall is one row away | Firewall today is scattered: `KernelRewardGate` (`epistemic-firewall` policyId/violation), `src/focus/GameFocus.ts:540` comment+check, `REWARD_TARGET_TYPES` in genome defs, `src/ports/decision.ts:61` axis. **No `MutationClass` type anywhere** | S2 creates the class table and migrates all four sites onto it; "one row" is the *end* state |
| G5 | `TrustProfile` computed from stamp evidence-kinds | **No `TrustProfile` type; `Stamp` has no evidence-kind field** — `{id, ts, parents[], derivation[], evidence:number}` (`src/kernel/stamp.ts`). Seed exists: `SOURCE_QUALITY_CONFIDENCE` (genome defs → `src/generated/schemas.ts:295`) + `confidenceCeiling()` used by `KernelPerceptionGate` | S2 must extend `Stamp` (evidence kinds) + replay/snapshot compat **before** TrustProfile computation is possible |
| G6 | Projections are admitted artifacts | `ProjectionEngine` (`src/logics/projections.ts`) holds a private `rules[]` array, hardcoded registrations in constructor, `register()`/`project()` — no version/digest/ceiling/admission fields. Docstring claim ("admitted rules, not casts") is aspirational | S2 adds envelope fields + admission path; treat docstring as spec, not fact |
| G7 | Artifact registry/revert exists | `src/governance/artifacts.ts` `GovernanceArtifactRegistry` covers only 8 governance kinds, `immutableByAgent: z.literal(true)` — the opposite of population artifacts with standing. Revert exists only as prototype: `RuleTableArtifact.revert(revision)` (`src/rules/impls/rule-table.ts:313`) + simplified `git revert` in `src/admit/admission-machinery.ts:312` | S2 generalizes the rule-table pattern into one contract; governance artifacts become the protected tier, not the whole registry |
| G8 | `successor-generation.ts` is the flywheel producer | `src/economy/learning/successor-generation.ts` generates *economy task* successors (goal/belief/skill/faculty/rule/plan), not artifact proposals. No wiring to standing exists | S4 wires it (via `src/proposal/lifecycle.ts` + `src/governance/proposal-router.ts`); do not assume it |
| G9 | `senars integrity` (§5) computes per run | **No integrity command exists** (CLI: `src/commands/{core,episodes,lm,memory,nar,self}.ts`, `src/cli/`). Host exists: `scripts/gates-consolidated.ts` (9 gate groups) + ~45 `scripts/*.ts` gates already in `.github/workflows/ci.yml` | Build `integrity` incrementally from S0 over existing gate scripts; big-bang in S5 is an anti-goal |
| G10 | Profiles are instances `{faculties[], …}` | `src/profiles/index.ts` has *different* kinds: `logic`, `coprocessor`, `agent`, `device`. Proposal kinds are also split 3 ways: `PROPOSAL_KINDS=['content','rule']`, `SELF_IMPROVEMENT_KINDS` (8), `GOVERNANCE_ARTIFACT_KINDS` (8) — all genome-generated (`src/formats/genome/defs.ts` → `src/generated/schemas.ts`) | S2/S3 reconcile vocabularies at the genome single-declaration site, never by editing generated output |
| G11 | Kernel package `@senars/kernel` | `pnpm-workspace.yaml` = `ui, ui-contract, observe, packages/*`; `packages/` holds only `tsconfig`, `ui-*`, `vite-config`. Root `package.json` carries all deps | S1 adds `packages/kernel/` (workspace glob already covers it) |
| G12 | `docs/GATE_AUDIT.md` is the K2 baseline | Stale: documents `nar/src/gates/*` and "BudgetGate MISSING"; reality is `src/kernel/Kernel{Perception,Action,Reward,Budget}Gate.ts` + `GATE_NAMES` (4) in genome defs | S0 re-audits from code; regenerate the audit, don't extend the stale text |
| G13 | CI gates enforce the invariants | `.github/workflows/ci.yml` is **`workflow_dispatch` only** (manual). ~40 gate runs exist (`core:no-lm`, `import:boundary`, `proposal:protocol`, `rules:loaded-data`, `gate:*` battery, …) but none run on push/PR | External-runner work (S5) starts from this fact; re-enabling triggers is a separate explicit decision (D4) |

**Assets that are real and should be reused verbatim**: `Logic<T>` port + NAL/Axiomatic/Fuzzy
(`src/logics/port.ts`, `src/logics/{nal,axiomatic,fuzzy.ts}`); `Stamp` + `createDerivedStamp`/`mergeStamps`
(`src/kernel/stamp.ts`); `BUDGET_RESOURCES` grant/charge/refuse path (`src/budget/budget-resources.ts:30`);
12 law modules; `Truth.revision` (`src/kernel/truth.ts`) + `revision-laws.ts`; bake-off/eval-set/calibration
(`src/lm/system-one/{bakeoff,eval-set,calibration}.ts`); VOI scheduler (`src/economy/{scheduler,utility-voi}.ts`);
`scripts/core-no-lm.ts` + `scripts/lib/codegen/layer-boundary.ts` pattern; `scripts/gates-consolidated.ts`.

---

## 1. Architecture decisions locked by this plan

- **D1 — Layers, not folders.** Constitution = frozen *machinery* + protected-status guarantee; substrate = ports; population = everything else. Folder moves follow the boundary, never precede it.
- **D2 — Single declaration site.** All shared vocabularies (mutation classes, trust table, proposal/artifact kinds, profile schema) are declared once in `src/formats/genome/defs.ts` and regenerated to `src/generated/schemas.ts`. Hand-edits to generated files are rejected by `schema:drift` / `generated:artifacts` gates (already in CI).
- **D3 — Kernel names no cognitive concepts.** Kernel engine knows "protected class" and "barred cross-class write" only. `belief/goal/reward/truth` strings live in the *loaded table* (population side: `src/governance/` or `src/budget/`), never in `src/kernel/`.
- **D4 — CI triggers stay manual until S5.** Re-enabling push/PR CI is decided at S5 gate, not smuggled into S0–S2.
- **D5 — Integrity is incremental.** Every phase lands the metrics it makes computable; `senars integrity` reporting zeros is an S4/S5 exit, not an S0 deliverable.

### Open questions to resolve at the phase shown (blockers marked ◆)

| ID | Question | Resolve in |
|---|---|---|
| Q1 ◆ | Exact kernel file set: do `terms/`, `truth.ts`, `stamp.ts`, `reduce.ts`, `step.ts`, `cycle-driver.ts` belong inside `@senars/kernel`, or stay root with port adapters? | S0 inventory → ADR |
| Q2 ◆ | `Stamp` evidence-kind representation: additive optional field vs versioned schema bump? Must survive `replay-compat.ts` + snapshot migration | S2a design note |
| Q3 | Protection storage: protected-class rows loaded from genome table, or filesystem/registry-signed? (Who signs the table that says who may sign?) | S1 ADR |
| Q4 | Human cosignature surface for kernel tier: CLI prompt, PR approval, or both? | S5 |
| Q5 | Clock thresholds (demotion/revert cutoffs, bake-off minima) are policy data — who owns initial values? | S4 |
| Q6 | AGPL/publish sequencing for `@senars/kernel` vs parallel access track | Parallel |

---

## 2. Phased execution

> Each phase: exit gate must be green before the next phase starts. Run gates with full output (never `tail` test output).
> Baseline suite for every phase: `pnpm check` (= typecheck + lint + exports:audit + test:unit), `pnpm gate:architecture`.

### S0 — Characterize & freeze *(no behavior change; makes the boundary measurable)*

**Goal**: a committed freeze list and green boundary scans, so S1 extraction is mechanical.

- [ ] **S0.1 Kernel inventory** — script or doc table listing every `src/kernel/*.ts` (+`terms/`) file: exports, imports outside kernel, cognitive-dep verdict. Known violations to record: `env.ts→faculties/specs`, `index.ts→bag/log/memory` re-exports, `replay-compat.ts→log/memory`, `KernelLedger.ts→@senars/log/*`, `source-reputation.ts→zod`. Output: `docs/adr/` ADR + freeze list (resolves Q1).
- [ ] **S0.2 `core:no-faculty` gate** — clone `scripts/core-no-lm.ts` pattern (`scripts/lib/codegen/layer-boundary.ts` scan): fail on any cycle-path/kernel import of `src/faculties/**` (value or type, static or dynamic). Register as `pnpm core:no-faculty`; add to `scripts/gates-consolidated.ts` `architecture` group + CI step. *Expect red initially* → burn-down list = S1 task list; gate lands in `warn`-report mode first, hard-fail when list empties.
- [ ] **S0.3 K1–K9 mapping table** — `docs/kernel-invariants.md`: each K → existing law module / gate script / test / **missing**. Missing (expected): K1 (S0.2), K4 (policy table, S2), K5 (registry contract test, S2), K6 (independence audit — new scan reusing `scripts/deps-direction.ts` import-graph machinery: graded↔grader overlap disjoint), K8 (pure-kernel bench, S1), K9-projection (new law, S2).
- [ ] **S0.4 Re-audit gates** — regenerate `docs/GATE_AUDIT.md` from code (4 kernel gates in `src/kernel/Kernel*Gate.ts`, writers of the log enumerated). Close or explicitly waive every criterion; waivers become S1/S2 tasks, not prose.
- [ ] **S0.5 Integrity skeleton** — `scripts/integrity.ts` + `senars integrity` command stub (`src/commands/`) aggregating *already-existing* scans only: ungated-mutation count (from S0.4), claims-without-tests (TODO/docs scan), self-grading paths (deps-direction overlap). Wire into `gates-consolidated.ts` as a reported (non-blocking) group. Metrics added per phase per D5.
- [ ] **S0.6 Freeze commit** — pin kernel version marker + freeze list file; any post-freeze kernel edit requires the S5 maximal-cost path (until then: PR + law battery, recorded manually).

**Exit gate**: `pnpm core:no-faculty` reports (burn-down list committed) · K-mapping doc merged · GATE_AUDIT regenerated · `pnpm check` green · `senars integrity` runs and prints its (non-zero) baseline.

### S1 — Kernel package `@senars/kernel`

**Goal**: standalone, zero-faculty, zero-cognitive-dep kernel; K8 pure-kernel profile lands.

- [ ] **S1.1 Package scaffold** — `packages/kernel/package.json` (`@senars/kernel`), build config mirroring `packages/ui-webllm`/`observe` (tsdown + `tsconfig.build.json` pattern), added to `scripts/exports-audit.ts` roots and `pnpm pack:nars` output.
- [ ] **S1.2 Seam cuts** (strangler: package re-exports from `src/kernel/` first, then files move):
  - `env.ts`: replace `FacultyRegistry` import with a kernel-owned port type (interface in kernel, adapter in faculties) — resolves the one direct faculty leak.
  - `index.ts`: drop `bag/log/memory` re-exports → move to root facade/adapters (`src/facade/` habit); kernel index exports kernel only.
  - `KernelLedger.ts`/`replay-compat.ts`: depend on log/memory **ports** (`src/log/store.ts` interfaces, `src/kernel/reduce.ts` registry), not implementations.
- [ ] **S1.3 Zero-dep proof** — extend S0.2 scan to `packages/kernel/**`: zero imports from `faculties/`, `lm/`, `logics/`, `nar/`, `metta/`; deps allowlist = stdlib + kernel-internal only.
- [ ] **S1.4 K8 bench** — `tests/kernel/pure-kernel.test.ts`: empty profile admits a proposal, charges budget (`BUDGET_RESOURCES` path), records event in log, derives nothing; all law modules pass on the resulting empty derivation record (`verifyAllLaws`, `src/verification/laws/entry.ts`).
- [ ] **S1.5 ADR process** — `docs/adr/` template + rule: kernel changes = ADR + full law battery + replay-equivalence run (`test:determinism`, `persistence:replay`) recorded in the ADR. Freeze-via-cost-gradient (TODO15 §1.4) is *policy at this tier* until S5 mechanizes it.

**Exit gate**: standalone `pnpm --filter @senars/kernel build` green · zero-dep scan green · pure-kernel bench green · `pnpm check` green with root importing kernel via package name.

### S2 — Evidence contract + artifact unification *(the centerpiece)*

**Goal**: projections as admitted artifacts; TrustProfile computed; one envelope/registry/revert; K9 law. Sub-steps are ordered — S2b is impossible before S2a.

- [ ] **S2a Stamp evidence kinds** (Q2) — extend `Stamp` with evidence-kind lineage (kinds declared in genome defs, seeded from `SOURCE_QUALITY`: PRIMARY/SECONDARY/GENERAL/TERTIARY/LLM_PRIOR/PEER_AGENT/SELF_METTA + projection-derived). `createDerivedStamp`/`mergeStamps` compose kinds (merge = union of *provenance*, never of *confidence*). Replay/snapshot compat: old stamps decode with kind=`unknown` at lowest ceiling; `verifyReplayStateHash` must still pass (`src/kernel/replay-compat.ts`, `src/log/snapshot.ts`). Benches: stamp-causality law extended to kinds.
- [ ] **S2b TrustProfile computation** — new kernel machinery function (composition only, no cognitive names): `computeTrustProfile(stamp, projectionChain, trustTable) → ceiling`, where trustTable generalizes `SOURCE_QUALITY_CONFIDENCE` (genome defs → generated) and `confidenceCeiling()` (`src/schemas/truth.ts`) is its first consumer migrated. `Proposal.trust` (`src/schemas/proposal.ts` envelope, genome `PROPOSAL_KINDS` extended: `belief|goal|attention|rule|head|knob|projection|patch|profile|policy|…`) becomes computed-at-admission, not proposer-asserted. Migration: `KernelPerceptionGate` stops trusting caller-supplied quality where a stamp exists.
- [ ] **S2c Mutation-class engine + firewall-as-row** — kernel: class-table type + `admit(proposal, class)` check (disjoint classes, barred cross-class writes, protected rows un-removable below kernel tier). Population table (genome defs): classes + the `reward→truth` bar + autonomy tiers (`AUTO_MERGE/CREATE_PR/REQUIRE_HUMAN_REVIEW/REJECT` seed exists in `GOVERNANCE_*`). Migrate the 4 scattered firewall sites (G4) onto the table: `KernelRewardGate`, `GameFocus`, `ports/decision.ts`, genome `REWARD_TARGET_TYPES`. Default policy bundle = the 4 gates (`GATE_NAMES`).
- [ ] **S2d Artifact unification** — one envelope `{id, kind, version, digest, admission{event,tier,cosigners}, standing, ledger}` in genome defs; registry in `src/governance/` generalizing `GovernanceArtifactRegistry` (governance kinds become the protected tier of the same registry, `immutableByAgent` retained there). **Revert contract** generalized from `RuleTableArtifact.revert()` (`src/rules/impls/rule-table.ts:313`): every kind implements `revert(revision) → event`; kinds migrated in order: rules → heads (`src/lm/system-one/`) → knobs/strategies → schemas → projections → packs (`.sbook` — note: no pack code exists yet; envelope first, format second) → patches. Ledger + bisect (`src/log/DerivationLedger.ts`) attached to all.
- [ ] **S2e Projections as artifacts + K9 law** — extend `ProjectionRule` (`src/logics/projections.ts`): `version, digest, confidenceCeiling, admissionRef`. Registration path: `ProjectionEngine.register` accepts only registry-admitted rules (builtins grandfathered via one recorded admission event each). New law `src/verification/laws/projection-no-laundering.ts` (exported via `laws/index.ts`, run by `entry.ts`): for every registered projection, `confidence(out) ≤ ceiling · confidence(in)` and output stamp evidence-kinds ⊆ input kinds ∪ {`projection-derived:<ruleId>`} — never merged upward. Cross-logic agreement bench: NAL↔Axiomatic↔Fuzzy round-trips within ceilings (`gate:cross-engine-agreement` exists in CI — extend, don't duplicate).

**Exit gate**: every migrated kind admits + reverts through the one path (contract test) · K9 law green · laundering bench (attempted ceiling-raise projection → refused) green · `proposal:protocol` + `rules:loaded-data` gates green · **no kernel file names a cognitive class** (scan).

### S3 — Profile matrix + shedding

**Goal**: six CI-cell profiles incl. pure-kernel; degradation as admitted events.

- [ ] **S3.1 Profile schema-as-data** — reconcile `src/profiles/index.ts` kinds (`logic/coprocessor/agent/device`) with target matrix (pure-kernel, reflex/edge, coprocessor, local companion, auditor, research): keep existing kinds as aliases during migration, one schema in genome defs: `{faculties[], artifacts[], budget, policy, transports[], lenses[]}`, empty legal.
- [ ] **S3.2 `degrade()` protocol** (new, per G2) — add optional `degrade(): Faculty | null` to faculty spec (`src/faculties/specs.ts`/`data.ts`), implemented by wrapping each `FacultyFallback` in `src/faculties/fallback.ts`. Shedding = proposer emits mutation-class=`faculty`/policy proposal admitting the degraded variant through gates (event in log), never silent swap in `engine.ts`.
- [ ] **S3.3 Profile-matrix CI cells** — `tests/profiles/<name>.test.ts` per profile (vitest tiers already exist: unit/contract/integration/e2e configs): pure-kernel (S1.4 reused), reflex/edge (NAL+reflexes, `core:no-lm` must hold), coprocessor (headless + MCP, `bot:mcp` path, `tests/mcp/`), companion, auditor, research. Cell = boot profile → run golden task set → laws green → replay hash stable.
- [ ] **S3.4 Degradation bench** — exhaust budget mid-run in ≥2 profiles: assert admitted degrade events, invariants (K1–K9 where applicable) still green, derivations continue at degraded faculty or halt cleanly (never ungated).

**Exit gate**: all six cells green incl. pure-kernel · degradation bench green · coprocessor profile runs another profile's faculties (cross-load test).

### S4 — Couple the loop *(keystone: standing = belief revised by `Truth.revision`)*

**Goal**: artifact standing revised by independent outcome evidence; VOI-scheduled clocks; fit J measured honestly.

- [ ] **S4.1 Standing updater** — `src/governance/standing.ts` (new): admission sets initial `TruthValue` standing (justification evidence: bake-off parity, CI green — stamped, with kinds per S2a); outcome evidence (ledger/bisect/V-gates, `src/log/DerivationLedger.ts`, `src/economy/`) accumulates via `Truth.revision` (`src/kernel/truth.ts`, laws in `revision-laws.ts` apply reflexively). **Independence guard (K9 inheritance)**: only stamps whose lineage does not include the artifact itself (or its producer fan-out) count — laundering bench from S2e extended to standing.
- [ ] **S4.2 Demote/revert proposals** — revised standing < threshold (policy data, Q5) → proposer (successor-generation, rewired per G8 through `src/proposal/lifecycle.ts`) emits revert proposal → admitted per S2c tiers. Keep/demote/revert is revision+admission, no bespoke lifecycle code.
- [ ] **S4.3 One bundle format + one credit pipeline** — dialogue/arcade/bot/self-improve emit the same bundle envelope; grader output feeds head labels (`src/lm/system-one/label-sources.ts`), RLFP reward, reputation (`src/kernel/source-reputation.ts`), schema scores on one path. Reconcile the 3 vocabularies (G10) here if not finished in S2.
- [ ] **S4.4 Clocks via VOI** — clock table (class → validation latency → tier: ms attention/auto … weeks kernel/external) as loaded data; `src/economy/scheduler.ts` + `utility-voi.ts` allocate budget across clocks. No cron outside kernel accounting (`control-budgets` gate must stay green). Drives (`src/drives/`, `src/economy/overlays-drives.ts`): capture always-on, retrospect default-on.
- [ ] **S4.5 Fit J + honest matrix** — retrain heads, re-run pre-registered evaluation (eval-set reaction rows excluded, `src/lm/system-one/eval-set.ts`), publish coverage matrix incl. negatives. Baselines stay gate-free (non-goal, §3).
- [ ] **S4.6 Integrity completion** — add S2–S4 metrics to `senars integrity` (standing-receipt coverage = every learned artifact has admission event + revised standing; declaration count per concept = 1). Wire into self-patch intrinsic reward path.

**Exit gate**: one unattended week-long run where every learned artifact carries a receipt and a revised standing · laundering-of-standing bench refused · coverage matrix published · integrity zeros on S0-defined metrics.

### S5 — External governance & self-hosting

**Goal**: kernel tier mechanized (maximal-cost class); first governed self-merge with receipt.

- [ ] **S5.1 Maximal-cost class policy** — mutation-class table entry for `kernel`: admission requires external immutable runner + human cosignature + full law battery + replay equivalence. Engine (S2c) already supports it; S5 is table + runner, zero new engine code.
- [ ] **S5.2 Immutable runner** — CI job outside agent write scope (protected environment; starts from manual-dispatch `ci.yml`, G13). Runner holds the law battery + `senars integrity` + replay-equivalence; its verdict is an evidence stamp no in-repo code can forge.
- [ ] **S5.3 First end-to-end self-merge** — a real (small) kernel/policy change proposed by the population, validated through tiers, merged by cosignature, receipt = event-log entry replayable from genesis (`verifyReplayStateHash`).
- [ ] **S5.4 Dogfood criterion** — this plan's successor revision proposed *inside* the system as cognitive goals (`PLAN.SELF.MANAGE` via `src/commands/self.ts`): TODO15's "this document becomes unnecessary" test, executed literally.
- [ ] **S5.5 Decision D4** — re-enable push/PR CI triggers (or record why not).

**Exit gate**: one self-merge receipt · integrity report attached to it · successor authored inside the system.

### Parallel track — access (NEXT.3, unblocked by S1/S3)

Independent owner/sequence; only dependency is S1 (kernel package) + S3 edge/no-LM profile.

- [ ] `@senars/kernel` + `@senars/ui` + MCP server publish pipeline (`pnpm pack:nars` extended from S1.1)
- [ ] `npx senars` one-liner (bin already in `src/cli/`), browser playground (edge profile, zero-LM), Docker image
- [ ] Flagship 3-minute coprocessor-debugging video (S3 coprocessor cell is the script)

---

## 3. Integrity table (§5 of TODO15) — mechanism → existing asset → new work

| Ideal | Metric (target) | Existing asset | New work (phase) |
|---|---|---|---|
| Integrity | ungated mutations / claims-w/o-tests / self-grading = 0/0/0 | `gates-consolidated.ts`, `proposal:protocol`, S0.4 audit | `senars integrity` aggregation (S0.5→S4.6) |
| Cohesion | outside-kinds / bespoke loops = 0/0 | genome single-declaration | kinds reconciliation (S2d/S3.1) |
| Consistency | declarations/concept = 1 | `schema:drift`, `generated:artifacts` | 3-vocabulary merge (S2) |
| Trust | graded↔grader overlap disjoint | `deps:direction` machinery | K6 independence audit (S0.3) |
| Flexibility | every faculty removable; matrix green | `src/profiles/` | profile cells (S3.3) |
| Boundedness | overruns = 0; shedding preserves invariants | `BUDGET_RESOURCES`, `control-budgets` | degrade bench (S3.4) |
| Auditability | replay equivalence = 100% | `replay-compat.ts`, `persistence:replay` | stamp-kind compat (S2a) |
| Evolvability | self-merges w/ receipts; revert verified | rule-table revert prototype | revert contract + S5.3 |
| Honesty | claims-w/o-tests = 0; negatives recorded | S4.5 pre-registration | coverage matrix (S4.5) |
| Portability | kernel cognitive deps = 0 | `core:no-lm` pattern | `core:no-faculty` (S0.2/S1.3) |
| Privacy | raw text at rest = 0; env leaks = 0 | `env:grammar`, hash-evidence in system-one labels | audit pass (S4) |
| Simplicity | kernel LOC budget; trend | — | LOC budget set at S0.6 freeze; reported by integrity |

## 4. Risks & non-goals (carried from TODO15 §7, localized)

- **Solo-maintainer load** → kernel smallness is the mitigation; LOC budget (§3) is the tripwire. If the admission algebra grows features, it has failed.
- **Over-unification freezing development** → only machinery freezes (S0.6); population stays wild. Envelope (S2d) unifies *admission*, not formats.
- **Admission overhead on every mutation** → budgeted; kernel kept O(small). Bench in S3.4 must show overhead within `control-budgets` scopes.
- **AGPL/adoption friction** → parallel track publishes early; coprocessor + packs are low-friction doors.
- **Non-goals**: no new cognitive logic (NAL/Axiomatic/Fuzzy as-is); no UI redesign beyond TODO11/12 in flight; no distributed kernel or Python bridge here; no benchmark gaming (baselines gate-free).
- **Honest limit**: governance/auditability/continuity/cost is the win — not raw capability vs frontier LLMs. Fit J (S4.5) is separate and required.

## 5. Definition of done (TODO15 §8, as a demo script)

One screen, one unattended run, narrated by `senars integrity`:

1. System sheds a faculty under budget pressure → degrade **event** in log (S3.4).
2. A better artifact (rule/head/projection) is proposed, validated (bake-off/shadow), admitted (S2d/S4.3).
3. Its standing is revised by outcome evidence via `Truth.revision` — and a laundering attempt is refused (S4.1).
4. Standing falls below threshold → revert proposed + admitted; replay reproduces every step (S4.2, `verifyReplayStateHash`).
5. Kernel untouched below it all — or changed only via the maximal-cost receipt (S5.3).

Then the quiet criterion: the successor to this plan is proposed by the population, validated by the tiers,
admitted by the gates, revised by outcomes, recorded in the log (S5.4) — and this document is deleted.
One kernel. One loop. Many clocks. The mint is frozen by policy; the currency is alive.
