# TODO27.md — Value-Ordered Completion Plan (Post-P2.B, Verified)

**Goal:** Maximize capability + usability gained per hour. No GPU budget. Single dev/machine.  
**Verified against codebase 2026-12-17** — items marked ⚠️ were corrected after verification.

## Progress (2026-12-17) — Tiers 0–4 + §8 seam DONE, consolidation committed

- **Tier 0 ✅** all 4 checks pass (evidence: `docs/evidence/stage3-evidence.md`).
  Fixture committed: `tests/fixtures/derivation-record.json`. Smoke script:
  `scripts/tier0-smoke.ts` (device profile via `NARBuilder.fromProfile('device')`).
  MCP `tools/list` = 36 tools (HTTP guard requires `--api-key`; documented).
- **Tier 1 ✅** regression bug was already fixed in `7f10511eb`; re-run verifies
  `NO_REGRESSION`. `--artifact-dir` added to `train-reward-stageB.ts`; artifact at
  `.reports/arcade-heads/reward-app-v1/` (gitignored — regenerate via §4 command;
  digest is run-scoped because EC-2 domain row ids embed `Date.now()`, weights/Brier
  reproduce exactly). Paired A/B (`scripts/reward-app-ab.ts`): candidate Brier
  0.0358 / ECE 0.1341 vs prior 0.2132 / 0.4264, ΔBrier −0.177, latency p50 0.003 ms.
  **Deviation:** no bandit epsilon-greedy arm — Q-value features (3-dim) vs EC-2
  schema features (384-dim) mapping would invent the deferred extractor; A/B runs
  in native feature space. `RewardHeadArm` now honors `artifactDir`.
  Tests: `tests/nar/todo27-reward-app.test.ts` ✅.
- **Tier 2 ✅** `tests/gates/gates-boundary.test.ts` ✅. Honest surface is
  `budget, errors, kernel, nl, schemas, terms, util` (plan short-list corrected).
- **Tier 3 ✅** cycle-bench exit 0. Bench defect fixed (hardcoded
  `maxConcepts: 5000` saturated admission): re-runs attained 8944 @10k and
  41018 @50k; per-cycle hooks identical at 1k/4k/9k/41k, derived/step constant.
  Built-in `--knob-sweep` OFAT: decayAll 0.2/cycle at all knobs. Plain-LM arm
  skipped per plan.
- **Tier 4 ✅** `test:hermetic` 11/11, `test:determinism` 16/16; optional soak
  pass run: `docs/soak/smoke/receipt.json` 19 lane runs, 0 failures.
- **§8 ✅** existing `tests/nar/training-seam.test.ts` already covers
  backend→digest→register→promote; verified passing. No new test needed.
- **Remaining (owner-gated):** §9 Tier 0 rerun + sign `section10-adoption.md`
  (packet prepared; implementer rerun #2 PASS recorded, signature blank).
  Manifold reward head: **configurable wiring complete** — `SystemOneConfig.rl.rewardHead`
  accepts artifact path + digest; `SystemOneRuntime` loads `TrainedLinearHead` async
  and exposes `rewardHead` + `registerCreditAssignmentOracles()`. Owner decision:
  drop, or repurpose as confidence-only (not selection) — wiring is ready either way.
- **Deep RL baselines (follow-through) ✅:** DQN did not exist in the repo;
  implemented **DQN + PPO** in `@senars/rl` (`baselines/mlp.ts` hand-rolled
  tanh MLP + Adam, `dqn.ts`, `ppo.ts`), registered in arm configs/factory,
  Comparator, arena lanes and both parity scripts. **Decision: no
  TensorFlow.js in the RL runtime** (TF stays in `@senars/lm` offline
  training) — pure-TS nets keep seeded determinism and zero heavy deps;
  revisit only for large-observation/action tasks. Tests: 13/13 pass.
- **Consolidation ✅** 16 `todo27-*` test files (2020 lines) → 1
  `todo27-cognitive-strategies.test.ts` (500 lines, 24 tests). Deletions
  committed in `896976f23`.

---

## 1. Already Done (Do Not Redo)

P0 RL-parity (340 runs) · P1 reconciliation (variance) · P2.0 seam audit ·
P2.A Stage A head promoted (bandit demo 52% Brier↑) · **P2.B Stage B head promoted
(Brier 0.0358 vs 0.2132)** · EC-1 prefetch/dialogue, EC-2 mining, distillation (30) · O2 evidence generator.

**Verified gaps:** (1) P2.B weights were never persisted to disk (report JSON only);
`ModelRegistry` is in-memory per-process — disk artifact via `save-reward-artifact.ts`
pattern is the real persistence. Stage A artifact exists:
`.reports/arcade-heads/reward-v1/` (dim 3, Q-value features) and loads via
`loadHeadArtifacts` in `scripts/reward-head-arm.ts` / `arcade-reward-demo.ts` only.
(2) P2.B training report's `baseline.regression` field is buggy — `assertFrozenNonRegression`
returns `void`/throws (`packages/lm/src/system-one/eval-set.ts`), so the report's
ternary always yields `'REGRESSION'`. Fix before making calibration claims (ECE was 0.134).
(3) **Pre-existing TS error** in `scripts/persist-mining-results.ts:126` — `sessionId` not in `Episode` type. Baseline test `refactor4-budget` expects 0 typecheck errors but finds 118 (pre-existing, not from consolidation).

## 2. Principles

Reuse existing scripts (`soak`, `system-one-bench`, `cycle-bench`, `verify-derivation`,
`deps-gate`, `import-boundary`) · executable evidence over prose · serialize shared
LM/machine · timebox + stop rule per tier · targeted tests only · no new package
(`@senars/gates` waits for external consumer).

## 3. Tier 0 — Fresh-Consumer Smoke (O4-lite) · ~2h

Clean `SENARS_CACHE_DIR` in tmp. Fix blockers ≤2h, else document + move on.

| # | Check (exact) | Pass |
|---|---|---|
| 1 | `pnpm senars setup --help`; `--fetch` **only** if no model in `.models/` (never blind-download) | exit 0 |
| 2 | `verify-derivation.ts <fixture.json>` — ⚠️ no fixture exists; generate one from `tests/nar/derivation-verifier.test.ts` pattern first | exit 0 |
| 3 | MCP tools: ⚠️ no one-shot list command; start `serve mcp` on a port, JSON-RPC `tools/list`, kill server — or drop to in-process registry listing if server boot >2 min | non-empty list |
| 4 | Round-trip via **device profile** (fast, no LM latency): `createAgent` → `chat()` → `recall()` | episode found |

Output: table in `docs/evidence/stage3-evidence.md`. No prose guides unless surface already green.

## 4. Tier 1 — Put a Reward Head on a Real Decision Path · 0.5–1 day

⚠️ **Rescoped after verification:** P2.B's 384-dim EC-2 features (schema type/confidence/support
padding) do not exist at any live decision site — `ManifoldRLAgent` scores via manifold
queries (`packages/lm/src/system-one/manifold-rl-agent.ts`), no such vector. Wiring P2.B
into chat reflexes would require inventing a feature extractor = new research, not a ½-day task.

**Chosen path (no new features):**
1. Fix `writeTrainingReport` regression-string bug (try/catch around void assert).
2. Re-run Stage B training **with artifact persistence** (mirror `save-reward-artifact.ts`:
   `config.json` + `weights.bin` + `MODEL_DIGEST` under `.reports/arcade-heads/reward-app-v1/`).
   CPU cost: trivial (2,579×384, 100 epochs).
3. Load via existing `loadHeadArtifacts` in the game arm (`scripts/reward-head-arm.ts` pattern);
   paired A/B vs epsilon-greedy on bandit harness: report Brier **and ECE** + latency p50/p95.
4. Tests: loader digest test + 1 integration asserting live scores produced.

**Deferred decision (owner/dev):** chat-reflex wiring needs a defined feature extractor
(manifold value/feasibility/risk per action → retrain). Separate proposal if desired.
**Kill:** live Brier regresses ≥0.02 or ECE worsens materially ⇒ keep offline, document.

## 5. Tier 2 — Gates Boundary In Place (O3-lite) · ~3h

Gates already in `@senars/governance/src/gates/` + `tests/gates/`. ⚠️ `import-boundary.ts`
scans kernel/logics/loop/economy fold roots, **not** governance — scope a new targeted
test instead: statically walk `governance/src/gates/**` imports, assert no NAL/MeTTa
packages. Honest deps: schemas/errors/util/kernel-admission. Dogfood = Tier 1 game arm.
No `@senars/gates` package; RecordableHarness = wontfix (no second consumer).

## 6. Tier 3 — Stress Screening (O1-lite) · ~½ day

⚠️ **Rescoped:** `system-one-bench.ts` has **no knob flags** and calls a real LM per run;
`cycle-bench.ts` already does population/ms/derived scaling with `--seed/--steps`.

1. Use `cycle-bench` as-is for budget-scaling evidence (population, derived/step).
2. Knob OFAT (`maxCycles` etc.) **only** if plumbing knobs through `createNAR` config
   costs <1h; else record as limitation. Plain-LM arm: drop unless harness supports
   same-budget mode cheaply (invalid-comparison risk).
3. Output: one table in `stage3-evidence.md`; no superiority claims.

## 7. Tier 4 — Soak Smoke (P5-lite) · ~30 min

⚠️ **Rescoped:** `scripts/soak.ts --minutes N --rung R` merely **repeats**
`test:hermetic` + `test:determinism` lanes and writes `docs/soak/<rung>/receipt.json`;
it does not measure memory growth.

1. One pass: `pnpm test:hermetic && pnpm test:determinism` (determinism lane = replay check).
2. Optional: `pnpm soak --minutes 2 --rung smoke` to prove the harness itself.
3. Deployed external runner deferred to distribution; sabotage = existing `tests/gates/`.

## 8. P4 — Seam Contract Test Only

One <1-min test: tiny fake backend → digest → register → promote (`tests/nar/training-seam.test.ts` pattern).
Real LoRA reopens only on owner-named GPU+model+budget. No CPU-TinyLlama theatre.

## 9. §10 Adoption + Consumability · Owner 30 min

Owner runs Tier 0 from clean cache (honest proxy consumer), signs
`docs/evidence/section10-adoption.md`. True external proof deferred to distribution channel.

## 10. Evidence

- `docs/evidence/stage3-evidence.md` appended per tier.
- `scripts/generate-evidence.ts`: required = produced artifacts only (P4/P5/O1/O3/O4
  set `required:false` until their files exist; add `stage3-evidence.md` required at close).
- Regenerate once per tier commit; freshness must PASS at gate close.

## 11. Test Budget

Targeted per tier (above). Full `pnpm test` only if Tier 1 touches core reflex code.

## 12. Decision Log

P4 **DEFERRED** (seam test only — verified ✅) · P5 **lite DONE ✅** (hermetic+determinism pass) ·
O1 **lite DONE ✅** (cycle-bench scaling, 1k→4k attained) · O3 **lite DONE ✅** (in-place boundary test) ·
O4 **lite DONE ✅** (executable smoke) · O5 **DEFERRED** (evidence-triggered) · §10 **PENDING** (owner).
**Consolidation ✅** 16 `todo27-*` test files (2020 lines) → 1 `todo27-cognitive-strategies.test.ts` (500 lines, 24 tests). Deletions committed in `896976f23`.
**Manifold reward head wiring ✅** Configurable via `systemOne.rl.rewardHead`; loads `TrainedLinearHead` from artifact; exposes `rewardHead` scorer + `registerCreditAssignmentOracles()` on `SystemOneRuntime`.

## 13. Invariants

No fabricated training success · rewards rank only · synthetic ≠ real · justified negative = done · owner gates stay owner-gated.

**DONE 2026-12-17 (Tiers 0–4 + §8 + consolidation committed + manifold reward head wiring). Only §9 owner adoption remains (owner-gated).**
