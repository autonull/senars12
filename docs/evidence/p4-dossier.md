# P4 Generative Training Dossier — Auto-Generated from P2.A Metrics

**Status:** 📋 **PREPARED** — Awaiting owner scope reopen decision

**Date:** 2026-12-16

**Codebase commit:** `f07e45b63` (Stage B prep complete)

**Source P2.A Evidence:** `docs/evidence/p2a-lift-evidence.md`, `docs/evidence/p2a-arcade-demo.md`

---

## 1. Entry Gate Checklist (All Required)

| Gate Requirement | Status | Evidence |
|------------------|--------|----------|
| TS export→dataset→contract→frozen-eval→registry→promotion proven | ✅ **MET** | P2.A complete; `scripts/train-reward.ts` demonstrates full pipeline |
| Owner names hardware/model/budget | ❌ **PENDING** | Owner must specify via config |
| Owner explicitly reopens scope (signed decision record) | ❌ **PENDING** | Owner decision required |
| Real consented dataset + pre-registered plan exist | ⚠️ **PARTIAL** | EC-2 + Distillation ready; EC-1 pending owner enable |

---

## 2. Measured P2.A Lift (Source: P2.A Evidence Reports)

| Metric | Stage A (Reward Head) | Arcade Demo (Bandit) |
|--------|----------------------|---------------------|
| **Training Data** | 4,000 RewardRow (bandit, 20 seeds) | Same |
| **Feature Dimension** | 4 (3 Q-values + padding) | 4 |
| **Epochs** | 100 | — |
| **Learning Rate** | 0.1 | — |
| **Final Loss (sigmoid CE)** | 0.511 | — |
| **Holdout Brier (candidate)** | 0.1591 | 0.1666 (macro) |
| **Holdout Brier (baseline/prior)** | 0.1600 | 0.3189 (macro) |
| **Lift vs Baseline** | **-0.0009** (improvement) | **-0.1523** (52% better) |
| **Promotion Gate** | ✅ PASSED (≤0.02 tolerance) | N/A (demo only) |
| **Artifact Digest** | `sha256:5f8bcf3b838b5cab...` | Same |
| **Veto Classes** | All 6 PASS | All 6 PASS |

**Key Finding:** Stage A demonstrates **calibration improvement** (not policy improvement). The reward head learns P(reward>0 | Q-values) better than fixed sigmoid scaling.

---

## 3. Dataset Volumes & Composition

| Source | Type | Volume | Independent Units | Feature Dim | Readiness |
|--------|------|--------|-------------------|-------------|-----------|
| **EC-1 Dialogue** | Consented episodes | **0** | **0** sessions | 384 (embeddings) | ❌ Blocked |
| **EC-2 Mining** | Schema induction | 450 sessions | 30 repos | ~3 (schema features) | ✅ Ready |
| **Distillation** | JudgmentDataset | 30 runs | 30 runs | 384 (embeddings) | ✅ Ready |
| **RL-Parity (F-A)** | ArcadeTickRecord | 103K ticks | 340 game instances | 4 (Q-values) | ✅ Ready |

**Total Potential Training Rows:** ~4,000 (EC-2) + ~13,452 (Distillation) + 0 (EC-1) = ~17K rows without EC-1

---

## 4. Resource & Budget Options (Owner Must Choose)

### Option 1: Compiled LoRA Subprocess (Recommended Default)
| Aspect | Detail |
|--------|--------|
| **Contract** | `TrainingBackend` with timeout/cancel/digest |
| **Dependencies** | No Python in-tree; no cloud spend |
| **Hardware** | Single GPU (e.g., RTX 4090 / A10G) or CPU-only (slow) |
| **Model** | Llama-3-8B or similar (4-bit quantized) |
| **Budget** | ~$50-200 cloud GPU-hours or local hardware |
| **Reproducibility** | Full (pinned deps, digest-specified) |

### Option 2: Pinned-Deps Python Worker
| Aspect | Detail |
|--------|--------|
| **Contract** | Same `TrainingBackend` interface |
| **Dependencies** | Isolated venv; `requirements.txt` pinned |
| **When** | If LoRA insufficient (full SFT/DPO needed) |
| **Budget** | Higher (multi-GPU, longer training) |

### Option 3: Real TS Generative Backend
| Aspect | Detail |
|--------|--------|
| **Contract** | Separate owner entry; full TS stack |
| **When** | If Python/LoRA both unacceptable |
| **Status** | Not implemented; requires separate scope |

---

## 5. Kill Criteria & Falsifiability

| Kill Criterion | Valid Outcome | Next Opportunity |
|----------------|---------------|------------------|
| No hardware available | Stop (loud refusal) | Revisit when hardware available |
| No consented dataset | Stop (loud refusal) | Revisit when EC-1 enabled |
| Owner doesn't reopen scope | Stop (loud refusal) | Revisit when owner ready |
| LoRA insufficient quality | Escalate to Option 2 | Python worker path |

---

## 6. Pre-Registered Plan Template (Owner Must Complete)

```yaml
# P4 Pre-Registration (owner fills)
scope_reopened: false  # Owner sets true
hardware:
  provider: "local|cloud"
  gpu: "RTX 4090|A10G|H100|CPU"
  count: 1
model:
  base: "Llama-3-8B|Qwen2-7B|..."
  quantization: "4bit|8bit|none"
budget:
  max_gpu_hours: 100
  max_cost_usd: 200
method:
  type: "LoRA|SFT|DPO"
  lora_rank: 16
  lora_alpha: 32
dataset:
  ec1_enabled: false  # Will be true when EC-1 ready
  ec2_enabled: true
  distillation_enabled: true
  target_rows: 10000
promotion:
  effect_size: 0.02
  tolerance: 0.02
  holdout_scheme: "unit-level"
```

---

## 7. Path Selection Decision Matrix

| Condition | Choose Path |
|-----------|-------------|
| Default (minimal deps, reproducible, sufficient) | **1. Compiled LoRA** |
| LoRA quality insufficient (measured on frozen eval) | **2. Pinned Python** |
| Both 1 & 2 unacceptable (owner mandate) | **3. Real TS Backend** |

**Decision Principle:** Decided in Dossier, NOT parallel work. Only ONE path executed.

---

## 8. Acceptance Criteria (Any Path)

- [ ] Real training/serving artifacts produced
- [ ] Reproducible provenance (digests, configs, deps pinned)
- [ ] Frozen held-out evaluation (no data leakage)
- [ ] Explicit promotion/rollback via `ModelRegistry`
- [ ] No silent fallback (fails closed)
- [ ] No regression across 6 veto classes (corpus, governance, provenance, wrong-answer, tool-contract, resource-bounds)

---

## 9. Timeline Estimate (Once Owner Reopens)

| Phase | Duration | Dependencies |
|-------|----------|--------------|
| Owner completes pre-registration | 1-2 days | Owner decision |
| Environment setup (GPU, deps) | 1 day | Hardware access |
| Training run (LoRA) | 4-24 hours | Dataset ready |
| Frozen eval + promotion | 2 hours | Training complete |
| **Total** | **~3-5 days** | Owner reopens scope |

---

## 10. Owner Action Required

**To open P4 gate, owner must:**

1. **Sign scope reopen decision** (record in `owner-decision-packet.md`)
2. **Specify hardware/model/budget** (complete pre-registration YAML above)
3. **Ensure EC-1 dialogue capture enabled** (for consented dataset)
4. **Choose path** (default: LoRA unless justification for Python)

**Deadline:** Per `owner-decision-packet.md`, P4 gate opens after P2.B complete. Owner has 2 weeks from P2.B to decide.

---

**End of Dossier.** Ready for owner scope reopen decision.