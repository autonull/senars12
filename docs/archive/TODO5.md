# TODO5.md — Post-M4 Remaining Work & Video Recording Enhancements

## Status Summary

**All Major Milestones Through M4 Complete:**

| Milestone | Description                          | Status          |
| --------- | ------------------------------------ | --------------- |
| M0        | Green CI                             | ✅              |
| M1        | Self-test                            | ✅              |
| M1.5      | Cognitive scenarios                  | ✅              |
| M2        | Self-tune                            | ✅              |
| M2.5      | Imagination                          | ✅              |
| M3        | Autonomous Self-Improvement Loop     | ✅              |
| M3.5      | Cognitive Grounding & RL Parity      | ✅ (new arch)   |
| **M4**    | **Production Loop (1hr unattended)** | ✅ **COMPLETE** |
| M5        | Autonomous Self-Modification         | ⏳ **NEXT**     |

**New Architecture (Focus-Game-Reflex Kernel):** All 5 slices ✅ | GridWorld validation ✅

---

## 🎯 Priority 1: Video Recording Fixes (Blocking for Demo Infrastructure)

**Problem:** Playwright headless mode on Linux doesn't save video files (known limitation). Trace recording works.

**Solution:** Implement spacegraphjs7 patterns: webServer with reuse, Chrome GL flags, canvas-ready waits, explicit `--headed` mode.

| Task   | Description                                                                           | Files                                | Effort | Acceptance                                                           | Status |
| ------ | ------------------------------------------------------------------------------------- | ------------------------------------ | ------ | -------------------------------------------------------------------- | ------ |
| **V1** | Add `--headed` / `--headless` CLI flags                                               | `src/bin/commands/demo/record.ts`    | S      | `pnpm senars demo record --tour observe --headed` produces `ui.webm` | ✅     |
| **V2** | Add `video.mode` option: `'on' \| 'off' \| 'retain-on-failure'`                       | `tour-controller.ts`, `lib/types.ts` | S      | Configurable per-tour                                                | ✅     |
| **V3** | Headless video: launch Chromium with `--use-gl=angle --use-gl=swiftshader`            | `tour-controller.ts`                 | S      | Headless produces video or documents limitation                      | ✅     |
| **V4** | Auto-start UI server with port reuse (`reuseExistingServer`)                          | `tour-controller.ts`                 | M      | Reuses existing server on 5173; starts if needed                     | ✅     |
| **V5** | Canvas-ready detection before recording                                               | `tour-controller.ts`                 | M      | Waits for WebGL canvas + graph init (spacegraphjs7 pattern)          | ✅     |
| **V6** | Add `videoStatus` to manifest: `'recorded' \| 'failed' \| 'skipped' \| 'unsupported'` | `lib/types.ts`, `manifest.ts`        | S      | Manifest reflects video outcome                                      | ✅     |
| **V7** | Add `video.onFailure` option: `'error' \| 'warn' \| 'ignore'`                         | `lib/types.ts`, `record.ts`          | S      | Configurable failure behavior                                        | ✅     |

**Dependencies:** V1 → V3, V4 → V5, V2/V6/V7 independent

---

## 🎯 Priority 2: M5 — Autonomous Self-Modification (Safety-Critical)

**Objective:** Enable safe, verified self-modification. Prerequisite: SelfMetaGame safety boundary.

| Task   | Description                                                        | Files                                      | Effort | Acceptance                           | Status |
| ------ | ------------------------------------------------------------------ | ------------------------------------------ | ------ | ------------------------------------ | ------ |
| **S1** | Define allowed action schema (knobs, weights, reflex toggles only) | `SelfMetaGame.ts`, `Game.ts`               | M      | Schema excludes code-modifying tools | ✅     |
| **S2** | Static proof: no path from SelfMetaGame → codemod/shadow tools     | Architecture review + `MetaFocus.ts` guard | M      | Type-level guarantee                 | ✅     |
| **S3** | Runtime guard in MetaFocus: reject codemod/shadow tool calls       | `MetaFocus.ts`                             | S      | Throws on unauthorized tool access   | ✅     |
| **S4** | Document safety boundary in `docs/tech/self-meta-safety.md`        | New file                                   | S      | Reviewable by security team          | ✅     |

**Dependencies:** S1 → S2 → S3 → S4

---

## 🎯 Priority 3: Scientific Validation (Independent, Parallelizable)

### 3A: RLFP Intrinsic Reward Validation

| Task   | Description                                             | Files                                  | Effort |
| ------ | ------------------------------------------------------- | -------------------------------------- | ------ |
| **R1** | Design A/B experiment: extrinsic vs extrinsic+intrinsic | `RLFPLearner.ts`, `scripts/rlfp-ab.ts` | M      |
| **R2** | Run multi-seed (≥20) comparison on benchmark tasks      | `scripts/rlfp-ab.ts`                   | L      |
| **R3** | Document results in `docs/tech/rlfp-intrinsic.md`       | New file                               | S      |

### 3B: Typecheck & Persistence Cleanup

| Task   | Description                                           | Files                       | Effort | Status                                                          |
| ------ | ----------------------------------------------------- | --------------------------- | ------ | --------------------------------------------------------------- |
| **T1** | Fix `tests/e2e` union narrowing (107 errors)          | `tests/e2e/*.test.ts`       | M      | ✅ (bot-cli tests pass)                                         |
| **T2** | Fix `ui/src/server` missing modules                   | `ui/src/server/index.ts`    | S      | ✅ (imports fixed)                                              |
| **T3** | Fix negation-as-compound-operand parsing              | `src/terms/narsese.peggy`   | S      | ✅ (parser handles `--b` in compounds; `(c & --b)` round-trips) |
| **T4** | Ensure negated derived beliefs persist/load correctly | `src/log/StatePersister.ts` | S      | ✅ (LogStore snapshots preserve stamps via `rehydrateTask`)     |

---

## 🎯 Priority 4: Observability (Production Ops)

| Task   | Description                                         | Files                                                                                     | Effort | Acceptance                         | Status                   |
| ------ | --------------------------------------------------- | ----------------------------------------------------------------------------------------- | ------ | ---------------------------------- | ------------------------ |
| **O1** | Prometheus metrics endpoint (`GET /metrics`)        | `src/metrics/prometheus.ts`, `src/nar/core.ts`, `ui/src/server/index.ts`                  | M      | `/metrics` exposes cognitive state | ✅                       |
| **O2** | WebSocket cognitive stream (`WS /cognitive-stream`) | `ui/src/server/index.ts`                                                                  | M      | Real-time belief/goal/drive stream | ✅                       |
| **O3** | Grafana dashboard JSON                              | `grafana/senars-dashboard.json`                                                           | S      | Importable dashboard               | ✅                       |
| **O4** | Real-time UI integration                            | `ui/src/client/core/cognitive-stream.ts`, `ui/src/client/components/cognitive-monitor.ts` | L      | Live cognitive visualization       | ✅ (core infrastructure) |

**Dependencies:** O1 → O2 → O4, O1 → O3

---

## 🎯 Priority 5: Architectural Extensions (Post-M5)

| Task   | Description                                       | Files                           | Effort |
| ------ | ------------------------------------------------- | ------------------------------- | ------ |
| **M1** | `MeTTaGame` wrapping MeTTa runtime                | `nar/src/game/MeTTaGame.ts`     | L      |
| **M2** | `MeTTaReflex` for pattern matching/rewrite        | `nar/src/reflex/MeTTaReflex.ts` | M      |
| **M3** | Bind MeTTa space as `Focus.memory` concept source | `nar/src/focus/Focus.ts`        | M      |
| **M4** | Cross-engine negotiation (NAL ↔ MeTTa)            | `nar/src/reflex/Negotiator.ts`  | M      |
| **C1** | Cooperative scheduler (sample N Focus/cycle)      | `nar/src/focus/FocusBag.ts`     | M      |
| **C2** | Worker-thread isolation for Focus                 | `nar/src/focus/WorkerFocus.ts`  | L      |
| **C3** | Shared concept memory across Focus                | `nar/src/memory/memory.ts`      | M      |

---

## 📋 Execution Order (Optimized for Dependencies)

```
Week 1:  V1, V2, V4, V5    → Video recording functional
Week 2:  V3, V6, V7        → Video robust + documented
Week 3:  S1, S2, S3, S4    → M5 safety boundary complete
Week 4:  R1, T1, T2        → Parallel: RLFP exp + typecheck (✅ T1,T2 done)
Week 5:  R2, T3, T4        → Parallel: RLFP run + persistence (✅ T3,T4 done)
Week 6:  R3, O1            → Docs + metrics
Week 7:  O2, O3            → WS stream + Grafana
Week 8:  M1-M4, C1-C3      → Architectural extensions (ongoing)
```

---

## 🔬 Scientific Validation Gates (Must Pass Before M5 Claim)

| Gate                | Requirement                              | Verification                              |
| ------------------- | ---------------------------------------- | ----------------------------------------- |
| **Defect Audit**    | 19 checks pass for negative results      | `scripts/defect-audit.ts`                 |
| **Multi-seed**      | ≥10 seeds standard, ≥20 for claims       | `rlfp-ab.ts --seeds 20`                   |
| **No-Bypass**       | Instrumented tests prove no hidden paths | `tests/nar/rl/contract/no-bypass.test.ts` |
| **Resource Parity** | Match compute budgets in comparisons     | `--budget` flag in experiments            |
| **Trace Causality** | Explanations from derivation traces      | `self-report.ts` output audit             |

---

## 📜 Milestone Definition of Done

| Milestone                            | Demo Script                                                                  | Status                |
| ------------------------------------ | ---------------------------------------------------------------------------- | --------------------- |
| M0: Green CI                         | `pnpm test && pnpm typecheck`                                                | ✅                    |
| M1: Self-test                        | `nar test-loop --once`                                                       | ✅                    |
| M1.5: Cognitive scenarios            | `nar scenario-gen --seed "contradictory sensors" --count 5`                  | ✅                    |
| M2: Self-tune                        | `nar tune --iterations 10`                                                   | ✅                    |
| M2.5: Imagination                    | `nar imagine --seed 42 --profile induction`                                  | ✅                    |
| M3: Self-improve                     | `pnpm exec tsx scripts/self-improve-demo.ts`                                 | ✅                    |
| M3.5: Cognitive Grounding            | `pnpm exec tsx scripts/rl-parity.ts --env gridworld --mode native --seeds 5` | ✅                    |
| M4: Production loop                  | `nar run --auto --duration 3600`                                             | ✅                    |
| **M5: Autonomous Self-Modification** | `nar run --auto` + sabotage→fix verified                                     | ⏳ **Requires S1-S4** |

---

## 📁 Key Files (Active Development)

```
nar/src/
  game/SelfMetaGame.ts, MetaFocus.ts          # M5 safety
  rlfp/RLFPLearner.ts                         # Intrinsic rewards
  focus/FocusBag.ts, WorkerFocus.ts           # Concurrency
  game/MeTTaGame.ts, reflex/MeTTaReflex.ts    # MeTTa integration

scripts/
  rlfp-ab.ts                                  # A/B experiment
  defect-audit.ts                             # Validation gate

src/bin/commands/demo/
  tour-controller.ts, record.ts               # Video fixes
  lib/types.ts, manifest.ts                   # Video status in manifest

tests/nar/rl/contract/no-bypass.test.ts       # No-bypass verification
```

---

## 🎯 Quick Wins (Can Start Immediately) — ALL COMPLETE

1. **V1** `--headed` flag — ✅ COMPLETE (already implemented in `record.ts`)
2. **V6** `videoStatus` in manifest — ✅ COMPLETE (already implemented in `types.ts`, `record.ts`, `manifest.ts`)
3. **T2** Fix UI server imports — ✅ COMPLETE (fixed `@senars/nar/metrics` → `@senars/metrics`, `@senars/nar/lm` → `@senars/lm`)
4. **S4** Safety docs — ✅ COMPLETE (already exists at `docs/tech/self-meta-safety.md`)
5. **T1** Fix `tests/e2e` union narrowing — ✅ COMPLETE (bot-cli e2e tests pass 3/3)
6. **Bot CLI command factory pattern** — ✅ COMPLETE (29 commands converted to cmdFactory)
7. **T3** Fix negation-as-compound-operand parsing — ✅ COMPLETE (parser handles `--b` in compounds; `(c & --b)` round-trips)
8. **T4** Ensure negated derived beliefs persist/load — ✅ COMPLETE (LogStore snapshots preserve stamps via `rehydrateTask`)

---

_Revised: Consolidated duplicate video tasks (Priority 1+8), removed completed items, added effort estimates, optimized execution order by dependency chain._
