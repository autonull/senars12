# Proposal — Manifold Reward Head (TODO27 §4 Deferred Decision)

**Status:** IMPLEMENTED DEFAULT-OFF, VERDICT KEEP_OFFLINE (2026-12-17).
Extractor/logger/opt-in `rewardHead` wiring landed behind options (absent ⇒
incumbent path unchanged); the trained combiner failed the paired-reward
criterion below and stays offline. Owner may still approve a different use
(e.g. calibrated confidence only, not selection).
**Origin:** TODO27 §4 rescoping found the Stage B head's
384-dim EC-2 features do not exist at any live decision site; wiring it into
chat/game reflexes was deferred pending a defined feature extractor.

## 1. What exists today (verified in code)

`ManifoldRLAgent.decide()` (`packages/lm/src/system-one/manifold-rl-agent.ts`)
already computes, per legal action, three manifold judgments in one
`judgeBatch`: `reflex_value`, `feasibility`, `risk`. Selection then applies
eligibility (feasibility mask, risk floor — only when the judging head reports
`calibration.fitted`) and epsilon-greedy/UCB over the raw `reflex_value`
scores. `step()` labels outcomes via `recordReflexOutcome`
(`reflex-label-source.ts`): `(stateDigest, action, reward)` for the **taken**
action only — the per-candidate judgment triples are not persisted.

So a live decision site with per-action signals exists; what is missing is
(a) logging those triples as training features and (b) a learned combiner
calibrated against realized rewards.

## 2. Proposed feature extractor (v1, fixed 8-dim)

Computed at the `judgeBatch` site in `decide()`, per legal action:

| # | Feature | Source |
|---|---|---|
| 0 | `value` | reflex_value raw score (0 if abstained) |
| 1 | `valueAbstained` | 1 if proposition abstained |
| 2 | `valueFitted` | 1 if `calibration.fitted` |
| 3 | `feasibility` | feasibility raw score (0 if abstained) |
| 4 | `feasibilityFitted` | 1 if fitted |
| 5 | `risk` | risk raw score (0 if abstained) |
| 6 | `riskFitted` | 1 if fitted |
| 7 | `valueMargin` | `value − mean(value over legal actions)` |

Label: `reward > 0` of the **taken** action (same convention as EC-2 rows).
Training rows exist only for taken actions (bandit feedback); epsilon-greedy /
UCB exploration provides coverage. Non-taken candidates are scored at
inference only.

## 3. Pipeline (all pieces already exist except the logger + wiring flag)

1. **Log:** optional `featureLog` callback in `ManifoldRLAgentOptions`
   (default off, zero behavior change) emitting
   `{features[8], action, stateId}` at `decide()`; `step()` joins the taken
   action's row with its reward into a `RewardRow[]` dataset.
2. **Split:** by episode/session (no leakage; `splitEpisodes` pattern in
   `training-seam.ts`), frozen eval pinned by digest (`eval-set.ts`).
3. **Train:** `TfRewardBackend` (deterministic logistic, CPU) via the Tier 1
   `train-reward-stageB`-style script shape; persist artifact bundle with
   `--artifact-dir` (Tier 1 code).
4. **Gate:** `assertFrozenNonRegression` vs the incumbent raw-value scoring
   mapped to probabilities; kill if Brier regresses ≥ 0.02 or ECE worsens
   materially (TODO27 §4 kill rule, unchanged).
5. **Wire (only if gate passes):** optional `rewardHead` in
   `ManifoldRLAgentOptions`; when loaded, `#select` scores eligible candidates
   with the head instead of raw value. Unloaded/unfitted ⇒ incumbent path.
6. **A/B:** paired episodes, same game seeds, head-on vs head-off; report
   mean reward, head Brier/ECE on taken actions, latency p50/p95.

## 4. Scope and honest limits

- v1 targets `ManifoldRLAgent` games (bandit/gridworld-class), **not** chat
  reflexes: the chat path has no equivalent per-action judgment triple at a
  single decision site, and state distribution differs. Chat wiring would be
  a v2 decision on v1 evidence.
- Bandit feedback bias: taken-action-only labels skew toward the incumbent
  policy's preferences; exploration rate bounds but does not remove this.
- Unfitted-head drift: features 2/4/6 let the combiner discount unfitted
  judgments, but a head trained under one manifold calibration may misread
  another — artifact `encoderDigest`/config pinning applies.
- Rewards rank only; synthetic game rewards ≠ real chat quality (TODO27 §13).

## 5. Cost estimate

Logger + wiring flag ~½ day incl. tests; data collection = existing game
benches (minutes); training/eval/A-B reuse Tier 1 scripts (~1h). Total
≈ 1 day to a kill/keep decision.

## 6. Outcome (implemented, measured)

`scripts/manifold-reward-head-ab.ts` (GridWorld, Q-oracle value head +
distance-based risk head, 80 paired-seed episodes): collected 529 taken-action
rows (80 positives), trained on 422, held out 107 episodes-rows.

| Arm | Brier | ECE | Mean reward/ep (paired A/B, 40 eps) |
|---|---|---|---|
| Combiner head (8-dim) | **0.1186** | **0.2439** | **−0.300** |
| Incumbent raw value (clamped) | 0.7420 | 0.7936 | **+0.946** |

Calibration gate passes easily; paired reward collapses (Δ −1.246). Root
cause: the combiner predicts P(immediate goal step), not long-term value —
argmax over it is not a policy. Verdict: **KEEP_OFFLINE** (script exit 1,
reproduced byte-identical digest `1e200398…`). The `rewardHead` option remains
available default-off for a future confidence-only use; no production path
sets it.

Backend note: training uses `@tensorflow/tfjs` (pure JS **CPU** backend,
verified live; deterministic by design in `training-seam.ts`).
`@tensorflow/tfjs-node-gpu@4.22.0` was evaluated on this machine (RTX 3080):
it requires a `util.isNullOrUndefined` polyfill on Node 26 and its bundled
libtensorflow 2.9.1 needs CUDA 11/cuDNN 8 system libraries (machine: CUDA 13.5
driver, cuDNN 9), so it skips GPU devices and runs on CPU anyway. Not adopted:
no GPU benefit at these model sizes, and GPU reductions would break the
deterministic-artifact property the pipeline relies on.

## 7. Decision requested

- [ ] **Approve v1** (games scope, kill rule above)
- [ ] **Defer** (keep Stage B head offline-only, as today)
- [ ] **Reject**

Owner: ______________________  Date: ____________
