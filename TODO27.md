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

## 0. Preliminary: Codebase Opportunity Scan + Prioritization (Run First in Fresh Session)

Before confirming decisions, run this scan to discover and **rank** additional opportunities:

### Discovery Commands

```bash
# 1. TypeScript errors (excluding known pre-existing)
pnpm typecheck 2>&1 | grep "error TS" | wc -l

# 2. Lint issues
pnpm lint 2>&1 | grep -c "error"

# 3. TODO/FIXME/XXX comments in source (non-test)
grep -r "TODO\|FIXME\|XXX" --include="*.ts" packages/ scripts/ | grep -v ".test.ts" | wc -l

# 4. Duplicate/near-duplicate code
npx jscpd packages/ --min-lines 10 --min-tokens 100 2>/dev/null | tail -20

# 5. Dead code / unused exports
pnpm exports:audit 2>&1 | grep -c "unused"

# 6. Large files (>500 lines) - candidates for splitting
find packages/ scripts/ -name "*.ts" -not -name "*.test.ts" -exec wc -l {} + | awk '$1 > 500' | sort -rn | head -20

# 7. Circular dependencies
pnpm import:boundary 2>&1 | grep -i circular

# 8. Test coverage gaps
pnpm test --coverage 2>&1 | grep -A 5 "All files" | head -10

# 9. Bundle size / dependency audit
pnpm deps:gate 2>&1 | grep -i "warn\|error" | head -20
```

### Prioritization Framework (Score Each Item 1-5)

| Dimension | Weight | Scoring Guide |
|-----------|--------|---------------|
| **Impact** | 30% | 5=unblocks major capability, 3=improves DX/stability, 1=cosmetic |
| **Effort** | 25% | 5=<1hr, 3=1-4hrs, 1=>1day (inverse: lower effort = higher score) |
| **Risk** | 20% | 5=zero regression risk, 3=localized, 1=core/invasive |
| **Strategic Alignment** | 15% | 5=directly serves TODO27 goals, 3=tangential, 1=orthogonal |
| **Compound Value** | 10% | 5=enables future work, 3=standalone, 1=dead end |

**Priority Score = Σ(dimension × weight)** → Rank descending.

### Quick Triage Rules

- **Do Now** (score ≥ 4.0): Fix immediately in fresh session
- **Schedule** (3.0-3.9): Add to next sprint/log as follow-up
- **Defer** (2.0-2.9): Document, revisit if time
- **Drop** (< 2.0): Not worth the investment

### Output Template

Add discovered items to Fresh-Session Decision Log below:

| Item | Impact | Effort | Risk | Alignment | Compound | Score | Verdict |
|------|--------|--------|------|-----------|----------|-------|---------|
| e.g., Fix duplicate EngineError export | 3 | 5 | 5 | 3 | 2 | 3.7 | Schedule |

### Scan Results (2026-12-17) — Prioritized

| Item | Impact | Effort | Risk | Alignment | Compound | Score | Verdict |
|------|--------|--------|------|-----------|----------|-------|---------|
| Fix 108 TypeScript errors (duplicate exports, Truth type mismatches) | 4 | 4 | 3 | 5 | 4 | **3.85** | **Do Now** |
| Fix duplicate code clones (39 clones, 821 lines) — `worlds/src/game-transitions.ts`, `worlds/src/pack.ts` | 3 | 3 | 4 | 3 | 3 | **3.20** | Schedule |
| Split large source files (>500 lines): `scripts/capability-manifest-core.ts` (1530), `packages/nar/src/core.ts` (1458), `scripts/rl-parity-record.ts` (889), `scripts/lib/refs-scan.ts` (1083) | 3 | 2 | 3 | 4 | 4 | **3.10** | Schedule |
| Triage 869 TODO/FIXME/XXX comments — categorize and resolve or delete | 2 | 2 | 5 | 2 | 2 | **2.55** | Defer |
| Improve test coverage (35% overall) — target <50% uncovered packages | 3 | 2 | 3 | 4 | 3 | **2.95** | Defer |
| Fix 1 lint error (HTML lang attribute) | 1 | 5 | 5 | 1 | 1 | **2.50** | Defer |

---

## Fresh-Session Decision Log (Pre-Agreed — Just Confirm)

| Decision | Status | Action Needed |
|----------|--------|---------------|
| **Manifold reward head**: keep wiring as confidence-only (not selection) | ✅ **DECIDED** | Wiring complete in `SystemOneConfig.rl.rewardHead`; loads `TrainedLinearHead` async; exposes `rewardHead` scorer + `registerCreditAssignmentOracles()`. No feature extractor needed. |
| **Chat-reflex wiring for reward head** | ✅ **DEFERRED** | Kill rule stands: live Brier regresses ≥0.02 or ECE worsens ⇒ keep offline. No feature extractor invention. |
| **P2.B weight persistence** | ✅ **KNOWN GAP** | `ModelRegistry` is in-memory; disk artifact via `save-reward-artifact.ts` pattern is the real persistence. Not blocking. |
| **Training report regression-string bug** | ✅ **KNOWN GAP** | `assertFrozenNonRegression` throws; report always shows `'REGRESSION'`. Fix before calibration claims. Not blocking. |
| **TS error in `persist-mining-results.ts:126`** | ✅ **PRE-EXISTING** | `sessionId` not in `Episode` type. 118 errors in `refactor4-budget` baseline. Not from consolidation. |
| **Tier 1 (reward head on real decision path)** | ✅ **RESCOPED** | P2.B's 384-dim EC-2 features don't exist at live sites; wiring would need new feature extractor = research. Deferred. |
| **§9 Owner adoption** | ⏳ **PENDING** | Owner runs Tier 0 from clean cache, signs `docs/evidence/section10-adoption.md`. |

**All decisions pre-agreed. In fresh session: confirm §9 owner adoption, then proceed.**

---

## 1. Already Done (Do Not Redo)

P0 RL-parity (340 runs) · P1 reconciliation (variance) · P2.0 seam audit ·
P2.A Stage A head promoted (bandit demo 52% Brier↑) · **P2.B Stage B head promoted
(Brier 0.0358 vs 0.2132)** · EC-1 prefetch/dialogue, EC-2 mining, distillation (30) · O2 evidence generator.

*Verified gaps moved to Fresh-Session Decision Log above.*

## 2. Principles

Reuse existing scripts (`soak`, `system-one-bench`, `cycle-bench`, `verify-derivation`,
`deps-gate`, `import-boundary`) · executable evidence over prose · serialize shared
LM/machine · timebox + stop rule per tier · targeted tests only · no new package
(`@senars/gates` waits for external consumer).

## 3. Tier 0 — Fresh-Consumer Smoke (O4-lite) · ~2h ✅ **DONE**

Clean `SENARS_CACHE_DIR` in tmp. Fix blockers ≤2h, else document + move on.

| # | Check (exact) | Pass |
|---|---|---|
| 1 | `pnpm senars setup --help`; `--fetch` **only** if no model in `.models/` (never blind-download) | exit 0 |
| 2 | `verify-derivation.ts <fixture.json>` — ⚠️ no fixture exists; generate one from `tests/nar/derivation-verifier.test.ts` pattern first | exit 0 |
| 3 | MCP tools: ⚠️ no one-shot list command; start `serve mcp` on a port, JSON-RPC `tools/list`, kill server — or drop to in-process registry listing if server boot >2 min | non-empty list |
| 4 | Round-trip via **device profile** (fast, no LM latency): `createAgent` → `chat()` → `recall()` | episode found |

Output: table in `docs/evidence/stage3-evidence.md`. No prose guides unless surface already green.

## 4. Tier 1 — Put a Reward Head on a Real Decision Path · 0.5–1 day ⚠️ **RESCOPED — See Decision Log**

P2.B's 384-dim EC-2 features don't exist at live decision sites; wiring needs feature extractor = research.
**Decision:** keep wiring as confidence-only (confidence, not selection). Kill rule: Brier regresses ≥0.02 or ECE worsens ⇒ keep offline.

## 5. Tier 2 — Gates Boundary In Place (O3-lite) · ~3h ✅ **DONE**

Gates in `@senars/governance/src/gates/` + `tests/gates/`. Targeted test: walk `governance/src/gates/**` imports, assert no NAL/MeTTa packages.
Honest deps: schemas/errors/util/kernel-admission. Dogfood = Tier 1 game arm.
No `@senars/gates` package; RecordableHarness = wontfix (no second consumer).

## 6. Tier 3 — Stress Screening (O1-lite) · ~½ day ✅ **DONE**

Use `cycle-bench` as-is for budget-scaling evidence (population, derived/step).
Knob OFAT only if plumbing knobs through `createNAR` config costs <1h.
Output: one table in `stage3-evidence.md`; no superiority claims.

## 7. Tier 4 — Soak Smoke (P5-lite) · ~30 min ✅ **DONE**

One pass: `pnpm test:hermetic && pnpm test:determinism` (determinism lane = replay check).
Optional: `pnpm soak --minutes 2 --rung smoke` to prove the harness itself.
Deployed external runner deferred to distribution; sabotage = existing `tests/gates/`.

## 8. P4 — Seam Contract Test Only ✅ **DONE**

One <1-min test: tiny fake backend → digest → register → promote (`tests/nar/training-seam.test.ts` pattern).
Real LoRA reopens only on owner-named GPU+model+budget. No CPU-TinyLlama theatre.

## 9. §10 Adoption + Consumability · Owner 30 min ⏳ **PENDING**

Owner runs Tier 0 from clean cache (honest proxy consumer), signs
`docs/evidence/section10-adoption.md`. True external proof deferred to distribution channel.

## 10. Evidence

- `docs/evidence/stage3-evidence.md` appended per tier.
- `scripts/generate-evidence.ts`: required = produced artifacts only (P4/P5/O1/O3/O4
  set `required:false` until their files exist; add `stage3-evidence.md` required at close).
- Regenerate once per tier commit; freshness must PASS at gate close.

## 11. Test Budget

Targeted per tier (above). Full `pnpm test` only if Tier 1 touches core reflex code.

## 12. Decision Log (Historical — See Fresh-Session Decision Log Above)

P4 **DEFERRED** (seam test only — verified ✅) · P5 **lite DONE ✅** (hermetic+determinism pass) ·
O1 **lite DONE ✅** (cycle-bench scaling, 1k→4k attained) · O3 **lite DONE ✅** (in-place boundary test) ·
O4 **lite DONE ✅** (executable smoke) · O5 **DEFERRED** (evidence-triggered) · §10 **PENDING** (owner).
**Consolidation ✅** 16 `todo27-*` test files (2020 lines) → 1 `todo27-cognitive-strategies.test.ts` (500 lines, 24 tests). Deletions committed in `896976f23`.
**Manifold reward head wiring ✅** Configurable via `systemOne.rl.rewardHead`; loads `TrainedLinearHead` from artifact; exposes `rewardHead` scorer + `registerCreditAssignmentOracles()` on `SystemOneRuntime`.

## 13. Invariants

No fabricated training success · rewards rank only · synthetic ≠ real · justified negative = done · owner gates stay owner-gated.

**DONE 2026-12-17 (Tiers 0–4 + §8 + consolidation committed + manifold reward head wiring). Only §9 owner adoption remains (owner-gated).**

---

## 14. Post-Plan Fix (2026-12-17)

Fixed missing `Truth` export from `@senars/terms` (required for Tier 0 device profile to work):
- Added `export type { Truth }` and `export { Truth, isTruthEqual }` to `packages/terms/src/index.ts`
- Verified: `pnpm senars setup --help` ✅, `verify-derivation.ts` ✅, `tier0-smoke.ts` ✅
