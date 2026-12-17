# TODO27.md — Value-Ordered Completion Plan (Post-P2.B)

**Goal:** Maximize capability + usability gained per hour spent. No GPU budget assumed.  
**Supersedes:** TODO26.md (Phases 0–2 complete) and prior TODO27 draft.  
**Constraints:** Single developer, single machine. No fictional parallelism. Timebox every tier; checkpoint-commit per tier.

---

## 1. Already Done (Do Not Redo)

| Work | Evidence |
|---|---|
| P0 RL-parity persistence (340 runs, 103K records) | `docs/evidence/eligibility-report.md` |
| P1 baseline reconciliation (phenotypes = variance) | `docs/evidence/baseline-reconciliation-report.md` |
| P2.0 seam audit (oracle 0.471 ≫ 0.0588, authority invariant) | `docs/evidence/p2-seam-audit.md` |
| P2.A Stage A reward head, promoted; bandit demo 52% Brier↑ | `p2a-lift-evidence.md`, `p2a-arcade-demo.md` |
| P2.B Stage B reward head, promoted; Brier 0.0358 vs 0.2132 | `p2b-lift-evidence.md` |
| EC-1 prefetch (4K), dialogue (27 sess.), EC-2 mining (450/30/329), distillation (30) | `.reports/`, `.cache/episodes/` |
| O2 evidence generator (`scripts/generate-evidence.ts`) | `docs/evidence/index.html` |

**Critical gap found:** the P2.B `RewardArtifact` is trained/promoted but **never loaded at runtime** (only training scripts + tests reference it). Closing this gap is the highest-value remaining capability work.

---

## 2. Principles

1. **Reuse, don't invent.** Existing: `scripts/soak.ts`, `scripts/system-one-bench.ts`,
   `scripts/verify-derivation.ts`, `scripts/deps-gate.ts`, `scripts/import-boundary.ts`,
   `scripts/train-reward.ts`, `tests/gates/`, `@senars/governance/gates`.
   New scripts only when an existing one demonstrably cannot do the job.
2. **Executable evidence over prose.** A passing command/test beats a guide about it.
3. **Serialize shared resources.** One machine + one LM ⇒ stress/soak run sequentially, never "parallel."
4. **Timebox + stop rule per tier.** Expiry = record limitation, move on. No zombie workstreams.
5. **Targeted tests only.** Full suites only if Tier 1 touches core reflex paths.
6. **No new package** (`@senars/gates`) until a second, external consumer exists (YAGNI).

---

## 3. Tier 0 — Fresh-Consumer Smoke (O4-lite) · ~2h · Do First

Prove the claimed surfaces work from a clean cache, fix only blockers (≤2h), else document limitation and move on.

| # | Command (clean `SENARS_CACHE_DIR` in tmp) | Pass |
|---|---|---|
| 1 | `pnpm senars setup --help` (+ `--fetch` only if model missing) | exit 0 |
| 2 | `pnpm exec tsx scripts/verify-derivation.ts` on a sample derivation | exit 0, verdict printed |
| 3 | MCP: list tools via existing serve/mcp path | tool list non-empty |
| 4 | Round-trip: `createAgent` + one `chat()` turn + `recall()` | response + episode found |

**Output:** results table appended to `docs/evidence/stage3-evidence.md` (single new file for all tiers).
**Do NOT:** write 4 prose guides. Link the exact commands above. Docs follow only if a surface is already green and trivial to document.

## 4. Tier 1 — Make the P2.B Reward Head Live (Capability) · 0.5–1 day

The only change that expands system capability. Wire the promoted artifact into the live scoring path.

1. Load `reward-app-v1-001` artifact (weights/bias/featureDim) behind existing registry lookup; fail-closed to prior if missing/mismatched digest.
2. Score in the existing reflex/manifold decision path (find current scoring site; do not add a bypass demo).
3. Paired A/B on existing frozen eval / arcade demo harness: Brier must not regress ≥0.02 vs offline numbers; record p50/p95 scoring latency overhead.
4. Test: artifact loader unit test + one integration test asserting scores are produced live.

**Stop rule:** if wiring exceeds 1 day, ship loader + test only, record blocker.  
**Kill:** live Brier regresses beyond tolerance ⇒ keep artifact offline, document, stop.

## 5. Tier 2 — Gates Boundary, In Place (O3-lite) · ~3h

Gates already live in `@senars/governance/src/gates/` with `tests/gates/`. Harden, don't extract.

1. Run existing `scripts/import-boundary.ts` / `scripts/deps-gate.ts` scoped to governance gates.
2. Add/extend one test asserting gates import graph contains no NAL/MeTTa/runtime-cycle deps.
3. Dogfood = Tier 1 live gate path (real consumer, not a demo).
4. Record transitive deps honestly (schemas/errors/util/kernel-admission…). "Zero deps" is false; "no NAL/MeTTa" is the claim to test.

**Deferred:** `@senars/gates` package extraction until an external consumer appears. RecordableHarness refactor: wontfix (no second consumer).

## 6. Tier 3 — Stress Screening (O1-lite) · ~half day

Replace the 40-run matrix with screening: find knees cheaply or stop.

1. One-factor-at-a-time: knobs `maxCycles`, `derivationDepth`, `lmBudget`, `bagCapacity` × 3 levels + 3 center replicates ≈ 15 short runs via `scripts/system-one-bench.ts`, sequential.
2. Plain-LM arm **only** if the harness already supports same-budget mode within 1h; otherwise drop and record why (invalid-comparison risk > value).
3. Output: one degradation table in `stage3-evidence.md`. No superiority claims (grep gate in CI step).

**Stop rule:** no knee found after screening ⇒ report flat response, do not expand matrix.

## 7. Tier 4 — Soak Smoke (P5-lite) · ~1h

1. Run existing `scripts/soak.ts` seed-fixed for 10 min: assert memory/event growth bounded, clean shutdown, `replayCognitiveState` equality.
2. Extend toward 1h **only** if smoke passes and machine is otherwise idle.
3. Sabotage = existing hermetic gate tests (`tests/gates/`). Deployed external runner deferred to distribution (in-process exercises the same code path; a separate deploy proves ops, not capability).

## 8. P4 — Seam Contract Test Only (Real LoRA Deferred)

No GPU budget ⇒ no LoRA theatre (no CPU TinyLlama hour).

1. One test (<1 min): fake/tiny `TrainingBackend` trains, digests, registers, promotes through `ModelRegistry` — proves the generative seam contract.
2. Real LoRA (Path 1, compiled subprocess) reopens **only** when owner names GPU + model + budget. Defaults when reopened: auto-detect GPU, `Llama-3.1-8B`, rank 16, budget capped by owner number (never assumed 100h).

## 9. §10 Adoption + Consumability · Owner 30 min

1. Owner runs Tier 0 commands from a clean cache (proxy consumer, honestly labelled — not a fabricated external user).
2. Owner signs `docs/evidence/section10-adoption.md` (revised finished definition; does not reopen publishing/build/parked lanes).
3. True external-consumer proof deferred to first distribution channel.

## 10. Evidence (One File, Generated)

- Single `docs/evidence/stage3-evidence.md` appended per tier (commands, outputs, numbers).
- `scripts/generate-evidence.ts`: keep required = produced artifacts only (P4 already optional). Regenerate once per tier commit — freshness must pass at gate close.
- No five new report files. No new scripts beyond Tier 1 loader wiring.

---

## 11. Test Budget

| Tier | Targeted tests only |
|---|---|
| 0 | CLI smoke commands above |
| 1 | loader unit + 1 integration; `tests/nar/training-seam.test.ts` |
| 2 | `tests/gates/` + import-boundary script |
| 3 | bench harness output table |
| 4 | `scripts/soak.ts` assertions |

Full suite (`pnpm test`) only if Tier 1 modifies core reflex code paths.

## 12. Decision Log

| Stage | Decision | Date |
|---|---|---|
| 3 | P4 Generative | **DEFERRED** (seam test only; reopen on GPU budget) |
| 3 | P5 Autonomy | **ACCEPT-lite** (smoke soak, in-process) |
| 3 | O1 AIKR Stress | **ACCEPT-lite** (15-run screening) |
| 3 | O3 Gates Library | **ACCEPT-lite** (harden in place; no new package) |
| 3 | O4 Usability | **ACCEPT-lite** (executable smoke, not prose) |
| 3 | O5 Kernel Extensions | **DEFERRED** (evidence-triggered only) |
| 4 | §10 Adoption | **PENDING** (owner dogfood + signature) |

## 13. Invariants (Unchanged)

No fabricated training success · learned rewards rank only, never mutate truth/authority ·
synthetic ≠ real experience · justified negative = completed experiment · owner gates stay owner-gated.

**Estimated total: 2–4 focused days** (vs. prior 2-week calendar fiction). Value concentrated in Tier 1 (live reward head) + Tier 0 (proven surfaces).
