# Owner Decision Packet — Staged Decisions with Deadlines

**Status:** 🔄 **ACTIVE** — Stage 3 (Strategic Conditionals) open

**Date:** 2026-12-16

**Codebase commit:** `1acc7afc3` (P2.B complete)

---

## 1. Stage 1: Foundation Entry (COMPLETE ✅)

| Decision | Status | Date | Notes |
|---|---|---|---|
| Accept P0 (RL-parity data acquisition) | ✅ **ACCEPTED** | 2026-12-16 | Eligibility Report records acceptance |
| Accept P1 (Baseline Reconciliation) | ✅ **ACCEPTED** | 2026-12-16 | Entry condition satisfied |
| Enable dialogue capture (`DialogueConfig.enabled=true`, `retention='hash-only'`) | ✅ **COMPLETED** | 2026-12-16 | 27 sessions generated (device profile) |

---

## 2. Stage 2: Application Transfer Entry (COMPLETE ✅)

**Gate opened:** After P2.A complete (✅ 2026-12-16)

**Status:** **P2.B PROMOTED** — Candidate Brier 0.0358 vs Baseline 0.2132 (83% improvement)

| Decision Required | Status | Date | Notes |
|---|---|---|---|
| Enable EC-1 dialogue capture | ✅ **COMPLETED** | 2026-12-16 | 27 sessions via `scripts/run-dialogue-sessions.ts` |
| Accept P2.B pre-registration | ✅ **ACCEPTED** | 2026-12-16 | Metric: Macro Brier, Effect: ≥0.02, Units: ≥20 EC-1 + ≥30 EC-2 |
| Authorize EC-2 data use | ✅ **ACCEPTED** | 2026-12-16 | 30 repos, 450 sessions, 329 schemas persisted |

### P2.B Results

| Parameter | Target | Achieved | Status |
|---|---|---|---|
| **Primary Metric** | Macro Brier | 0.0358 | ✅ |
| **Baseline Brier** | Prior | 0.2132 | — |
| **Improvement** | ≥ 0.02 | **0.177** | ✅ **EXCEEDS** |
| **EC-1 Sessions** | ≥ 20 | **27** | ✅ |
| **EC-2 Repos** | ≥ 30 | **30** | ✅ |
| **Veto Classes** | All 6 pass | All pass | ✅ |
| **Promotion** | Candidate → Approved | **PROMOTED** | ✅ |

---

## 3. Stage 3: Strategic Conditionals (ACTIVE 🟢)

**Gate opened:** After P2.B complete (✅ 2026-12-16)

**Deadline:** Owner must decide within **2 weeks** (by **2026-12-30**) or gate closes.

Each conditional is **independently owner-gated**. No conditional is a prerequisite for another.

| Conditional | Entry Gate | Owner Decision Required | Deadline |
|---|---|---|---|
| **P4: Generative Training Path** | TS pipeline proven + hardware/model/budget named + scope reopened | Choose path (LoRA / Python / TS) + authorize spend | **2026-12-30** |
| **P5: Unattended Autonomy** | Environment, duration, runner authorization specified | Authorize deployment + sabotage testing | **2026-12-30** |
| **O1: AIKR Stress** | Owner accepts comparative degradation scope | Accept / Defer | **2026-12-30** |
| **O3: Gates Library** | Internal need + owner acceptance | Accept / Defer | **2026-12-30** |
| **O4: Usability** | Owner accepts per-item | Accept per item / Defer | **2026-12-30** |
| **O5: Kernel Extensions** | Evidence-triggered (specific falsified limit) | Accept / Defer | **2026-12-30** |

### P4 Path Selection (if owner reopens scope)

| Path | Description | When to Choose |
|---|---|---|
| **1. Compiled LoRA subprocess** | `TrainingBackend` contract; timeout/cancel/digest; no Python in-tree | Default: minimal deps, reproducible |
| **2. Pinned-deps Python worker** | Isolated env; reproducible deps | If LoRA insufficient (full SFT needed) |
| **3. Real TS generative backend** | Full TS stack | If Python/LoRA both unacceptable |

### Evidence Available for Decision

| Evidence | Path | Status |
|---|---|---|
| P2.A Lift Evidence | `docs/evidence/p2a-lift-evidence.md` | ✅ DONE |
| P2.A-TANGIBLE Arcade Demo | `docs/evidence/p2a-arcade-demo.md` | ✅ DONE |
| **P2.B Lift Evidence** | `docs/evidence/p2b-lift-evidence.md` | ✅ **DONE** |
| P4 Generative Dossier | `docs/evidence/p4-dossier.md` | ✅ PREPARED |
| Training Pipeline Proven | TS export→dataset→contract→frozen-eval→registry→promotion | ✅ **VERIFIED** |

---

## 4. Decision Log

| Stage | Decision | Date | Owner | Artifact |
|---|---|---|---|---|
| 1 | Accept P0 + P1 | 2026-12-16 | Owner | `eligibility-report.md` |
| 1 | Enable dialogue capture | 2026-12-16 | Owner | `eligibility-report.md` |
| 2 | Accept P2.B pre-registration + EC-2 | 2026-12-16 | Owner | `p2-seam-audit.md` |
| 2 | **P2.B Promoted** | 2026-12-16 | Dev | `p2b-lift-evidence.md` |
| 3 | *Pending (P4-P5/O1-O5)* | — | — | — |

---

## 5. Next Actions

### Immediate (Owner): Decide on Strategic Conditionals by **2026-12-30**

Record decisions in this file under "Decision Log" above.

| Conditional | Decision | Rationale |
|---|---|---|
| P4 Generative Training | Accept / Reject / Defer | [Required if Accept: hardware/model/budget] |
| P5 Unattended Autonomy | Accept / Reject / Defer | [Required if Accept: env/duration/runner] |
| O1 AIKR Stress | Accept / Defer | — |
| O3 Gates Library | Accept / Defer | — |
| O4 Usability | Accept per item / Defer | — |
| O5 Kernel Extensions | Accept / Defer | — |

### Upon P4 Acceptance (Dev):
```bash
# Prepare generative training per selected path
# Path 1 (LoRA): pnpm exec tsx scripts/train-generative-lora.ts ...
# Path 2 (Python): pnpm exec tsx scripts/train-generative-python.ts ...
# Path 3 (TS): pnpm exec tsx scripts/train-generative-ts.ts ...
```

### Upon §10 Adoption (Owner + Dev):
- Distribution preparation
- Consumability proofs per §10 Appendix

---

## 6. Kill Criteria Reminder

| Workstream | Kill Criterion | Valid Outcome |
|---|---|---|
| P2.B | No application lift / EC-1 insufficient | ✅ **SURVIVED** (0.177 improvement) |
| P4 | No hardware / dataset / owner reopen | Stop (loud refusal) |
| P5 | No owner authorization / runner deploy | Stop — document limitation |
| O1-O5 | Owner doesn't accept / no concrete need | Stop (parked) |

*A justified negative result is a completed experiment.* (Invariant §0.8 #6)

---

## 7. Summary

**Phases 0-2 COMPLETE.** Critical path from data acquisition through application transfer achieved.

- P0: RL-parity persistence (340 runs, 103K records)
- P1: Baseline reconciliation (phenotypes = variance)
- P2.0: Seam audit (5 validity conditions, oracle ablation 0.471 ≫ 0.0588)
- P2.A: Stage A reward head (promoted, 52% Brier improvement in bandit)
- **P2.B: Stage B application transfer (PROMOTED, 83% Brier reduction)**

**Now in Stage 3:** Owner decisions on P4-P5/O1-O5 by **2026-12-30**.

**Next phase after owner decisions:** P3 (evidence-driven fix) if any veto class flags regression, or conditional execution.

---

**End of Owner Decision Packet.** Stage 3 decisions required by **2026-12-30**.