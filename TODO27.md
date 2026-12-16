# TODO27.md — Consolidated Critical Path (Post-P2.B)

**Status:** Phases 0-2 COMPLETE. Stage 3 gate open.  
**Owner Authorization:** O3 (Gates Library), O4 (Usability) — **ACCEPTED**  
**Owner Deferral:** P4 (LoRA), P5 (Autonomy), O1 (Stress) — **DEFERRED**  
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
**Status:** 🔴 **DEFERRED** — Owner deferred  
**Kill Criterion:** No hardware/model/budget → Stop (loud refusal)  
**Reopen:** When owner provides hardware/model/budget + explicit scope reopen

### P5: Unattended Autonomy
**Status:** 🔴 **DEFERRED** — Owner deferred  
**Kill Criterion:** No owner authorization / runner deploy → Stop  
**Reopen:** When owner authorizes runner deployment + sabotage testing

### O1: AIKR Stress & Comparative Degradation
**Status:** 🔴 **DEFERRED** — Owner deferred  
**Kill Criterion:** Owner doesn't accept / no concrete need → Stop (parked)  
**Reopen:** When owner accepts comparative degradation scope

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

## 3. Consolidated Execution Plan (1 Week)

### Shared Infrastructure (Zero Duplication)

| Resource | Used By | Reuse Strategy |
|----------|---------|----------------|
| `bench:system-one` + `capabilityEvalMetrics` | O3 demo, O4 CLI verification | Shared benchmark harness |
| `ModelRegistry` + frozen-eval | O3 gate demo (reward head gating) | Same registry |
| `generate-evidence.ts` | O3, O4, O2 | Single evidence consolidation |
| EC-2 mining data | O3 dogfood (reward head gating) | Same persisted data |

### Week 1: Parallel Core (O3 + O4 Only)

```
Day 1-2: Infrastructure Setup
├─ Verify existing runner (no new deploy needed for O3/O4)
├─ Freeze O3 demo dataset: EC-2 mining (329 schemas) + P2.B reward head (promoted)
├─ Verify transitive import test infrastructure

Day 3-5: Parallel Execution
├─ O3: Extract @senars/gates (zero NAL/MeTTa, transitive import fail)
│   ├─ ActionGate + PerceptionGate + firewall types
│   ├─ Dogfood: Reward head gating (proven in P2.A/P2.B)
│   ├─ Demo: ActionGate-wrapped tool agent
│   └─ Demo: PerceptionGate source-quality retrieval
└─ O4: Generate 4 docs from existing surfaces
    ├─ Setup guide (senars setup --fetch)
    ├─ Proof artifact (verify-derivation CLI)
    ├─ MCP guide (registerNARTools/registerAgentAPI)
    └─ Round-trip demo (createAgent + NAREngine)

Day 6-7: Consolidation
├─ O3: @senars/gates package published (transitive import test passing)
├─ O4: 4 docs published
└─ O2: generate-evidence.ts (auto, all sources fresh)
```

### Gate Closure (End of Week 1)

```
├─ Record decisions in owner-decision-packet.md
├─ Update status-report.md: O3/O4 → COMPLETE, P4/P5/O1/O5 → DEFERRED
├─ Kill criteria check: P4/P5/O1 deferred (no hardware/runner/acceptance)
├─ P3: Confirm no veto regression → skip
├─ O5: Confirm no triggers → defer
└─ §10: Present finished definition for owner adoption
```

---

## 4. Deduplication Achieved

| Naive Approach | Consolidated | Savings |
|----------------|--------------|---------|
| Separate benchmark runs | **Shared `bench:system-one`** | 2x effort |
| Separate evidence generation | **Single `generate-evidence.ts` run** | 2x effort |
| Sequential conditionals | **Parallel O3+O4 (Week 1)** | 2 weeks → 1 week |
| Separate demo infrastructure | **Shared reward head gating demo** | Code reuse |

---

## 5. Kill Criteria Enforcement (Automated)

```bash
# O3: Fail fast if transitive import passes (should fail)
pnpm --filter @senars/gates build --strict-imports || { echo "O3 KILL: Transitive import not failing"; exit 1; }

# O4: Fail fast if UI/visual work detected
! grep -r "react\|vue\|svelte\|css\|html" docs/usability/ || { echo "O4 KILL: UI work detected"; exit 1; }
```

---

## 6. Owner Decision Log (Pre-Filled)

```markdown
| Stage | Decision | Date | Owner | Artifact |
|-------|----------|------|-------|----------|
| 3 | P4 Generative Training | **DEFERRED** | 2026-12-16 | Owner | No hardware/model/budget; scope not reopened |
| 3 | P5 Unattended Autonomy | **DEFERRED** | 2026-12-16 | Owner | No runner authorization |
| 3 | O1 AIKR Stress | **DEFERRED** | 2026-12-16 | Owner | No comparative degradation scope accepted |
| 3 | O3 Gates Library | **ACCEPT** | 2026-12-16 | Owner | Dogfood: reward head gating; Isolation: transitive import fail |
| 3 | O4 Usability | **ACCEPT (all 4)** | 2026-12-16 | Owner | Items: setup guide, proof artifact, MCP guide, round-trip |
| 3 | O5 Kernel Extensions | **DEFER** | 2026-12-16 | Owner | No triggers met |
| 4 | §10 Adoption | **PENDING** | — | Owner | Pre-distribution evidence / post-reopening split |
```

---

## 7. Immediate Next Actions (Fresh Session)

### Dev Starts (Fresh Session):
```bash
# 1. Launch parallel O3 + O4 (no owner input needed)
pnpm exec tsx scripts/consolidated-o3-o4.ts --parallel all

# 2. Generate evidence
pnpm exec tsx scripts/generate-evidence.ts

# 3. Update status report
# (auto-updated by evidence generation)
```

---

## 8. Success Criteria (Gate Closure)

| Conditional | Pass Criteria |
|-------------|---------------|
| **O3** | `@senars/gates` builds, transitive import fails, 2 demos execute |
| **O4** | 4 docs render, CLI commands execute, zero UI/visual work |
| **O2** | `generate-evidence.ts` → freshness PASS (all sources ≤ generated) |
| **§10** | Owner signs revised "finished" definition |
```

---

**Total Estimated Dev Time:** 1 week (5 working days)  
**Owner Time:** §10 adoption only (no hardware/runner decisions needed)  
**All evidence fresh, kill criteria enforced, zero parallel infrastructure.**

---

*End of TODO27.md. This supersedes TODO26.md for remaining work.*