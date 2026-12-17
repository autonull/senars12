# Stage 3 Evidence — TODO27 Value-Ordered Completion

**Plan:** `TODO27.md` · **Date:** 2026-12-17 · **Machine:** single dev, no GPU budget

Executable evidence per tier. Numbers below are measured outputs of the cited
commands on this checkout, not projections.

## Tier 0 — Fresh-Consumer Smoke (O4-lite)

Clean cache: `SENARS_CACHE_DIR=/tmp/opencode/tier0-cache`.

| # | Check | Result |
|---|---|---|
| 1 | `pnpm senars setup --help` | exit 0; models already present in `.models/` (`gemma-4-E2B_q4_0-it.gguf`, `Qwen3.5-0.8B-Q4_0.gguf`) so `--fetch` was **not** run |
| 2 | `scripts/verify-derivation.ts tests/fixtures/derivation-record.json` (fixture generated from the `tests/nar/derivation-verifier.test.ts` pattern) | `PASS … (truth verified: 1, skipped: 0)` / `1/1 records verified`, exit 0 |
| 3 | `senars serve mcp --transport http --port 18766 --profile device --api-key …`, JSON-RPC `initialize` → `notifications/initialized` → `tools/list` | 36 tools returned (`calculate`, `search_memory`, `run_reasoning`, `learn_belief`, `agent_chat`, `agent_recall`, `observe_*`, `federation_*`, …). Note: without `--api-key` the HTTP guard rejects with `Unauthorized (missing or invalid x-api-key)` — documented behavior, key flag is in `serve mcp --help` |
| 4 | `scripts/tier0-smoke.ts` — `NARBuilder.fromProfile('device')` → `createAgent({nar})` → `chat()` → `recall('Zorblaxian')` | device subsystems: `memory` only (tier-0, no LM/System One); chat finished (1 delta, 34 chars); `recall` returned the taught episode — **PASS** |

No blockers found; no fixes needed in Tier 0. Clean-cache rerun #2 (2026-12-17,
new tmp cache) reproduced all four PASS results (MCP again 36 tools); recorded
in `docs/evidence/section10-adoption.md`.

## Tier 1 — Reward Head on a Real Decision Path

1. **Regression-string bug:** already fixed in `7f10511eb` (`scripts/train-reward-stageB.ts:299`
   try/catch around the void `assertFrozenNonRegression`). Verified by re-run below:
   the new report reads `NO_REGRESSION` (previous on-disk report read `REGRESSION`
   despite candidate Brier 0.0358 < baseline 0.2132).
2. **Artifact persistence:** `train-reward-stageB.ts --artifact-dir` added (mirrors
   `save-reward-artifact.ts`: `config.json` + `weights.bin` + `MODEL_DIGEST`).
   Re-run (EC-2 rows only are valid; EC-1 rows are zero-feature and filtered):
   `.reports/arcade-heads/reward-app-v1/`, digest
   `sha256:1410377cf5c4ac65317da082ed96700413efad0b954fa4199fd487a23fca49cf`.
   Weights reproduce the P2.B result exactly (Brier 0.035811); the digest differs
   from the original `988b1710…` because EC-2 domain row ids embed `Date.now()`
   (`train-reward-stageB.ts` `collectEC2RewardRows`), so the dataset digest is
   run-scoped. `.reports/` is gitignored — regenerate with the command in TODO27 §4.
3. **Paired A/B** (`scripts/reward-app-ab.ts`, frozen application eval, 3,252 rows,
   candidate loaded via `loadHeadArtifacts` vs prior-mean baseline):

   | Arm | Brier | ECE |
   |---|---|---|
   | reward-app-v1 head | **0.0358** | **0.1341** |
   | prior baseline (0.692) | 0.2132 | 0.4264 |

   ΔBrier −0.1774, ΔECE −0.2923. Candidate latency: p50 0.003 ms, p95 0.004 ms,
   max 0.26 ms per score. Verdict **PASS** (kill rule: ΔBrier ≥ +0.02 or ECE
   materially worse ⇒ keep offline — neither triggered).
   Deviation from plan text: the bandit epsilon-greedy arm scores 3-dim Q-values;
   the Stage B head consumes 384-dim EC-2 schema features. Mapping one onto the
   other would invent the feature extractor the plan defers, so the A/B runs in
   the head's native feature space. `RewardHeadArm` now honors `artifactDir`
   (previously hardcoded to `reward-v1`).
4. **Tests:** `tests/nar/todo27-reward-app.test.ts` — loader fails closed on
   tampered `weights.bin` (`DigestMismatchError`); `RewardHeadArm` with a custom
   `artifactDir` produces live scores; persisted-head integration scores all
   frozen rows in `[0,1]` and beats baseline Brier/ECE (skips when the
   gitignored artifact is absent — absence path verified by removal/restore:
   1 skipped → 3 passed). The deferred wiring decision is now a concrete
   proposal: `docs/evidence/manifold-reward-head-proposal.md` (owner pending).

## Tier 2 — Gates Boundary In Place (O3-lite)

`tests/gates/gates-boundary.test.ts` statically walks
`packages/governance/src/gates/**/*.ts` import specifiers:

- Non-vacuous: ≥7 gate modules scanned.
- No non-`@senars` bare imports; no reasoning/learning engine packages
  (`nar`, `logics`, `metta`, `loop`, `lm`, `memory`, `agent`, …).
- Actual `@senars/*` surface is exactly: `budget`, `errors`, `kernel`, `nl`,
  `schemas`, `terms`, `util` (broader than the plan's short list — recorded
  honestly; e.g. `KernelPerceptionGate` imports `@senars/nl/normalize`).

No `@senars/gates` package created. Result: **PASS**.

## Tier 3 — Stress Screening (O1-lite)

`scripts/cycle-bench.ts`, exit 0. First pass exposed a bench defect: its
hardcoded `maxConcepts: 5000` saturated admission, so 10k/50k requests
attained only 4036. The bench now sizes the cap to the requested population
(`maxConcepts = max(5000, size + 1024)`); re-runs attained 8944 (10k request)
and 41018 (50k request, 5m27s — grow-dominated). 1k row is from the first pass
(cap 5000 there is identical to the new formula).

| population (attained) | ms/step | derived/step | decayAll | topConcepts | sampleWindow | forEachConcept | listConcepts | getGoals | getStatistics | stageModelRuleWork |
|---|---|---|---|---|---|---|---|---|---|---|
| 1040 | 9.70 | 100.00 | 0.20 | 21.00 | 0.00 | 5.00 | 3.20 | 1.10 | 1.10 | 99.00 |
| 4036 | 20.21 | 100.00 | 0.20 | 21.00 | 0.00 | 5.00 | 3.20 | 1.10 | 1.10 | 99.00 |
| 8944 | 55.31 | 100.00 | 0.20 | 21.00 | 0.00 | 5.00 | 3.20 | 1.10 | 1.10 | 99.00 |
| 41018 | 216.62 | 100.00 | 0.20 | 21.00 | 0.00 | 5.00 | 3.20 | 1.10 | 1.10 | 99.00 |

Per-cycle hook counts are identical at every population (1k→41k): no
O(population) column; derived/step constant. ms/step rises with population
(full cycle cost incl. admission), which the hook counts show is not from
the forbidden per-cycle paths. No superiority claims made.

Knob OFAT (built-in `--knob-sweep --size 100,1000,5000 --steps 40`): decayAll
per cycle is 0.2 at every `maxSampledConcepts` value (100/1000/5000) — the
post-A4 single-row expectation. Plain-LM arm skipped per plan
(invalid-comparison risk).

## Tier 4 — Soak Smoke (P5-lite)

`pnpm test:hermetic && pnpm test:determinism` (the two lanes `scripts/soak.ts`
repeats; the determinism lane is the replay check):

- hermetic: 1 file, **11/11 tests passed**, exit 0
- determinism: 1 file, **16/16 tests passed**, exit 0

Optional harness pass also run: `pnpm soak --minutes 2 --rung smoke` →
receipt `docs/soak/smoke/receipt.json`: **19 lane runs, 0 failures** (9 full
hermetic+determinism cycles + 1 hermetic), rev `d6388dbec`. Deployed external
runner remains deferred to distribution.

## Follow-through — Manifold Reward Head (proposal §6)

Implemented default-off (`onDecisionFeatures`/`onLabeledDecision`/`rewardHead`
options in `ManifoldRLAgent`, 8-dim extractor, tests
`tests/nar/todo27-manifold-head.test.ts` 5/5, existing manifold suites green).
GridWorld A/B (`scripts/manifold-reward-head-ab.ts`): combiner Brier 0.1186 /
ECE 0.2439 vs raw-value 0.7420 / 0.7936, but paired mean reward −0.300 vs
+0.946 → **KEEP_OFFLINE**. TF backend is CPU (`@tensorflow/tfjs`, verified);
`tfjs-node-gpu` evaluated and rejected (CUDA 11/cuDNN 8 lib mismatch on CUDA 13.5/cuDNN 9 machine, Node 26
incompat, nondeterminism). Details: `manifold-reward-head-proposal.md` §6.

## Test Consolidation (follow-through)

**16 `tests/nar/todo27-*.test.ts` files (2020 lines, Benches 100–117) consolidated into 1 file:**
`tests/nar/todo27-cognitive-strategies.test.ts` (500 lines, 24 tests, 4 groups).
Benches 100–117 preserved: composition/registry surface, slots/validation,
memoization/sampling primitives, output/truth. All 24 tests pass.
Original 16 files deleted. Eliminates fragmentation, easier maintenance.

## Deep RL Baselines — DQN + PPO (follow-through)

Repo previously had **no DQN/PPO** (baselines: EpsilonGreedy/UCB1/QLearning/SARSA).
Implemented in `@senars/rl/baselines/`:
- `mlp.ts`: 6→hidden→4 tanh MLP with manual backprop + Adam (seeded, deterministic, zero deps)
- `dqn.ts`: experience replay + target network sync, ε-greedy exploration
- `ppo.ts`: GAE advantages, clipped surrogate, entropy bonus, value net, on-policy rollouts

Both expose the same `selectAction`/`update`/`runEpisode`/`getState`/`setState` contract as tabular baselines, so they plug into the arena and parity scripts transparently.

Verification:
- GridWorld (4×4, 30-step episodes, 400 eps): DQN greedy reward > random + 0.3, PPO greedy reward 0.95 (solves grid)
- 13/13 new/existing baseline tests pass
- No TensorFlow.js in RL runtime — `@tensorflow/tfjs` stays in `@senars/lm` for offline reward-head training only

Registration sites updated:
- `packages/rl/src/baselines/base.ts` (algorithm types, arm configs)
- `packages/rl/src/baselines/index.ts` (factory, exports)
- `packages/rl/src/baseline/Comparator.ts` (exhaustive match)
- `packages/worlds/src/arena-lanes.ts` (lane/tier maps: DQN=deliberate/C, PPO=deliberate/D)
- `scripts/rl-parity.ts`, `scripts/rl-parity-record.ts` (baseline types + factory)

Implemented default-off (`onDecisionFeatures`/`onLabeledDecision`/`rewardHead`
options in `ManifoldRLAgent`, 8-dim extractor, tests
`tests/nar/todo27-manifold-head.test.ts` 5/5, existing manifold suites green).
GridWorld A/B (`scripts/manifold-reward-head-ab.ts`): combiner Brier 0.1186 /
ECE 0.2439 vs raw-value 0.7420 / 0.7936, but paired mean reward −0.300 vs
+0.946 → **KEEP_OFFLINE**. TF backend is CPU (`@tensorflow/tfjs`, verified);
`tfjs-node-gpu` evaluated and rejected (CUDA 11 lib mismatch, Node 26
incompat, nondeterminism). Details: `manifold-reward-head-proposal.md` §6.

## P4 — Seam Contract (§8)

`tests/nar/training-seam.test.ts` already contains the contract
(fake/TF backend → digest → register → promote, incl. regressor rejection and
rollback, and an end-to-end label→dataset→train→promote test). Verified passing
in the Tier 1/2 targeted run (26 tests, 4 files). No new test written; real LoRA
remains owner-gated on a named GPU+model+budget.
