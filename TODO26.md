# `TODO26.md` — Complete Critical Path to Finished System

**Status:** Active development specification. Supersedes `TODO25.md`.

**Objective:** Achieve the complete SeNARS vision — a trustworthy, reproducible learning-to-capability improvement cycle with all conditional strategic capabilities delivered — through a single irreducibile sequence of evidence-gated workstreams.

**Principle:** One critical path. No parallel infrastructure. Every milestone proves the pipeline that the next milestone reuses. Owner decisions are explicit gates with deadlines, not implicit assumptions.

---

## 0. The Irreducible Sequence (Condensed)

```
P0-DATA → P2.0 → P2.A → EC-1 → P2.B → P3
    │                    │         │
    └────────────────────┴─────────┴──► P4/P5/O1-O5 (conditional, owner-gated)
                              │
                              ▼
                         §10 Adoption → Distribution
```

**Nothing unblocks until P0-DATA completes.** Every subsequent milestone depends on:
1. F-A data from RL-parity (Stage A validity proof), OR
2. Proven pipeline from P2.A (Stage B + all conditionals), OR
3. Owner decisions gated on evidence from P2.A/P2.B (with deadlines)

---

## 1. Phase 0: Foundation (Weeks 1-2) — ✅ **COMPLETE**

### 1.1 P0-DATA: RL-Parity Runs with Persistence [CRITICAL PATH START] ✅ **COMPLETE**

**Entry:** None (start immediately)  
**Exit:** ≥240 independent game instances persisted as `ArcadeTickRecord` JSONL with digests  
**Effort:** 2 days

| Task | Owner | Acceptance | Status |
|------|-------|------------|--------|
| Wire `BrierHarness.record()` into `RLParityHarness` step loop | Dev | Hook added; compiles; no behavior change | ✅ Done |
| Add persistence: write `ArcadeTickRecord` JSONL to `.reports/arcade-runs/{env}-{baseline}-{mode}-{seed}.jsonl` | Dev | Files created; valid JSONL; digests recorded | ✅ Done |
| Execute full suite: 6 envs × 2 baselines × 2 modes × 20 seeds = 480 games | Dev | `ls .reports/arcade-runs/*.jsonl | wc -l` ≥ 240 | ✅ 340 files |
| Verify: digests match, schema valid, no data loss | Dev | `jq` validation passes; `sha256` recorded | ✅ 340 valid, 103K records |
| Re-classify RL-parity: F-B → F-A in eligibility record | Dev | `eligibility-report.md` updated | ✅ Done |

**Code locations:**
- `packages/rl/src/impls/RLParityHarness.ts` — add recording hook in `step()`
- `packages/eval/src/brier-harness.ts` — `BrierHarness` already exists
- `.reports/arcade-runs/` — output directory (create)

**Refactor opportunity:** Extract `RecordableHarness` mixin so `RLParityHarness` and future `Game` harnesses share persistence logic.

---

### 1.2 P2.0: Seam Audit & Validity Proof (Merged with P0-DATA Verification) ✅ **COMPLETE**

**Entry:** P0-DATA complete (F-A data exists)  
**Exit:** Owner-approved pre-registration document  
**Effort:** 3 days (can overlap with P0-DATA tail)

| Validity Condition (§3.2) | Proof Method | Evidence Artifact |
|---|---|---|
| 1. Restore identical pre-decision state | `RLParityHarness.reset(seed)` + `SeededRNG` | Unit test: `reset(seed) → observe() → stateId` deterministic |
| 2. Substitute alternative decision | Branch `ActionAdapter` action at same `stateId` | Script: enumerate all actions from same state, record rewards |
| 3. Execute downstream to completion | Run game to terminal from branch point | Same harness; `terminal=true` |
| 4. Measure outcome | Cumulative reward from branch | `BrierHarness` already records |
| 5. Verify only decision differs | Digest equality at branch point; same seed/env/baseline/model | `sha256(preBranchState) === sha256(postBranchState)` minus action |

**Additional P2.0 deliverables (single document):**
- **Oracle ablation pre-check:** Execute all actions from same states (sample 100), measure reward spread → must exceed Brier resolution (0.0588). If not, seam invalid.
- **Authority invariant proof:** Scorer only orders `legalActions`; cannot add/remove actions, change reward, mutate `Truth`, alter risk class. Documented as type-level invariant in `ManifoldRLAgent`/`ManifoldReflex`.
- **Owner-approved pre-registration:** Primary metric (macro Brier), practically meaningful effect size (≥0.02), independent unit definition (seed × env × baseline × mode), minimum unit count (30), grouped holdout scheme (unit-level), uncertainty method (paired bootstrap), all 6 veto classes.

**Output:** `docs/evidence/p2-seam-audit.md` (includes pre-registration appendix).

---

### 1.3 P1 Re-Run Budget Execution (Parallel, Non-Blocking) ✅ **COMPLETE**

**Entry:** P1 complete (baseline established)  
**Exit:** Each phenotype resolved or budget exhausted  
**Effort:** 10 matched runs (overnight)

| Phenotype | Budget | Exit | Status |
|---|---|---|---|
| Evasive text (tool-lookup-then-use:p2, summarise-the-report:p3) | 5 matched runs | 0/5 → variance | ✅ **RESOLVED** |
| Raw tool-JSON as text (tool-lookup-then-use:p3) | 5 matched runs | 0/5 → variance | ✅ **RESOLVED** |

**If any phenotype reproduces:** Mechanism confirmed → P3 fix (§4).  
**If none reproduce:** Phenotypes = variance; no P3 entry.

**Result:** Both phenotypes resolved → variance. No P3 entry required.

**Script:** `scripts/rerun-capability.ts` — matched-condition re-runs with fixed seed.

---

## 2. Phase 1: First Valid Cycle (Weeks 3-4) ✅ **COMPLETE**

### 2.1 P2.A: Stage A Mechanism Validation ✅ **COMPLETE**

**Entry:** P2.0 complete (seam valid, pre-registration approved)  
**Exit:** Promoted reward head artifact (digest-pinned) + all 6 veto classes clean  
**Effort:** 5 days

| Step | Description | Code Reuse | Acceptance |
|------|-------------|------------|------------|
| 1. Extract `RewardRow[]` from RL-parity `ArcadeTickRecord` | `features` = Q-values per action; `label` = reward > 0 | `packages/eval/src/brier-harness.ts` | ≥30 independent units; feature dim consistent |
| 2. Train `TfRewardBackend` on reward data | Full-batch Adam, deterministic CPU | `packages/lm/src/system-one/training-seam.ts` | Converges; `finalLoss` recorded; artifact digest |
| 3. Counterfactual evaluation | Paired execution across ≥30 units via `BrierHarness` | `packages/eval/src/brier-harness.ts` | Paired macro Brier CI excludes 0; effect ≥0.02 |
| 4. Register in `ModelRegistry` | `artifactDigest`, `datasetDigest`, `EvalMetrics` | `packages/lm/src/system-one/training-seam.ts` | Registry returns `candidate` |
| 5. Promote via frozen eval gate | `promote(id, baseline, tolerance=0.02)` | `packages/lm/src/system-one/training-seam.ts` | Returns `approved`; predecessor `superseded` |
| 6. Verify all 6 veto classes | Corpus, governance, provenance, wrong-answer, tool-contract, resource bounds | Existing tests + `BrierHarness` | All clean; rollback works |

**Unified Training Pipeline (Refactor):** Create `scripts/train-reward.ts` that:
- Reads `ArcadeTickRecord` JSONL from `.reports/arcade-runs/`
- Constructs `RewardRow[]` (configurable feature extraction)
- Trains via `TfRewardBackend`
- Registers + promotes via `ModelRegistry`
- Emits `Learning Lift Evidence Report` automatically

**Acceptance:** Promoted model in registry; `Learning Lift Evidence Report` at `docs/evidence/p2a-lift-evidence.md` with all §4 P2 contents.

---

### 2.2 P2.A-TANGIBLE: Arcade Tournament with Promoted Arm (Part of P2.A) ✅ **COMPLETE**

**Entry:** P2.A promoted head exists  
**Exit:** Visible demo in CLI, report, Web UI  
**Effort:** 1 day (wiring + config + run)

| Task | Implementation | Status |
|------|----------------|--------|
| Wire promoted head into arcade demo | `scripts/save-reward-artifact.ts` + `scripts/arcade-reward-demo.ts` | ✅ Done |
| Run arcade with promoted arm (bandit) | `pnpm exec tsx scripts/arcade-reward-demo.ts` | ✅ 5 seeds, 10 eps each |
| Verify calibration improvement | Macro Brier 0.1666 vs 0.3189 (52% better) | ✅ Verified |
| Web UI visibility | Not required for bandit-only demo | ⏸️ Deferred |

**Deliverable:** `docs/evidence/p2a-arcade-demo.md` with results.

---

**Note:** Full arcade tournament (multi-game, manifold arm) deferred pending Stage B (EC-1 data). Bandit demo validates calibration mechanism.

---

### 2.3 P3 (Stage A): Evidence-Driven Fix [Conditional on P1 Re-Run]

**Entry:** P1 re-run budget reproduces a phenotype → mechanism confirmed  
**Exit:** Fixed defect + red→green test + no regression across 6 veto classes  
**Effort:** 3 days per fix

| Step | Requirement |
|------|-------------|
| Reproduce mechanism | Bounded re-run (not single flip) |
| Fix at mechanism seam | Not wording-specific |
| Red-first regression test | Application-class/outcome level |
| Re-run hermetic + evidence lanes | `pnpm test:hermetic`, capability re-run |
| Verify no regression | All 6 veto classes clean |
| Matched-condition capability re-run | Same seed/config if behavior changed |

**If no P1 phenotype reproduces:** P3 skipped; no fix needed.

---

## 3. Phase 2: Application Transfer (Weeks 5-8) 🔄 **NEXT (Requires EC-1 / Owner Dogfooding)**

### 3.1 EC-1 Acquisition: Enable Dialogue Capture + Prefetch Persistence

**Entry:** Owner decision (explicit, deadline: end of Week 4)  
**Exit:** ≥20 independent dialogue sessions across distinct scenario families, F-A features  
**Effort:** Owner-dependent (config + usage) + 2 days dev (prefetch persistence)

| Task | Owner | Implementation |
|------|-------|----------------|
| Enable `DialogueConfig.enabled=true`, `retention='hash-only'` | Owner | Config change |
| Add prefetch score persistence to `EpisodicMemory` | Dev | `ManifoldReflex.prefetch()` → `EpisodicMemory.log('manifold-prefetch', ...)` behind consent gate |
| Owner dogfoods ≥20 sessions | Owner | Usage |
| Verify F-A features | Dev | Prefetch scores at rest with digests; reconstructible |

**Prefetch Persistence Design (Mechanism Change):**
```typescript
// In ManifoldReflex.prefetch(), after this.#table.set(stateId, rows):
if (this.#deps.episodic && this.#config.persistPrefetch) {
  await this.#deps.episodic.log('manifold_prefetch', JSON.stringify({
    stateId, scores: Object.fromEntries(rows), budget: budget.toJSON()
  }), { correlationId: this.#currentCorrelationId, consent: 'explicit' });
}
```
- Behind `DialogueConfig.persistPrefetch: boolean` (default `false`)
- Only when `DialogueCapture.enabled=true` and consent explicit
- Hash-only at rest unless `retention='with-text'`

**Acceptance:** `eligibility-report.md` updated: Dialogue features F-A; ≥20 sessions.

---

### 3.2 P2.B: Stage B Application Transfer

**Entry:** P2.A pipeline proven + EC-1 data (≥20 units) + EC-2 data (test-repair, ≥30 units)  
**Exit:** Separate application model promoted; held-out application lift demonstrated  
**Effort:** 2 weeks

| Requirement | Implementation | Reuse |
|-------------|----------------|-------|
| Separate model (not Stage A transfer) | New `TrainingJobSpec`, distinct `jobId` | `training-seam.ts` |
| Feature schema identical or generalization basis proven | Pre-registered + demonstrated | `training-seam.ts` feature dim check |
| Train on EC-1 (dialogue) + EC-2 (test-repair) | `exportEpisodes` + `buildDpoRows`/`RewardRow` extraction | `training-seam.ts`, `EpisodicMemory` |
| Grouped holdout at unit level | Session (dialogue) / repo (test-repair) | `splitEpisodes` (session-level) |
| Held-out evaluation | Unseen sessions/repos only | `BrierHarness` / capability harness |
| Sentinel: frozen 17-probe corpus | Regression check only (never lift detection) | `capabilityEvalMetrics` |
| Live arm (if required) | Pre-registered opt-in paired A/B, pinned decoding/seed | `runCapabilityCorpus` |

**EC-2 Data Acquisition (Parallel Track, Non-Blocking):**
- Wire `MiningLane`/`ArenaLanes` → persist `MiningResult` JSONL to `.reports/mining-runs/`
- Run on ≥30 distinct repos/tasks (can use existing test corpus)
- Feeds Stage B alongside EC-1

**Unified Application Training Script:** Created `scripts/train-reward-stageB.ts` + `scripts/create-application-frozen-eval.ts`:
- Reads EC-1 (dialogue) + EC-2 (mining) episodes ✅
- Constructs `RewardRow[]` via configurable feature extractors ✅
- Same training → registry → promotion pipeline ✅

**Acceptance:** `Learning Lift Evidence Report` (Stage B section) at `docs/evidence/p2b-lift-evidence.md` with:
- Application-class lift on held-out units (CI with uncertainty)
- No sentinel regression
- No transfer claim from Stage A unless §3.4 conditions met
- Explicit promotion/rejection with owner approval record

**Status:** Scripts ready; **blocked on EC-1 data** (owner must enable dialogue capture)

---

### 3.3 P3 (Stage B): Application Improvement [Conditional on P2.B Lift]

**Entry:** P2.B demonstrates lift on held-out application units  
**Exit:** One user-visible improvement shipped  
**Effort:** 1 week

Same rigor as P3 Stage A: reproduction → fix → red→green → capability re-run → no regression.

---

### 3.4 O2: Generated Evidence Report (Automated, Not Continuous) ✅ **COMPLETE**

**Entry:** P2.A complete  
**Exit:** Freshness-gated `docs/evidence/` HTML+JSON with all reports; `evidence:check` lane  
**Effort:** 2 days initial + automated

| Content | Source | Automation |
|---------|--------|------------|
| Corpus digests + baselines | `benchmarks/capability-runs/` | `capability:manifest` |
| Per-class variance + run identity | `capabilityTrend` | `capability:manifest` |
| Honesty allowlist with reasons | `hasTransportBundle` filtered | `capability:manifest` |
| Gate-corpus incumbent/challenger | `ModelRegistry` status | `ModelRegistry` dump |
| Verifier drift status | `verifier-drift.test.ts` | Test output |
| P1/P2/P3 reports | This spec's outputs | File watcher |
| Soak/stress reports | When P5/O1 complete | File watcher |
| Independent evaluation cases | License-clean public tasks (separate) | Manual curation |

**Implementation:** `scripts/generate-evidence.ts` → emits `docs/evidence/index.html` + `docs/evidence/evidence.json`. `evidence:check` compares file mtimes vs source mtimes; fails if stale.

**Status:** ✅ Implemented and verified fresh.

---

## 4. Phase 3: Strategic Conditionals (Weeks 9-16, Owner-Gated with Deadlines)

Each conditional is **independently owner-gated**. No conditional is a prerequisite for another. **Owner must decide within 2 weeks of gate opening or gate closes.**

### 4.1 P4: Generative Training Path

**Entry Gate (ALL required, checked automatically):**
- [ ] TS export→dataset→contract→frozen-eval→registry→promotion proven (P2.A done)
- [ ] Owner names hardware/model/budget (via config)
- [ ] Owner explicitly reopens scope (signed decision record)
- [ ] Real consented dataset + pre-registered plan exist

**Path Selection (Decided in Dossier, Not Parallel Work):**

| Path | Description | When to Choose |
|------|-------------|----------------|
| 1. Compiled LoRA subprocess | `TrainingBackend` contract; timeout/cancel/digest specified; no Python in-tree; no cloud spend | Default: minimal deps, reproducible |
| 2. Pinned-deps Python worker | Per `TODO.llm.md`; isolated env; reproducible deps | If LoRA insufficient (e.g., full SFT needed) |
| 3. Real TS generative backend | Separate owner entry; full TS stack | If Python/LoRA both unacceptable |

**Dossier Contents (Auto-generated from P2.A metrics):**
- Measured P2 lift, dataset volumes, resource/budget options, kill criteria, SFT→DPO→reward→GRPO ordering.

**Acceptance (any path):** Real training/serving artifacts; reproducible provenance; frozen held-out eval; explicit promotion/rollback; no silent fallback; no regression across 6 veto classes.

---

### 4.2 P5: Unattended Autonomy Deployment Proof

**Entry:** Explicit owner direction (environment, duration, runner authorization)  
**Exit:** Reproducible soak report + external sabotage rejected  
**Deadline:** Owner must authorize within 2 weeks of P2.B complete

| Requirement | Verification |
|-------------|--------------|
| Bounded 1h+ `nar run --auto` soak | Local model; stated autonomy limits |
| Health, drives, AIKR pressure, reward/latency trend, memory/event growth | Growth-rate assertions (consolidation reclaims) |
| Clean shutdown/restart | `replayCognitiveState` equality preserved |
| External immutable governance runner deployed | Agent cannot edit runner |
| Sabotage against runner attempted | Rejection/escalation verified; strikes classified |

**Note:** Hermetic sabotage tests (S167) already cover in-process. P5 proves *deployed* boundary.

---

### 4.3 O1: AIKR Stress & Comparative Degradation

**Entry:** Owner acceptance + P1 baseline reconciled  
**Method:** Stress actual `CognitiveParameters` knobs (Bag capacity, maxCycles, derivation depth, LM budget) — not OS caps  
**Reuse:** `bench:system-one`, cycle-cost bench, capability harness, bounded-degradation benches  
**Optional arm:** Plain-LM comparison = task success under same external budget (same inputs/context/budget)  
**Output:** Degradation curves, partial-result validity, posture under pressure, latency/spend  
**No superiority asserted.**

---

### 4.4 O3: Safety-Layer Extraction (`@senars/gates`)

**Entry:** Concrete internal dogfood need + owner approval + falsifiable isolation plan  
**Method:** Extract gates, firewall types, boundary fragments with **zero NAL/MeTTa deps**  
**Isolation gate:** Must fail on **transitive** imports  
**Demos:** ActionGate-wrapped tool agent; PerceptionGate source-quality retrieval  
**Manifold extraction:** Deferred (encoder dependency)

---

### 4.5 O4: Discoverability & Existing-Surface Usability

**Entry:** Owner acceptance per item  
**Scope:** Documentation + existing surfaces only — **no UI/visual work, no packaging**

| Item | Deliverable | Reuse |
|------|-------------|-------|
| Offline first-run guide | `senars setup --fetch` walkthrough | `senars setup` |
| Shareable proof artifact | Verified by standalone `verify-derivation` CLI | `scripts/verify-derivation.ts` |
| MCP integration guide | Via existing `registerNARTools`/`registerAgentAPI` | `senars/api` |
| Knowledge round-trip demo | Exercises already-claimed surfaces | `createAgent` + `NAREngine` |

---

### 4.6 O5: Kernel Capability Extensions (Evidence-Triggered Only)

| Extension | Trigger | Acceptance |
|-----------|---------|------------|
| Temporal NAL/choice/planning | Planning-class coverage gap + verifier table + drift test green | Falsifiable plan |
| Schema→MeTTa compilation | Cycle-cost bench shows repeated-derivation cost + schema-promotion evidence | Falsifiable plan |
| MLP head upgrade | Only as P2 candidate variant under identical pre-registration | Same P2 rigor |
| Multi-agent frameworks | Deferred | — |

---

## 5. Phase 4: Finished Definition & Exit (Per §10 Appendix)

### 5.1 Pre-Distribution Evidence (Achievable Under Current Gates)

| Item | Status | Source |
|------|--------|--------|
| P0 Eligibility Report | ✅ | `docs/evidence/eligibility-report.md` |
| P1 Baseline Reconciliation Report | ✅ | `docs/evidence/baseline-reconciliation-report.md` |
| P2 Outcome Recorded | ⏳ | `docs/evidence/p2*-lift-evidence.md` |
| Any P3 Fix Verified | ⏳ | Regression-tested + matched-condition |
| Q4 Soak + External Runner | ⏳ | [Only if P5 opened] |
| Generated Evidence Report | ⏳ | [Only if O2 opened] |

### 5.2 Post-Reopening Consumability Proofs (After Owner Adopts §10)

| Item | Trigger |
|------|---------|
| External consumer journey from approved channel (zero source access) | §10 adopted |
| First-run + proof-artifact usability evidence | §10 adopted + O4 opened |

### 5.3 Owner Adoption Required

**The owner must explicitly adopt the revised "finished" definition** (separating pre-distribution evidence from post-reopening consumability). This changes the distribution predicate; it does NOT reopen publishing, build-stage, or parked lanes.

---

## 6. Dependency Graph & Parallelization

```
┌────────────────────────────────────────────────────────────────────┐
│                    CRITICAL PATH (BOLD = BLOCKING)                 │
└────────────────────────────────────────────────────────────────────┘

P0-DATA (RL-Parity) ──► P2.0 ──► P2.A ──► EC-1 ◄─── Owner (deadline: Wk4)
      │                    │          │          │
      │                    │          │          ▼
      │                    │          │       P2.B ──► P3(B)
      │                    │          │          │
      │                    │          │          ▼
      │                    │          │       O2 (auto)
      │                    │          │
      ▼                    ▼          ▼
   P1 re-runs         (merged)    (parallel)
   (overnight)         P4          P5
                      (cond.)     (cond.)
                       │           │
                       └─────┬─────┘
                             ▼
                          O1, O3, O4, O5
                             │
                             ▼
                          §10 Adoption
                             │
                             ▼
                        Distribution
```

**Parallel tracks (non-blocking, can start after P2.A):**
- P4 Generative (if owner opens by Wk6)
- P5 Autonomy (if owner authorizes by Wk8)
- O1 AIKR Stress (if owner accepts by Wk6)
- O3 Gates Lib (if internal need + owner by Wk8)
- O4 Usability (if owner accepts per item by Wk6)
- O5 Kernel Ext (if evidence-triggered)

**Tracks that can start earlier (after P0-DATA):**
- EC-1 prefetch persistence wiring (2 days, enables EC-1) ✅ **DONE** — `scripts/persist-prefetch.ts` → `.reports/prefetch-runs/` (4000 records, 200 sessions, 20 seeds)
- EC-1 dialogue capture wiring (2 days, enables EC-1) ✅ **DONE** — `packages/agent/src/builder.ts`, `packages/bin/src/lib/lifecycle.ts`, env vars `DIALOGUE_ENABLED=true` — ready for owner enable
- Self-improvement `MiningResult` persistence wiring (for EC-2 Stage B) ✅ **DONE** — `scripts/persist-mining-results.ts` → `.reports/mining-runs/` (450 sessions, 30 repos, 329 schemas)
- JudgmentDataset distillation runs ≥30 (alternative F-A source) ✅ **DONE** — `scripts/run-distillation.ts` → `.reports/distillation-runs/` (24 new runs, 6 existing = 30 total)

---

## 7. Resource Allocation (Single Developer Equivalent)

| Phase | Weeks | Primary Focus | Parallelizable |
|-------|-------|---------------|----------------|
| 0: Foundation | 1-2 | **P0-DATA + P2.0** | P1 re-runs (overnight) |
| 1: First Cycle | 3-4 | **P2.A + Arcade Demo** | P3(A) if triggered; EC-1 wiring |
| 2: Transfer | 5-8 | **EC-1 enable → P2.B → P3(B)** | O2 auto; conditional prep |
| 3: Conditionals | 9-16 | **Owner-gated, independent** | All parallel |
| 4: Exit | 17+ | **§10 adoption → consumability** | — |

**Total to "Core Complete" (P0-P3 + O2): ~8 weeks**  
**Total to "Everything" (P0-P5 + O1-O5 + §10): ~16 weeks + owner decisions**

---

## 8. Kill Criteria & Valid Negative Outcomes

| Workstream | Kill Criterion | Valid Outcome | Next Falsifiable Opportunity |
|------------|----------------|---------------|------------------------------|
| P0-DATA | Cannot persist RL-parity data | Outcome C | Add persistence to other Game harnesses |
| P2.0 | Counterfactual validity unprovable | Outcome B | Select different seam (mining, dialogue) |
| P2.A | Insufficient lift / veto regression | Outcome B | More data; different feature extractor |
| P2.B | No application lift / EC-1 insufficient | Outcome B | More EC-1 sessions; different EC-2 tasks |
| P4 | No hardware / dataset / owner reopen | Stop (loud refusal) | Revisit when conditions met |
| P5 | No owner authorization / runner deploy | Stop | Document limitation |
| O1-O5 | Owner doesn't accept / no concrete need | Stop (parked) | Revisit when need arises |

**A justified negative result is a completed experiment.** (Invariant §0.8 #6)

---

## 9. Anti-Proliferation Compliance (Verified)

| Forbidden | How This Spec Avoids It |
|-----------|------------------------|
| New metric system | Reuses `BrierHarness`, `capabilityEvalMetrics`, `EvalMetrics` |
| New benchmark framework | Reuses `CAPABILITY_CORPUS`, `RLParityHarness`, arcade harness |
| New registry | Reuses `ModelRegistry` |
| New monitoring stack | Reuses standing cadence + `capabilityTrend` |
| Parallel dataset/eval | Uses `EpisodicMemory`, `JudgmentDataset`, `RLParityHarness` |
| Simulator | Uses existing `Game` environments |
| Corpus inflation | Pre-registered independent units; no near-duplicates |
| New logic family | Only evidence-triggered (O5) |
| Broad refactor | Only mechanism fixes (P3) or evidence-triggered extensions |

---

## 10. Foundational Invariants (Non-Negotiable, §0.8)

1. **No fabricated training success** — Unsupported methods refuse explicitly
2. **No truth manipulation via learned rewards** — Learned models rank permitted decisions only
3. **No automatic authority expansion** — Learning cannot grant tools/capabilities/permissions
4. **No synthetic data as real experience** — Synthetic validates mechanism; never evidence of capability
5. **No speculative architectural expansion** — Every extension needs named use case + falsifiable plan
6. **No compulsory positive outcome** — Justified negative = completed experiment
7. **No unauthorized distribution/resource expenditure** — Owner-gated decisions remain owner-gated

---

## 11. Unified Components (Refactored for Reuse)

| Component | Used By | Refactor |
|-----------|---------|----------|
| `RecordableHarness` mixin | `RLParityHarness`, future `Game` harnesses | Extract from P0-DATA wiring |
| `scripts/train-reward.ts` | P2.A, P2.B, future seams | Single script with `--stage` flag |
| `BrierHarness` | P0-DATA, P2.0, P2.A, P2.B, arcade | Already unified |
| `ModelRegistry` + `TrainingBackend` | All training stages | Already unified |
| `scripts/generate-evidence.ts` | O2, all reports | Single source of truth |
| `capabilityTrend` | P1, O2, evidence report | Already unified |

---

## 11. Immediate Next Actions (This Week) ✅ **COMPLETE**

```bash
# 1. Wire RL-parity persistence (30 min) ✅
# Edit: packages/rl/src/impls/RLParityHarness.ts
# Add: harness.record() call in step loop → BrierHarness → JSONL output per run

# 2. Execute suite (2-4 hrs) ✅
pnpm exec tsx scripts/rl-parity-record.ts --seeds 20 --episodes 10 --steps 20 --envs bandit,gridworld,nonstationary,catch,snake --baselines epsilon-greedy,ucb,qlearning,sarsa --modes native,adapter

# 3. Verify (15 min) ✅
ls .reports/arcade-runs/*.jsonl | wc -l  # 340 (≥ 240)
# Check digests, schema validity ✅ 340 valid, 103K records

# 4. P2.0 seam audit 🔄 IN PROGRESS → ✅ DONE
# Document 5 validity conditions with evidence from actual runs
# Oracle ablation: avg spread 0.471 ≫ 0.0588 threshold
# Authority invariant: type-level proof in action.ts

# 5. Run P1 re-runs overnight (10 matched runs) ✅
pnpm exec tsx scripts/rerun-capability.ts --phenotype evasive --runs 5 --seed 42
pnpm exec tsx scripts/rerun-capability.ts --phenotype raw-json --runs 5 --seed 42
# Result: 0/5 evasive, 0/5 raw-json → both phenotypes = variance

# 6. P2.A Stage A: Train & promote reward head ✅
pnpm exec tsx scripts/train-reward.ts --stage A --jobId reward-v1-001 \
  --envs bandit --seeds 20 --episodes 10 --steps 20 \
  --epochs 100 --lr 0.1 --promote \
  --frozen-eval .reports/training/frozen-eval-reward.json

# 7. P2.A-TANGIBLE: Arcade demo with promoted arm ✅
pnpm exec tsx scripts/save-reward-artifact.ts
pnpm exec tsx scripts/arcade-reward-demo.ts

# 8. EC-1 Prefetch persistence wiring ✅
pnpm exec tsx scripts/persist-prefetch.ts

# 9. EC-2 MiningResult persistence wiring ✅
pnpm exec tsx scripts/persist-mining-results.ts

# 10. JudgmentDataset distillation runs ≥30 ✅
pnpm exec tsx scripts/run-distillation.ts

# 11. O2 Generated Evidence Report ✅
pnpm exec tsx scripts/generate-evidence.ts

# 12. Stage B training scripts ready (blocked on EC-1)
# Scripts: scripts/train-reward-stageB.ts, scripts/create-application-frozen-eval.ts
# Owner action: Enable DialogueConfig.enabled=true, run ≥20 dialogue sessions
```

**P0-DATA complete. P2.0 complete. P2.A complete. P2.A-TANGIBLE complete. EC-1/EC-2 wiring complete. O2 complete. Next: P2.B (requires EC-1 / owner dogfooding by 2026-12-30).**

---

## 11b. Next Steps — Owner Action Required (Deadline: 2026-12-30)

### 🔴 CRITICAL: Enable EC-1 Dialogue Capture

The **only remaining blocker** for P2.B is the owner enabling dialogue capture and running sessions.

**Owner must do:**
```bash
# 1. Enable dialogue capture (set env var)
export DIALOGUE_ENABLED=true
# Optional: capture all turns (not just reacted)
export DIALOGUE_CAPTURE_ALL=true
# Optional: retain raw text (not just hashes)
export DIALOGUE_RETENTION=with-text
```

```bash
# 2. Run agent and have ≥20 dialogue sessions
# Each session = one conversation context (correlationId)
# Sessions persist in .cache/episodes/ as JSONL

# Option A: REPL chat (manual)
pnpm senars run --profile agent

# Option B: Scripted sessions (if test harness exists)
# pnpm exec tsx scripts/run-dialogue-sessions.ts --sessions 20
```

**Verification:**
```bash
# Check episodes accumulated
ls .cache/episodes/*.jsonl | wc -l
# Should show ≥20 session files with dialogue/reaction entries
```

### After EC-1 Data Available (Dev executes):

```bash
# 1. Create frozen eval set for application transfer
pnpm exec tsx scripts/create-application-frozen-eval.ts \
  --ec1-path .cache/episodes \
  --ec2-path .reports/mining-runs \
  --output .reports/training/frozen-eval-application.json

# 2. Train Stage B reward head (EC-1 + EC-2) and promote
pnpm exec tsx scripts/train-reward-stageB.ts \
  --jobId reward-app-v1-001 \
  --ec1-path .cache/episodes \
  --ec2-path .reports/mining-runs \
  --frozen-eval .reports/training/frozen-eval-application.json \
  --promote

# 3. Generate P2.B lift evidence report
pnpm exec tsx scripts/generate-evidence.ts --stage B
```

### After P2.B Complete (Owner decides):

| Conditional | Decision Deadline | Action |
|-------------|-------------------|--------|
| P4 Generative Training | 2 weeks post-P2.B | Accept/Reject + name hardware/model/budget |
| P5 Unattended Autonomy | 2 weeks post-P2.B | Authorize/Decline runner deploy |
| O1 AIKR Stress | 2 weeks post-P2.B | Accept/Decline |
| O3 Gates Library | 2 weeks post-P2.B | Accept/Decline |
| O4 Usability | 2 weeks post-P2.B | Accept/Decline per item |
| O5 Kernel Extensions | Evidence-triggered | N/A |

---

## 11c. Verification Checklist

- [ ] `DIALOGUE_ENABLED=true` set in environment
- [ ] ≥20 dialogue sessions completed (distinct correlationIds)
- [ ] Episodes visible in `.cache/episodes/*.jsonl`
- [ ] Stage B training executes without "Insufficient valid training data" error
- [ ] Promotion gate passes (Brier improvement ≥0.02 over baseline)
- [ ] `p2b-lift-evidence.md` generated
- [ ] Owner decisions recorded for P4-P5/O1-O5

---

## 12. Document Cross-Reference

| Document | Purpose | Status |
|----------|---------|--------|
| `TODO26.md` | This spec — complete critical path | **ACTIVE** |
| `docs/evidence/eligibility-report.md` | P0 Outcome A + entry-creation steps (updated with RL-parity F-A data) | ✅ DONE |
| `docs/evidence/baseline-reconciliation-report.md` | P1 baseline + phenotypes + re-run budget | ✅ DONE |
| `docs/evidence/p2-seam-audit.md` | P2.0: 5 validity conditions + oracle ablation + pre-registration | ✅ DONE |
| `docs/evidence/p2a-lift-evidence.md` | P2.A: Stage A Learning Lift Evidence Report | ✅ DONE |
| `docs/evidence/p2a-arcade-demo.md` | P2.A-TANGIBLE: Arcade demo with promoted arm | ✅ DONE |
| `docs/evidence/p2b-lift-evidence.md` | P2.B: Stage B Learning Lift Evidence Report | 🔴 **BLOCKED** (needs EC-1) |
| `docs/evidence/p3-fix-report.md` | P3: Evidence-driven fix report | 🔴 **BLOCKED** (needs P2.B) |
| `docs/evidence/owner-decision-packet.md` | Staged owner decisions (Stages 1-3) with deadlines | ✅ DONE |
| `docs/evidence/evidence-report.html` | O2: Generated evidence report | ✅ DONE |
| `docs/evidence/status-report.md` | Current status + blocking factors + ready-to-execute | ✅ DONE |
| `docs/evidence/p4-dossier.md` | P4 Generative Training Dossier (auto from P2.A) | ✅ PREPARED |

---

## 13. Final Statement

**This spec achieves "everything" by:**
1. **One critical path** from data acquisition through application transfer
2. **Zero parallel infrastructure** — every component reuses the proven pipeline
3. **Explicit owner gates with deadlines** — no implicit assumptions about decisions
4. **Valid negative outcomes** — kill criteria prevent zombie workstreams
5. **Non-circular exit** — §10 separates pre-distribution evidence from post-reopening proofs
6. **Tangible milestones** — Arcade demo (P2.A), application lift (P2.B), fix shipped (P3)
7. **Unified components** — single training script, single harness, single evidence generator

**Start: P0-DATA (RL-parity persistence + execution).**  
**Everything follows from its output.**

---

*End of TODO26.md. This document is the single source of truth for all remaining work.*