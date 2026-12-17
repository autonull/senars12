# Proposal — Manifold Reward Head (TODO27 §4 Deferred Decision)

**Status:** PROPOSAL — awaiting owner decision. No code changes proposed here
are implemented. **Origin:** TODO27 §4 rescoping found the Stage B head's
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

## 6. Decision requested

- [ ] **Approve v1** (games scope, kill rule above)
- [ ] **Defer** (keep Stage B head offline-only, as today)
- [ ] **Reject**

Owner: ______________________  Date: ____________
