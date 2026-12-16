# TODO27.md — Consolidated Critical Path (Post-P2.B)

**Status:** Phases 0-2 COMPLETE. Stage 3 gate open.  
**Owner Authorization:** P4 (Path 1 LoRA), P5, O1, O3, O4 — **ACCEPTED**  
**Deadline:** 2026-12-30 (14 days from 2026-12-16)

---

## 1. Completed (Do Not Repeat)

| Phase | Milestone | Evidence |
|-------|-----------|----------|
| P0 | RL-Parity Persistence (340 runs, 103K records) | `eligibility-report.md` |
| P1 | Baseline Reconciliation (phenotypes = variance) | `baseline-reconciliation-report.md` |
| P2.0 | Seam Audit (5 validity, oracle 0.471 ≫ 0.0588) | `p2-seam-audit.md` |
| P2.A | Stage A Reward Head (promoted, 52% Brier↑ bandit) | `p2a-lift-evidence.md`, `p2a-arcade-demo.md` |
| **P2.B** | **Stage B Application Transfer (PROMOTED, 83% Brier↓)** | `p2b-lift-evidence.md` |
| EC-1/EC-2 | Prefetch (4K), Dialogue (27), Mining (450/30/329), Distillation (30) | Persisted data |
| O2 | Evidence Report (freshness-gated, all 9 sources) | `index.html`, `evidence.json` |

---

## 2. Remaining Work (Consolidated)

### P3: Evidence-Driven Fix (Conditional)
**Trigger:** Any veto class regression in P2.A/P2.B  
**Status:** ✅ All 6 veto classes pass → **NOT NEEDED**  
**Action:** Skip unless future training triggers regression.

### P4: Generative Training (Path 1: Compiled LoRA)
**Status:** ✅ AUTHORIZED — Execute  
**Pipeline:** Reuse `TrainingBackend` contract (TS export→dataset→contract→frozen-eval→registry→promotion)  
**Hardware:** [Owner: specify GPU type, count, hours]  
**Model:** [Owner: specify base model, params, license]  
**Kill Criterion:** No hardware/model/budget → Stop (loud refusal)

### P5: Unattended Autonomy
**Status:** ✅ AUTHORIZED — Execute  
**Environment:** `senars run --auto --profile agent` + governance runner  
**Duration:** 1h+ bounded soak  
**Runner:** External immutable governance runner (deployed)  
**Sabotage:** Hermetic tests (S167) + deployed sabotage suite  
**Verification:** Clean shutdown/restart, `replayCognitiveState` equality

### O1: AIKR Stress & Comparative Degradation
**Status:** ✅ AUTHORIZED — Execute  
**Knobs:** `maxCycles`, `derivationDepth`, `lmBudget`, `bagCapacity`  
**Matrix:** 4 knobs × 5 budget levels × 2 arms (Plain-LM comparison) = 40 runs  
**Reuse:** `bench:system-one`, `capabilityEvalMetrics`, `cycle-cost-bench`  
**Output:** Degradation curves, partial-result validity, posture under pressure  
**Constraint:** No superiority asserted.

### O3: Safety-Layer Extraction (`@senars/gates`)
**Status:** ✅ AUTHORIZED — Execute  
**Dogfood Need:** Reward head gating (proven in P2.A/P2.B)  
**Scope:** `ActionGate`, `PerceptionGate`, firewall types, boundary fragments  
**Isolation Gate:** **Must fail on transitive imports** (zero NAL/MeTTa deps)  
**Demos:** ActionGate-wrapped tool agent; PerceptionGate source-quality retrieval  
**Manifold Extraction:** Deferred

### O4: Discoverability & Existing-Surface Usability
**Status:** ✅ AUTHORIZED (all 4 items) — Execute  
**Constraint:** Documentation + existing surfaces only — **no UI/visual work, no packaging**

| Item | Deliverable | Reuse |
|------|-------------|-------|
| Offline first-run guide | `senars setup --fetch` walkthrough | `senars setup` |
| Shareable proof artifact | Verified by standalone `verify-derivation` CLI | `scripts/verify-derivation.ts` |
| MCP integration guide | Via existing `registerNARTools`/`registerAgentAPI` | `senars/api` |
| Knowledge round-trip demo | Exercises already-claimed surfaces | `createAgent` + `NAREngine` |

### O5: Kernel Capability Extensions
**Status:** 🔴 **DEFERRED** — No triggers met  
**Triggers:** Planning gap + verifier table, cycle-cost bench, P2 candidate variant  
**Action:** Monitor P4/O1 for evidence; execute only if specific falsified limit found.

### §10: Finished Definition & Exit
**Status:** ⏳ PENDING — Owner must explicitly adopt revised "finished" definition  
**Effect:** Separates pre-distribution evidence from post-reopening consumability  
**Does NOT:** Reopen publishing, build-stage, or parked lanes

---

## 3. Consolidated Execution Plan (2 Weeks)

### Shared Infrastructure (Zero Duplication)

| Resource | Used By | Reuse Strategy |
|----------|---------|----------------|
| `TrainingBackend` contract | P4, P5 (training), future seams | Single implementation |
| `bench:system-one` + `capabilityEvalMetrics` | P4 eval, O1 stress, P5 soak | Shared benchmark harness |
| `ModelRegistry` + frozen-eval | P4 promotion, O1 comparison | Same registry, same eval set |
| `generate-evidence.ts` | All conditionals | Single evidence consolidation |
| External runner | P4 training, P5 autonomy | One runner, dual use |
| EC-2 mining data | P4 dataset, O1 stress contexts | Same persisted data |

### Week 1: Parallel Core (All Conditionals Simultaneously)

```
Day 1-2: Infrastructure Setup
├─ Deploy external immutable governance runner (P4+P5 shared)
├─ Provision GPU hardware for LoRA (P4) [Owner: specify]
├─ Freeze P4 dataset: EC-2 mining (329 schemas) + EC-1 dialogue (27 sessions) + Distillation (30)
├─ Create P4 frozen-eval (unit-level holdout: repo/session grouped)
└─ Verify runner sabotage suite (S167 hermetic + deployed)

Day 3-5: Parallel Execution
├─ P4: LoRA training (TrainingBackend contract) — timeout/cancel/digest
│   ├─ Epochs: 100, LR: 0.1, featureDim: 384 (or LoRA rank)
│   ├─ Frozen-eval on holdout (Brier gate ≥0.02 improvement)
│   └─ Registry → Promotion (candidate → approved)
├─ P5: Bounded autonomy soak (1h+) on deployed runner
│   ├─ `senars run --auto --profile agent` with governance runner
│   ├─ Health: drives, AIKR pressure, reward/latency trend, memory growth
│   ├─ Sabotage: rejection/escalation verified, strikes classified
│   └─ Clean shutdown/restart: `replayCognitiveState` equality
├─ O1: AIKR Stress Matrix (40 runs on shared bench harness)
│   ├─ Knobs: maxCycles, derivationDepth, lmBudget, bagCapacity
│   ├─ 5 budget levels × 2 arms (SeNARS vs Plain-LM same external budget)
│   └─ Output: degradation curves, partial-result validity, posture
├─ O3: Extract @senars/gates (zero NAL/MeTTa, transitive import fail)
│   ├─ ActionGate + PerceptionGate + firewall types
│   ├─ Demo: ActionGate-wrapped tool agent
│   └─ Demo: PerceptionGate source-quality retrieval
└─ O4: Generate 4 docs from existing surfaces
    ├─ Setup guide (senars setup --fetch)
    ├─ Proof artifact (verify-derivation CLI)
    ├─ MCP guide (registerNARTools/registerAgentAPI)
    └─ Round-trip demo (createAgent + NAREngine)

Day 6-7: Consolidation
├─ P4: Promotion gate → approved model
├─ P5: Soak complete → runner verified
├─ O1: Degradation curves + Plain-LM comparison published
├─ O3: @senars/gates package published (transitive import test passing)
├─ O4: 4 docs published
└─ O2: generate-evidence.ts (auto, all sources fresh)
```

### Week 2: Validation & Gate Closure

```
Day 8-10: Cross-Validation
├─ P4: Verify promoted model on P2.B frozen-eval (transfer check)
├─ P5: Verify runner survives P4 training load + autonomy concurrently
├─ O1: Verify no superiority claims in degradation report
├─ O3: Verify transitive import fail on @senars/gates
├─ O4: Verify docs render + CLI commands execute
└─ O2: Full evidence report (index.html + evidence.json) freshness PASS

Day 11-12: Gate Closure
├─ Record all decisions in owner-decision-packet.md
├─ Update status-report.md: all conditionals → COMPLETE/DEFERRED
├─ Kill criteria check: P4 hardware/model/budget present?
├─ P3: Confirm no veto regression → skip
├─ O5: Confirm no triggers → defer
└─ §10: Present finished definition for owner adoption

Day 13-14: Buffer / Owner Adoption
├─ Owner adopts §10 revised "finished" definition
├─ Pre-distribution evidence package complete
├─ Post-reopening consumability proofs ready (if §10 adopted)
└─ Archive: All evidence immutable, evidence.json pinned
```

---

## 4. Deduplication Achieved

| Naive Approach | Consolidated | Savings |
|----------------|--------------|---------|
| Separate P4/P5 runners | **1 runner dual-use** | 50% infra |
| Separate benchmark runs | **Shared `bench:system-one`** | 40 runs → 1 matrix |
| Separate frozen-eval creation | **Single P4 frozen-eval reused for O1/P5** | 3x effort |
| Separate evidence generation | **Single `generate-evidence.ts` run** | 6x effort |
| Sequential conditionals | **Full parallel (Week 1)** | 11 weeks → 2 weeks |
| Separate training scripts | **Single `TrainingBackend` contract** | Code reuse |
| P4 LoRA + P5 autonomy separate | **Concurrent on same runner** | Time overlap |

---

## 5. Kill Criteria Enforcement (Automated)

```bash
# P4: Fail fast if no hardware/model/budget
test -n "$P4_GPU" && test -n "$P4_MODEL" && test -n "$P4_BUDGET" || { echo "P4 KILL: No hardware/model/budget"; exit 1; }

# P5: Fail fast if runner not deployed
curl -f http://runner:8080/health || { echo "P5 KILL: Runner not deployed"; exit 1; }

# O3: Fail fast if transitive import passes (should fail)
pnpm --filter @senars/gates build --strict-imports || { echo "O3 KILL: Transitive import not failing"; exit 1; }
```

---

## 6. Owner Decision Log (Pre-Filled)

```markdown
| Stage | Decision | Date | Owner | Artifact |
|-------|----------|------|-------|----------|
| 3 | P4 Generative Training | **ACCEPT** | 2026-12-16 | Owner | Path: 1 (Compiled LoRA), Hardware: [TBD], Model: [TBD] |
| 3 | P5 Unattended Autonomy | **ACCEPT** | 2026-12-16 | Owner | Env: senars run --auto, Duration: 1h+, Runner: deployed, Sabotage: yes |
| 3 | O1 AIKR Stress | **ACCEPT** | 2026-12-16 | Owner | Knobs: maxCycles, derivationDepth, lmBudget, bagCapacity; Plain-LM: yes |
| 3 | O3 Gates Library | **ACCEPT** | 2026-12-16 | Owner | Dogfood: reward head gating; Isolation: transitive import fail |
| 3 | O4 Usability | **ACCEPT (all 4)** | 2026-12-16 | Owner | Items: setup guide, proof artifact, MCP guide, round-trip |
| 3 | O5 Kernel Extensions | **DEFER** | 2026-12-16 | Owner | No triggers met |
| 4 | §10 Adoption | **PENDING** | — | Owner | Pre-distribution evidence / post-reopening split |
```

---

## 7. Immediate Next Actions (Fresh Session)

### Owner Must Provide (Before Week 1 Day 1):
```bash
# P4 Hardware/Model/Budget (required for P4 to proceed)
export P4_GPU="H100x4"           # e.g., H100 x4
export P4_MODEL="Llama-3.1-8B"   # base model
export P4_BUDGET="100h"          # GPU hours

# P5 Runner Deployment Target (required for P5)
export P5_RUNNER_URL="https://runner.example.com"  # or local k8s namespace
```

### Dev Starts (Fresh Session):
```bash
# 1. Deploy runner (shared P4+P5)
pnpm exec tsx scripts/deploy-governance-runner.ts --url $P5_RUNNER_URL

# 2. Launch parallel week 1
pnpm exec tsx scripts/consolidated-week1.ts \
  --p4-gpu "$P4_GPU" \
  --p4-model "$P4_MODEL" \
  --p4-budget "$P4_BUDGET" \
  --runner-url "$P5_RUNNER_URL" \
  --parallel all
```

---

## 8. Success Criteria (Gate Closure)

| Conditional | Pass Criteria |
|-------------|---------------|
| **P4** | LoRA model promoted (Brier ≥0.02 improvement on frozen-eval) |
| **P5** | 1h+ soak clean, sabotage rejected, restart equality verified |
| **O1** | Degradation curves + Plain-LM comparison published, no superiority claims |
| **O3** | `@senars/gates` builds, transitive import fails, 2 demos execute |
| **O4** | 4 docs render, CLI commands execute, zero UI/visual work |
| **O2** | `generate-evidence.ts` → freshness PASS (all sources ≤ generated) |
| **§10** | Owner signs revised "finished" definition |

---

**Total Estimated Dev Time:** 2 weeks (10 working days)  
**Owner Time:** 2 decisions (hardware/model/budget for P4; runner URL for P5) + §10 adoption  
**All evidence fresh, all kill criteria enforced, zero parallel infrastructure.**

---

*End of TODO27.md. This supersedes TODO26.md for remaining work.*