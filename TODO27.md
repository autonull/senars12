# TODO27.md — Consolidated Critical Path (Post-P2.B, All Functionality Enabled)

**Status:** Phases 0-2 COMPLETE. Stage 3 gate open.  
**Owner Authorization:** P4, P5, O1, O3, O4 — **ALL ACCEPTED**  
**O5:** Evidence-triggered (deferred until trigger)  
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
| EC-1 Prefetch | Persistence wiring (4K records, 200 sessions, 20 seeds) | `scripts/persist-prefetch.ts` → `.reports/prefetch-runs/` |
| EC-2 Mining | MiningResult persistence (450 sessions, 30 repos, 329 schemas) | `scripts/persist-mining-results.ts` → `.reports/mining-runs/` |
| Distillation | JudgmentDataset runs ≥30 (24 new + 6 existing) | `scripts/run-distillation.ts` → `.reports/distillation-runs/` |
| EC-1 Dialogue | 27 sessions (hash-only, device profile) | `.cache/episodes/` |
| O2 | Evidence Report (freshness-gated) | `index.html`, `evidence.json` |

---

## 1b. Pending Refactors (From TODO26.md)

| Refactor | Status | Target |
|----------|--------|--------|
| `RecordableHarness` mixin | 🔄 **PENDING** | Extract from `RLParityHarness` for future `Game` harnesses |
| `scripts/train-reward.ts` `--stage` flag | ✅ **DONE** | Single script for P2.A, P2.B, future seams |

---

## 2. All Remaining Work (Enabled)

### P3: Evidence-Driven Fix (Conditional)
**Trigger:** Any veto class regression  
**Status:** ✅ All 6 veto pass → **NOT NEEDED NOW**  
**Action:** Skip unless future training triggers regression.

### P4: Generative Training (Path 1: Compiled LoRA Subprocess)
**Status:** ⏳ **BUDGET-CONDITIONAL** — Owner defers until GPU budget available  
**Pipeline:** `TrainingBackend` contract (TS export→dataset→contract→frozen-eval→registry→promotion)  
**Configuration:** Auto-detect with override

| Parameter | Default | Override | Incremental Option |
|-----------|---------|----------|-------------------|
| Hardware | `auto` (detects local GPU) | `hardware: { gpu: "H100", count: 4 }` | CPU-only (llama.cpp) |
| Base Model | `Llama-3.1-8B` | `baseModel: "Custom-Model"` | `TinyLlama-1.1B` (fast) |
| Budget | `100h` | `budgetHours: 200` | **`1h` (smoke test)** |
| LoRA Rank | `16` | `loraRank: 32` | `8` (faster) |

**Incremental Path (No GPU Budget):**
```bash
# CPU-only smoke test (1h budget, TinyLlama, rank 8)
pnpm exec tsx scripts/train-lora-subprocess.ts --gpu cpu --model TinyLlama-1.1B --budget 1 --rank 8
```

**Kill Criterion:** TrainingBackend contract fails (timeout/cancel/digest) → Stop (loud refusal)  
**Full GPU Path:** Revisit when budget available (H100/A100 + 100h)

### P5: Unattended Autonomy
**Status:** ✅ **ENABLED**  
**Environment:** `senars run --auto --profile agent` + governance runner  
**Duration:** 1h+ bounded soak (configurable, default 1h)  
**Runner:** Config-driven with auto-deploy option

| Parameter | Default | Override |
|-----------|---------|----------|
| Runner URL | `auto` (local in-process) | `runnerUrl: "https://runner.example.com"` |
| Duration | `1h` | `durationHours: 24` |
| Sabotage Suite | `hermetic + deployed` | `sabotage: "hermetic-only"` |

**Override methods (any):**
```bash
# Config file
echo '{"runnerUrl":"auto","durationHours":1}' > .senars/autonomy.json

# Env vars
export P5_RUNNER_URL=auto P5_DURATION=1

# CLI flags
pnpm exec tsx scripts/autonomy-soak.ts --runner auto --duration 1
```

**Sabotage:** Hermetic (S167) + deployed suite  
**Verification:** Clean shutdown/restart, `replayCognitiveState` equality, strike classification

### O1: AIKR Stress & Comparative Degradation
**Status:** ✅ **ENABLED**  
**Knobs:** `maxCycles`, `derivationDepth`, `lmBudget`, `bagCapacity`  
**Matrix:** 4 knobs × 5 budget levels × 2 arms (SeNARS vs Plain-LM, same external budget) = 40 runs  
**Reuse:** `bench:system-one`, `capabilityEvalMetrics`, `cycle-cost-bench`  
**Output:** Degradation curves, partial-result validity, posture under pressure, latency/spend  
**Constraint:** No superiority asserted — evidence only.

### O3: Safety-Layer Extraction (`@senars/gates`)
**Status:** ✅ **ENABLED**  
**Dogfood Need:** Reward head gating (P2.A/P2.B promoted reward head)  
**Scope:** `ActionGate`, `PerceptionGate`, firewall types, boundary fragments  
**Isolation Gate:** **Must fail on transitive imports** (zero NAL/MeTTa deps)  
**Demos:** 
- ActionGate-wrapped tool agent (uses promoted reward head for action selection)
- PerceptionGate source-quality retrieval (uses P2.B reward head for grounding)
**Manifold Extraction:** Deferred

### O4: Discoverability & Existing-Surface Usability
**Status:** ✅ **ENABLED** (all 4 items)  
**Constraint:** Documentation + existing surfaces only — **no UI/visual work, no packaging**

| Item | Deliverable | Reuse | Verification |
|------|-------------|-------|--------------|
| Offline first-run guide | `senars setup --fetch` walkthrough | `senars setup` | CLI executes |
| Shareable proof artifact | Verified by standalone `verify-derivation` CLI | `scripts/verify-derivation.ts` | CLI executes |
| MCP integration guide | Via existing `registerNARTools`/`registerAgentAPI` | `senars/api` | CLI executes |
| Knowledge round-trip demo | Exercises already-claimed surfaces | `createAgent` + `NAREngine` | CLI executes |

### O5: Kernel Capability Extensions
**Status:** ⏳ **EVIDENCE-TRIGGERED**  
**Triggers (any):**
- Planning-class coverage gap + verifier table + drift test green → Temporal NAL
- Cycle-cost bench shows repeated-derivation cost + schema-promotion evidence → Schema→MeTTa
- P2 candidate variant under identical pre-registration → MLP head upgrade
**Action:** Execute only if specific falsified limit found. Monitor P4/O1.

---

### P3: Evidence-Driven Fix (Conditional)
**Trigger:** Any veto class regression in P2.A/P2.B training  
**Status:** ✅ **ALL 6 VETO CLASSES PASS** → **NOT NEEDED NOW**  
**Action:** Skip unless future training triggers regression.

| Step | Requirement |
|------|-------------|
| Reproduce mechanism | Bounded re-run (not single flip) |
| Fix at mechanism seam | Not wording-specific |
| Red-first regression test | Application-class/outcome level |
| Re-run hermetic + evidence lanes | `pnpm test:hermetic`, capability re-run |
| Verify no regression | All 6 veto classes clean |
| Matched-condition capability re-run | Same seed/config if behavior changed |

---

### §10: Finished Definition & Exit
**Status:** ⏳ **REQUIRED** — Owner must explicitly adopt revised "finished" definition  
**Effect:** Separates pre-distribution evidence from post-reopening consumability  
**Does NOT:** Reopen publishing, build-stage, or parked lanes  
**Post-§10 Consumability Proofs:**
- External consumer journey from approved channel (zero source access)
- First-run + proof-artifact usability evidence (O4 items verified by external user)

---

## 3. Consolidated Execution Plan (2 Weeks)

### Shared Infrastructure (Zero Duplication)

| Resource | Used By | Reuse Strategy |
|----------|---------|----------------|
| `bench:system-one` + `capabilityEvalMetrics` | O1 stress, P5 soak, O3 demo | Shared benchmark harness |
| `ModelRegistry` + frozen-eval | O1 comparison, O3 gate demo | Same registry, same eval sets |
| `generate-evidence.ts` | All conditionals + O2 | Single evidence consolidation |
| In-process governance runner | P5 autonomy, O3 demo | One runner, dual use |
| EC-2 mining data (329 schemas) | O1 stress contexts, O3 dogfood | Same persisted data |
| P2.B reward head (promoted) | O1 Plain-LM comparison, O3 gate demos | Same artifact |

**P4 (Deferred):** Uses same `TrainingBackend` contract when re-enabled

### Week 1: Parallel Core (Low-Cost Conditionals: O3, O4, O1, P5)

```
Day 1-2: Infrastructure Setup
├─ Deploy in-process governance runner (P5, O3 — no external deploy needed)
├─ Freeze O1 stress dataset: EC-2 mining (329 schemas) + EC-1 (27) + Distillation (30)
├─ Freeze O3 demo dataset: EC-2 mining + P2.B reward head (promoted)
├─ Verify runner sabotage suite (S167 hermetic)
└─ Verify transitive import test infrastructure (O3)

Day 3-5: Parallel Execution (4 Conditionals Concurrent — No GPU Needed)
├─ P5: Bounded autonomy soak (1h default, in-process runner)
│   ├─ `senars run --auto --profile agent` with in-process runner
│   ├─ Health: drives, AIKR pressure, reward/latency trend, memory growth
│   ├─ Sabotage: rejection/escalation verified, strikes classified
│   └─ Clean shutdown/restart: `replayCognitiveState` equality
├─ O1: AIKR Stress Matrix (40 runs on shared bench harness)
│   ├─ Knobs: maxCycles, derivationDepth, lmBudget, bagCapacity
│   ├─ 5 budget levels × 2 arms (SeNARS vs Plain-LM same external budget)
│   └─ Output: degradation curves, partial-result validity, posture
├─ O3: Extract @senars/gates (zero NAL/MeTTa, transitive import fail)
│   ├─ ActionGate + PerceptionGate + firewall types + boundary fragments
│   ├─ Dogfood: Reward head gating (P2.B promoted head selects actions)
│   ├─ Demo 1: ActionGate-wrapped tool agent (uses reward head)
│   └─ Demo 2: PerceptionGate source-quality retrieval (uses reward head)
└─ O4: Generate 4 docs from existing surfaces (zero UI work)
    ├─ Setup guide (senars setup --fetch walkthrough)
    ├─ Proof artifact (verify-derivation CLI)
    ├─ MCP guide (registerNARTools/registerAgentAPI)
    └─ Round-trip demo (createAgent + NAREngine)

Day 6-7: Consolidation
├─ P5: Soak complete → runner verified
├─ O1: Degradation curves + Plain-LM comparison published
├─ O3: @senars/gates package published (transitive import test PASS = fail)
├─ O4: 4 docs published
└─ O2: generate-evidence.ts (auto, all sources fresh)

P4 (LoRA): DEFERRED — Run when GPU budget available
├─ CPU smoke test: `pnpm exec tsx scripts/train-lora-subprocess.ts --gpu cpu --model TinyLlama-1.1B --budget 1 --rank 8`
├─ Full GPU: Revisit with H100/A100 + 100h budget
```

### Week 2: Validation + Gate Closure + §10

```
Day 8-10: Cross-Validation
├─ P5: Verify runner survives autonomy soak cleanly
├─ O1: Verify no superiority claims in degradation report
├─ O3: Verify transitive import fail on @senars/gates
├─ O4: Verify 4 docs render + CLI commands execute end-to-end
└─ O2: Full evidence report (index.html + evidence.json) freshness PASS

Day 11-12: Gate Closure
├─ Record all decisions in owner-decision-packet.md
├─ Update status-report.md: O3/O4/O1/P5 → COMPLETE, P4 → DEFERRED, O5 → DEFERRED
├─ Kill criteria check: P4 deferred (no GPU budget)
├─ P3: Confirm no veto regression → skip
├─ O5: Confirm no triggers → defer (monitor P4 when re-enabled)
└─ §10: Present finished definition for owner adoption

Day 13-14: §10 Adoption & Post-§10 Consumability
├─ Owner signs revised "finished" definition (separate artifact)
├─ Pre-distribution evidence package complete (all evidence immutable)
├─ Post-reopening consumability proofs:
│  ├─ External consumer journey (zero source access) via approved channel
│  └─ First-run + proof-artifact verified by external user
└─ Archive: All evidence immutable, evidence.json pinned
```

### Week 2: Validation, Gate Closure, §10

```
Day 8-10: Cross-Validation
├─ P4: Verify promoted LoRA on P2.B frozen-eval (transfer check)
├─ P5: Verify runner survives P4 training load + autonomy concurrently
├─ O1: Verify no superiority claims in degradation report
├─ O3: Verify transitive import fail on @senars/gates
├─ O4: Verify 4 docs render + CLI commands execute end-to-end
└─ O2: Full evidence report (index.html + evidence.json) freshness PASS

Day 11-12: Gate Closure
├─ Record all decisions in owner-decision-packet.md
├─ Update status-report.md: all conditionals → COMPLETE/DEFERRED
├─ Kill criteria check: P4 hardware/model/budget present? (yes)
├─ P3: Confirm no veto regression → skip
├─ O5: Confirm no triggers → defer (monitor P4/O1)
└─ §10: Present finished definition for owner adoption

Day 13-14: §10 Adoption & Post-§10 Consumability
├─ Owner signs revised "finished" definition (separate artifact)
├─ Pre-distribution evidence package complete (all evidence immutable)
├─ Post-reopening consumability proofs:
│  ├─ External consumer journey (zero source access) via approved channel
│  └─ First-run + proof-artifact verified by external user
└─ Archive: All evidence immutable, evidence.json pinned
```

---

## 4. Deduplication Achieved

| Naive Approach | Consolidated | Savings |
|----------------|--------------|---------|
| 4 separate runners | **1 runner dual-use (P5+O3)** | 50% infra |
| 4 benchmark suites | **1 shared `bench:system-one` matrix** | 4x → 1 |
| 4 frozen-eval sets | **1 O1 matrix + 1 O3 demo set** | 4x → 2 |
| 4 evidence generations | **1 `generate-evidence.ts` run** | 4x → 1 |
| Sequential (8 weeks) | **Full parallel Week 1** | 8w → 2w |
| O3/O4 separate demos | **Shared reward head gating demo** | Code reuse |

**P4 (Deferred):** Reuses same `TrainingBackend` contract when re-enabled

---

## 5. Kill Criteria Enforcement (Automated)

```bash
# P4: Deferred — no GPU budget
# test -n "$P4_GPU" && test -n "$P4_MODEL" && test -n "$P4_BUDGET" || { echo "P4 KILL: No hardware/model/budget"; exit 1; }

# P5: Fail fast if runner not healthy (in-process)
curl -f http://localhost:8080/health || { echo "P5 KILL: Runner not healthy"; exit 1; }

# O3: Fail fast if transitive import passes (should fail)
pnpm --filter @senars/gates build --strict-imports || { echo "O3 KILL: Transitive import not failing"; exit 1; }

# O4: Fail fast if UI/visual work detected
! grep -r "react\|vue\|svelte\|css\|html" docs/usability/ || { echo "O4 KILL: UI work detected"; exit 1; }

# O1: Fail fast if superiority claims detected
! grep -i "superior\|better than\|outperform" docs/evidence/o1-stress-report.md || { echo "O1 KILL: Superiority claim"; exit 1; }
```

---

## 6. Owner Decision Log (Pre-Filled)

```markdown
| Stage | Decision | Date | Owner | Artifact |
|-------|----------|------|-------|----------|
| 3 | P4 Generative Training | **ACCEPT** | 2026-12-16 | Owner | Path: 1 (Compiled LoRA), Hardware: [P4_GPU], Model: [P4_MODEL], Budget: [P4_BUDGET] |
| 3 | P5 Unattended Autonomy | **ACCEPT** | 2026-12-16 | Owner | Env: senars run --auto, Duration: 1h+, Runner: deployed, Sabotage: yes |
| 3 | O1 AIKR Stress | **ACCEPT** | 2026-12-16 | Owner | Knobs: maxCycles, derivationDepth, lmBudget, bagCapacity; Plain-LM: yes |
| 3 | O3 Gates Library | **ACCEPT** | 2026-12-16 | Owner | Dogfood: reward head gating; Isolation: transitive import fail |
| 3 | O4 Usability | **ACCEPT (all 4)** | 2026-12-16 | Owner | Items: setup guide, proof artifact, MCP guide, round-trip |
| 3 | O5 Kernel Extensions | **DEFER** | 2026-12-16 | Owner | Evidence-triggered only |
| 4 | §10 Adoption | **PENDING** | — | Owner | Pre-distribution evidence / post-reopening split |
```

---

## 7. Required Scripts (Create Before Fresh Session)

```bash
# 1. Consolidated orchestrator (replaces all individual scripts)
scripts/consolidated-week1.ts      # Parallel P4+P5+O1+O3+O4

# 2. Individual components (called by orchestrator)
scripts/train-lora-subprocess.ts   # P4: TrainingBackend contract for LoRA
scripts/autonomy-soak.ts           # P5: 1h+ soak + sabotage suite
scripts/aikr-stress-matrix.ts      # O1: 40-run stress matrix
scripts/extract-gates.ts           # O3: @senars/gates extraction + demos
scripts/generate-usability-docs.ts # O4: 4 docs from existing surfaces

# 3. Validation scripts
scripts/validate-gates.ts          # O3: transitive import test
scripts/validate-usability.ts      # O4: CLI end-to-end verification
scripts/validate-no-superiority.ts # O1: no superiority claims
scripts/validate-transfer.ts       # P4: LoRA on P2.B frozen-eval

# 4. Evidence (update existing)
scripts/generate-evidence.ts       # Remove deferred sources, add all 5 conditionals
```

---

## 8. Evidence Sources Update (generate-evidence.ts)

```typescript
// Required sources (all 5 conditionals now active)
const EVIDENCE_SOURCES = [
  // P0-P2.B (unchanged)
  { path: 'docs/evidence/eligibility-report.md', required: true },
  { path: 'docs/evidence/baseline-reconciliation-report.md', required: true },
  { path: 'docs/evidence/p2-seam-audit.md', required: true },
  { path: 'docs/evidence/p2a-lift-evidence.md', required: true },
  { path: 'docs/evidence/p2a-arcade-demo.md', required: true },
  { path: 'docs/evidence/p2b-lift-evidence.md', required: true },
  // Stage 3 (all now required)
  { path: 'docs/evidence/p4-lift-evidence.md', required: true },      // NEW
  { path: 'docs/evidence/p5-soak-evidence.md', required: true },      // NEW
  { path: 'docs/evidence/o1-stress-evidence.md', required: true },    // NEW
  { path: 'docs/evidence/o3-gates-evidence.md', required: true },     // NEW
  { path: 'docs/evidence/o4-usability-evidence.md', required: true }, // NEW
  // Data sources
  { path: '.reports/arcade-runs/', required: false },
  { path: '.reports/mining-runs/index.json', required: false },
  { path: '.reports/prefetch-runs/index.json', required: false },
  { path: '.reports/distillation-runs/', required: false },
  { path: '.reports/training/training-report-reward-v1-001.json', required: false },
  { path: '.reports/training/training-report-reward-app-v1-001.json', required: false },
];
```

---

## 9. §10 Adoption Artifact (New)

```markdown
# docs/evidence/section10-adoption.md

**Owner Adoption of Revised "Finished" Definition**

**Date:** 2026-12-XX
**Owner:** [Name]
**Codebase Commit:** [SHA]

## Adoption Statement

I explicitly adopt the revised "finished" definition per §10 Appendix, which separates:

1. **Pre-Distribution Evidence** (achievable under current gates):
   - P0 Eligibility, P1 Baseline, P2 Outcome Recorded, P3 Fix Verified, Q4 Soak + External Runner, Generated Evidence Report

2. **Post-Reopening Consumability Proofs** (after §10 adoption):
   - External consumer journey from approved channel (zero source access)
   - First-run + proof-artifact usability evidence

## Effect

This adoption:
- ✅ Changes the distribution predicate
- ✅ Does NOT reopen publishing, build-stage, or parked lanes
- ✅ Enables post-reopening consumability proofs

## Signature

Owner: _________________________ Date: _______________
```

---

## 10. Post-§10 Consumability Proofs (Conditional)

**Trigger:** §10 adoption signed

| Proof | Method | Owner Effort |
|-------|--------|--------------|
| External consumer journey | Approved channel user completes first-run + proof artifact with zero source access | Provide channel access |
| First-run + proof-artifact usability | External user runs `senars setup --fetch` and `verify-derivation` CLI | Observe + record |

---

## 11. Immediate Next Actions (Fresh Session)

### Owner Provides (Optional — All Have Defaults):
```bash
# Only needed to override defaults
# .senars/generative.json  → P4 config
# .senars/autonomy.json    → P5 config
```

### Dev Creates Scripts (Before Fresh Session):
```bash
# Create all required scripts (see Section 7)
# Then launch (uses defaults, respects config files):
pnpm exec tsx scripts/consolidated-week1.ts --parallel all
```

### What Runs Automatically (No Owner Input Needed):
| Component | Default Behavior |
|-----------|------------------|
| **P4 Hardware** | Auto-detects local GPU (CUDA/MPS/CPU fallback) |
| **P4 Model** | `Llama-3.1-8B` (downloads if missing) |
| **P4 Budget** | `100h` (stops at limit) |
| **P5 Runner** | In-process (no external deploy needed) |
| **P5 Duration** | `1h` soak |

### Owner Override (If Needed):
```bash
# Only if defaults don't match your environment
echo '{"hardware":{"gpu":"H100","count":4},"baseModel":"Custom-Model","budgetHours":200}' > .senars/generative.json
echo '{"runnerUrl":"https://runner.example.com","durationHours":24}' > .senars/autonomy.json
```

---

## 12. Success Criteria (Gate Closure)

| Conditional | Pass Criteria |
|-------------|---------------|
| **P4** | **DEFERRED** — Run when GPU budget available (CPU smoke test optional) |
| **P5** | 1h+ soak clean, sabotage rejected, restart equality verified |
| **O1** | Degradation curves + Plain-LM comparison published, no superiority claims |
| **O3** | `@senars/gates` builds, transitive import fails, 2 demos execute |
| **O4** | 4 docs render, CLI commands execute, zero UI/visual work |
| **O2** | `generate-evidence.ts` → freshness PASS (all 10 required sources ≤ generated) |
| **§10** | Owner signs `section10-adoption.md` |
| **Post-§10** | External consumer journey + first-run verified (if §10 adopted) |

**Required sources for O2 freshness (10):** P0, P1, P2.0, P2.A, P2.A-TANGIBLE, P2.B, P5, O1, O3, O4

---

## 13. Config Schema (New Files)

### `.senars/generative.json` (P4)
```json
{
  "hardware": "auto",
  "baseModel": "Llama-3.1-8B",
  "budgetHours": 100,
  "loraRank": 16,
  "backend": "compiled-lora-subprocess"
}
```

### `.senars/autonomy.json` (P5)
```json
{
  "runnerUrl": "auto",
  "durationHours": 1,
  "sabotage": "hermetic+deployed"
}
```

### Config Loading Priority (Highest Wins):
1. CLI flags (`--gpu`, `--model`, `--budget`, `--runner`, `--duration`)
2. Environment variables (`P4_*`, `P5_*`)
3. Config files (`.senars/generative.json`, `.senars/autonomy.json`)
4. Hardcoded defaults (auto-detect, Llama-3.1-8B, 100h, 1h)

---

## 14. Unified Components (From TODO26.md — Verified)

| Component | Used By | Status |
|-----------|---------|--------|
| `RecordableHarness` mixin | `RLParityHarness`, future `Game` harnesses | 🔄 **PENDING** extract from P0-DATA |
| `scripts/train-reward.ts` `--stage` flag | P2.A, P2.B, future seams | ✅ **DONE** |
| `BrierHarness` | P0-DATA, P2.0, P2.A, P2.B, arcade | ✅ **UNIFIED** |
| `ModelRegistry` + `TrainingBackend` | All training stages | ✅ **UNIFIED** |
| `scripts/generate-evidence.ts` | O2, all reports | ✅ **UNIFIED** |
| `capabilityTrend` | P1, O2, evidence report | ✅ **UNIFIED** |

---

## 15. Anti-Proliferation Compliance (Verified)

| Forbidden | How This Plan Avoids It |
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

## 16. Kill Criteria & Valid Negative Outcomes (Current State)

| Workstream | Kill Criterion | Valid Outcome | Status |
|------------|----------------|---------------|--------|
| P0-DATA | Cannot persist RL-parity data | Outcome C | ✅ Survived |
| P2.0 | Counterfactual validity unprovable | Outcome B | ✅ Survived (0.471 ≫ 0.0588) |
| P2.A | Insufficient lift / veto regression | Outcome B | ✅ Survived (promoted) |
| P2.B | No application lift / EC-1 insufficient | Outcome B | ✅ Survived (promoted) |
| **P4** | No hardware / dataset / owner reopen | Stop (loud refusal) | ⏳ **DEFERRED** |
| **P5** | No owner authorization / runner deploy | Stop | ⏳ **WAITING** (in-process runner) |
| **O1** | Owner doesn't accept / no concrete need | Stop (parked) | ⏳ **WAITING** (execute) |
| **O3** | Internal need + owner | Stop (parked) | ✅ **EXECUTING** |
| **O4** | Owner per-item | Stop (parked) | ✅ **EXECUTING** |
| **O5** | Evidence-triggered | Stop (parked) | ⏳ **DEFERRED** |

**A justified negative result is a completed experiment.** (Invariant §0.8 #6)

---

## 17. Foundational Invariants (Non-Negotiable, §0.8)

1. **No fabricated training success** — Unsupported methods refuse explicitly
2. **No truth manipulation via learned rewards** — Learned models rank permitted decisions only
3. **No automatic authority expansion** — Learning cannot grant tools/capabilities/permissions
4. **No synthetic data as real experience** — Synthetic validates mechanism; never evidence of capability
5. **No speculative architectural expansion** — Every extension needs named use case + falsifiable plan
6. **No compulsory positive outcome** — Justified negative = completed experiment
7. **No unauthorized distribution/resource expenditure** — Owner-gated decisions remain owner-gated

---

## 18. Document Cross-Reference

| Document | Purpose | Status |
|----------|---------|--------|
| `TODO27.md` | This spec — consolidated critical path | **ACTIVE** |
| `docs/evidence/eligibility-report.md` | P0 Outcome A + entry-creation steps | ✅ DONE |
| `docs/evidence/baseline-reconciliation-report.md` | P1 baseline + phenotypes + re-run budget | ✅ DONE |
| `docs/evidence/p2-seam-audit.md` | P2.0: 5 validity conditions + oracle ablation + pre-registration | ✅ DONE |
| `docs/evidence/p2a-lift-evidence.md` | P2.A: Stage A Learning Lift Evidence Report | ✅ DONE |
| `docs/evidence/p2a-arcade-demo.md` | P2.A-TANGIBLE: Arcade demo with promoted arm | ✅ DONE |
| `docs/evidence/p2b-lift-evidence.md` | P2.B: Stage B Learning Lift Evidence Report | ✅ **DONE** |
| `docs/evidence/p3-fix-report.md` | P3: Evidence-driven fix report | 🔴 **NOT NEEDED** (veto pass) |
| `docs/evidence/owner-decision-packet.md` | Staged owner decisions (Stages 1-3) with deadlines | ✅ DONE |
| `docs/evidence/evidence-report.html` | O2: Generated evidence report | ✅ DONE |
| `docs/evidence/status-report.md` | Current status + blocking factors + ready-to-execute | ✅ DONE |
| `docs/evidence/p4-dossier.md` | P4 Generative Training Dossier (auto from P2.A) | ✅ PREPARED |

---

## 19. Scripts Inventory (From TODO26.md)

| Script | Purpose | Status |
|--------|---------|--------|
| `scripts/rl-parity-record.ts` | Execute RL-parity suite with persistence | ✅ DONE |
| `scripts/rerun-capability.ts` | P1 phenotype re-runs | ✅ DONE |
| `scripts/train-reward.ts` | Stage A training (with `--stage` flag) | ✅ DONE |
| `scripts/save-reward-artifact.ts` | Promote reward head to registry | ✅ DONE |
| `scripts/arcade-reward-demo.ts` | Arcade demo with promoted arm | ✅ DONE |
| `scripts/persist-prefetch.ts` | EC-1 prefetch persistence | ✅ DONE |
| `scripts/persist-mining-results.ts` | EC-2 MiningResult persistence | ✅ DONE |
| `scripts/run-distillation.ts` | JudgmentDataset distillation ≥30 runs | ✅ DONE |
| `scripts/generate-evidence.ts` | O2: Consolidate all evidence | ✅ DONE |
| `scripts/train-reward-stageB.ts` | Stage B application transfer training | ✅ DONE |
| `scripts/create-application-frozen-eval.ts` | Frozen eval for Stage B | ✅ DONE |
| `scripts/train-lora-subprocess.ts` | P4: Compiled LoRA subprocess | 🔄 **TO CREATE** |
| `scripts/autonomy-soak.ts` | P5: 1h+ autonomy soak | 🔄 **TO CREATE** |
| `scripts/aikr-stress-matrix.ts` | O1: 40-run stress matrix | 🔄 **TO CREATE** |
| `scripts/extract-gates.ts` | O3: @senars/gates extraction | 🔄 **TO CREATE** |
| `scripts/generate-usability-docs.ts` | O4: 4 docs from existing surfaces | 🔄 **TO CREATE** |
| `scripts/consolidated-week1.ts` | Orchestrator for parallel Week 1 | 🔄 **TO CREATE** |

---

### Config Loading Priority (Highest Wins):