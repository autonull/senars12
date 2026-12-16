# Owner Decision Packet — Staged Decisions with Deadlines

**Status:** 🔄 **ACTIVE** — Stage 1 complete; Stages 2-3 pending

**Date:** 2026-12-16

**Codebase commit:** `6136016c6` (O2 complete)

---

## 1. Stage 1: Foundation Entry (COMPLETE ✅)

| Decision | Status | Date | Notes |
|---|---|---|---|
| Accept P0 (RL-parity data acquisition) | ✅ **ACCEPTED** | 2026-12-16 | Eligibility Report records acceptance |
| Accept P1 (Baseline Reconciliation) | ✅ **ACCEPTED** | 2026-12-16 | Entry condition satisfied |
| Enable dialogue capture (`DialogueConfig.enabled=true`, `retention='hash-only'`) | ❌ **DEFERRED** | 2026-12-16 | Owner declines at this time; EC-1 volume = 0 |

**Deadline for Stage 2:** N/A (Stage 1 complete)

---

## 2. Stage 2: Application Transfer Entry (PENDING)

**Gate opens:** After P2.A complete (✅ 2026-12-16)

**Deadline:** Owner must decide within **2 weeks** (by **2026-12-30**) or gate closes.

| Decision Required | Options | Recommendation |
|---|---|---|
| **Enable EC-1 dialogue capture** for ≥20 independent sessions | `DialogueConfig.enabled=true`, `retention='hash-only'` | **REQUIRED** for P2.B entry |
| **Accept P2.B pre-registration** (metric, effect size, unit definition, veto classes) | Accept / Reject / Defer | Accept if EC-1 enabled |
| **Authorize EC-2 data use** (mining results from 30 repos) | Accept / Reject | Accept (data already persisted) |

### P2.B Pre-Registration (for owner approval)

| Parameter | Value | Justification |
|---|---|---|
| **Primary Metric** | Macro Brier Score | Calibration quality on held-out application units |
| **Practically Meaningful Effect** | ≥ 0.02 reduction vs prior baseline | Equivalent to ~3% calibration improvement |
| **Independent Unit** | One dialogue session (EC-1) or one repo (EC-2) | Session/repo-level holdout prevents leakage |
| **Minimum Units** | ≥ 20 (EC-1) + ≥ 30 (EC-2) | EC-1: 20 sessions; EC-2: 30 repos (achieved) |
| **Holdout Scheme** | Unit-level grouped (80/20 per stratum) | No cross-session/repo leakage |
| **Uncertainty Method** | Paired bootstrap (10,000 resamples) | Same unit under different arms |
| **Veto Classes** | All 6 must pass | Corpus, Governance, Provenance, Wrong-Answer, Tool-Contract, Resource Bounds |

### Current EC-1/EC-2 Status

| Source | Target | Current | Status |
|---|---|---|---|
| **EC-1 (Dialogue)** | ≥ 20 sessions | **0** (capture disabled) | ❌ **BLOCKED** |
| **EC-2 (Mining)** | ≥ 30 repos | **30** repos, 450 sessions, 329 schemas | ✅ **READY** |

**Action Required:** Owner enables `DialogueConfig.enabled=true` with `retention='hash-only'` and runs ≥20 dialogue sessions across distinct scenario families.

---

## 3. Stage 3: Strategic Conditionals (PENDING)

**Gate opens:** After P2.B complete

**Deadline:** Owner must decide within **2 weeks** of P2.B completion or gate closes.

Each conditional is **independently owner-gated**. No conditional is a prerequisite for another.

| Conditional | Entry Gate | Owner Decision Required | Deadline |
|---|---|---|---|
| **P4: Generative Training Path** | TS pipeline proven + hardware/model/budget named + scope reopened | Choose path (LoRA / Python / TS) + authorize spend | 2 weeks after P2.B |
| **P5: Unattended Autonomy** | Environment, duration, runner authorization specified | Authorize deployment + sabotage testing | 2 weeks after P2.B |
| **O1: AIKR Stress** | Owner accepts comparative degradation scope | Accept / Defer | 2 weeks after P2.B |
| **O3: Gates Library** | Internal need + owner acceptance | Accept / Defer | 2 weeks after P2.B |
| **O4: Usability** | Owner accepts per-item | Accept per item / Defer | 2 weeks after P2.B |
| **O5: Kernel Extensions** | Evidence-triggered (specific falsified limit) | Accept / Defer | 2 weeks after P2.B |

### P4 Path Selection (if owner reopens scope)

| Path | Description | When to Choose |
|---|---|---|
| **1. Compiled LoRA subprocess** | `TrainingBackend` contract; timeout/cancel/digest; no Python in-tree | Default: minimal deps, reproducible |
| **2. Pinned-deps Python worker** | Isolated env; reproducible deps | If LoRA insufficient (full SFT needed) |
| **3. Real TS generative backend** | Full TS stack | If Python/LoRA both unacceptable |

---

## 4. Decision Log

| Stage | Decision | Date | Owner | Artifact |
|---|---|---|---|---|
| 1 | Accept P0 + P1 | 2026-12-16 | Owner | `eligibility-report.md` |
| 1 | Defer dialogue capture | 2026-12-16 | Owner | `eligibility-report.md` |
| 2 | *Pending* | — | — | — |
| 3 | *Pending* | — | — | — |

---

## 5. Next Actions

1. **Immediate (Owner):** Enable dialogue capture:
   ```typescript
   DialogueConfig.enabled = true;
   DialogueConfig.retention = 'hash-only';
   ```
   Run ≥20 dialogue sessions across distinct scenario families.

2. **Upon EC-1 ready (Dev):** Run Stage B training:
   ```bash
   pnpm exec tsx scripts/train-reward-stageB.ts \
     --jobId reward-app-v1-001 \
     --ec1-path .reports/dialogue-episodes \
     --ec2-path .reports/mining-runs \
     --frozen-eval .reports/training/frozen-eval-application.json \
     --promote
   ```

3. **Upon P2.B complete (Owner):** Decide on P4-P5/O1-O5 within 2 weeks.

---

## 6. Kill Criteria Reminder

| Workstream | Kill Criterion | Valid Outcome |
|---|---|---|
| P2.B | No application lift / EC-1 insufficient | Outcome B — more EC-1 sessions |
| P4 | No hardware / dataset / owner reopen | Stop (loud refusal) |
| P5 | No owner authorization / runner deploy | Stop — document limitation |
| O1-O5 | Owner doesn't accept / no concrete need | Stop (parked) |

*A justified negative result is a completed experiment.* (Invariant §0.8 #6)

---

**End of Owner Decision Packet.** Stage 2 decision required by **2026-12-30**.