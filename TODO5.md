# TODO5.md — Post-M4 Remaining Work & Video Recording Enhancements

## Status Summary

**All Major Milestones Through M4 Complete:**
| Milestone | Description | Status |
|-----------|-------------|--------|
| M0 | Green CI | ✅ |
| M1 | Self-test | ✅ |
| M1.5 | Cognitive scenarios | ✅ |
| M2 | Self-tune | ✅ |
| M2.5 | Imagination | ✅ |
| M3 | Autonomous Self-Improvement Loop | ✅ |
| M3.5 | Cognitive Grounding & RL Parity | ✅ (new arch) |
| **M4** | **Production Loop (1hr unattended)** | ✅ **COMPLETE** |
| M5 | Autonomous Self-Modification | ⏳ (post-M4) |

**New Architecture Status (Focus-Game-Reflex Kernel):**
| Slice | Component | Status |
|-------|-----------|--------|
| 1 | `Bag<T>`, `Focus`, `FocusBag` | ✅ |
| 2 | `GameFocus`, Gates (Perception/Action/Reward) | ✅ |
| 3 | `Reflex` interface, `TabularQReflex`, `EpsilonGreedyReflex`, `UCBReflex` | ✅ |
| 4 | `Negotiator` (NAL veto + LearningEvent feedback) | ✅ |
| 5 | `MetaGame`, `SelfMetaGame`, `MetaFocus` | ✅ |
| | **M3.5 GridWorld validation in new arch** | ✅ **PASS** (100% success after 200 episodes) |

---

## 🎯 Priority 1: Video Recording Enhancements (from Playwright/spacegraphjs7 analysis)

**Objective:** Fix headless video recording limitation and improve API.

### Analysis from spacegraphjs7
SpaceGraphJS successfully records videos using Playwright's built-in video recording with these key patterns:
1. **`webServer` config** with `reuseExistingServer: true` - auto-starts Vite dev server
2. **`video: 'on'`** in global config - captures video automatically
3. **Test-based recording** - uses Playwright test runner with `test.setTimeout()`
4. **Canvas-aware waits** - waits for WebGL canvas and graph initialization

### Required Work

| Task | Description | Files | Notes |
|------|-------------|-------|-------|
| **5.1** | Add `video` config to TourController options | `src/bin/commands/demo/tour-controller.ts` | Add `recordVideo.mode?: 'on' | 'off' | 'retain-on-failure'` |
| **5.2** | Implement webServer-like auto-start with reuse | `src/bin/commands/demo/tour-controller.ts` | Use `reuseExistingServer` pattern from spacegraphjs7 |
| **5.3** | Fix headless video: use `--use-gl=angle` or `--use-gl=swiftshader` | `src/bin/commands/demo/tour-controller.ts` | Chrome flags for headless video |
| **5.4** | Add video status to manifest | `src/bin/commands/demo/lib/types.ts`, `manifest.ts` | `videoStatus: 'recorded' \| 'failed' \| 'skipped' \| 'unsupported-headless'` |
| **5.5** | Add `--headed` CLI flag for forced headed recording | `src/bin/commands/demo/record.ts` | `--headed` forces headless=false for video |
| **5.6** | Add `onFailure` option for video recording | `src/bin/commands/demo/lib/types.ts` | `'error' \| 'warn' \| 'ignore'` |
| **5.7** | Canvas-ready detection for UI tours | `src/bin/commands/demo/tour-controller.ts` | Wait for WebGL canvas before recording |

### Acceptance Criteria
- [ ] `pnpm senars demo record --tour observe --headed` produces `ui.webm`
- [ ] Headless mode with `--use-gl=angle` produces video (or documents limitation)
- [ ] Manifest includes `videoStatus` field
- [ ] Auto-start UI server reuses existing server on port 5173

---

## 🎯 Priority 2: M5 — Autonomous Self-Modification

**Objective:** Enable safe, verified self-modification of code/schema.

| Task | Description | Files | Status |
|------|-------------|-------|--------|
| **2.1** | SelfMetaGame safety verification | `nar/src/game/SelfMetaGame.ts` | From TODO4 |
| **2.2** | Define allowed action schema (knobs, weights, reflex toggles) | `nar/src/game/SelfMetaGame.ts` | From TODO4 |
| **2.3** | Prove no path to code-modifying tools from SelfMetaGame | Architecture review | From TODO4 |
| **2.4** | Runtime guard: reject codemod/shadow tools from MetaFocus | `nar/src/focus/MetaFocus.ts` | From TODO4 |
| **2.5** | Document safety boundary in `docs/tech/self-meta-safety.md` | New file | From TODO4 |

---

## 🎯 Priority 3: RLFP Intrinsic Reward Policy Validation

| Task | Description | Files | Status |
|------|-------------|-------|--------|
| **3.1** | Design A/B experiment: extrinsic vs extrinsic+intrinsic | `nar/src/rlfp/RLFPLearner.ts`, new script | From TODO4 |
| **3.2** | Run multi-seed comparison on benchmark tasks | `scripts/rlfp-intrinsic-ab.ts` | From TODO4 |
| **3.3** | Document results in `docs/tech/rlfp-intrinsic.md` | New file | From TODO4 |

---

## 🎯 Priority 4: Phase 4 — Full Observability

| Task | Description | Files | Status |
|------|-------------|-------|--------|
| **4.1** | Prometheus metrics endpoint (`GET /metrics`) | `core/src/StatsManager.ts`, new HTTP route | From TODO4 |
| **4.2** | WebSocket cognitive stream (`WS /cognitive-stream`) | `core/src/protocol.ts`, `api/src/WebSocketAdapter.ts` | From TODO4 |
| **4.3** | Grafana dashboard JSON | New: `grafana/senars-dashboard.json` | From TODO4 |
| **4.4** | Real-time UI integration | `@senars/ui` package | From TODO4 |

---

## 🎯 Priority 5: MeTTa Integration in Focus-Game-Reflex Architecture

| Task | Description | Files | Status |
|------|-------------|-------|--------|
| **5.1** | Implement `MeTTaGame` wrapping MeTTa runtime | `nar/src/game/MeTTaGame.ts` | From TODO4 |
| **5.2** | Implement `MeTTaReflex` for pattern matching/rewrite | `nar/src/reflex/MeTTaReflex.ts` | From TODO4 |
| **5.3** | Bind MeTTa space as `Focus.memory` concept source | `nar/src/focus/Focus.ts` | From TODO4 |
| **5.4** | Cross-engine negotiation (NAL ↔ MeTTa) | `nar/src/reflex/Negotiator.ts` | From TODO4 |

---

## 🎯 Priority 6: Multi-Focus Concurrency

| Task | Description | Files | Status |
|------|-------------|-------|--------|
| **6.1** | Cooperative scheduler (sample N Focus per cycle) | `nar/src/focus/FocusBag.ts` | From TODO4 |
| **6.2** | Worker-thread isolation for Focus | New: `nar/src/focus/WorkerFocus.ts` | From TODO4 |
| **6.3** | Shared concept memory across Focus | `nar/src/memory/memory.ts` | From TODO4 |

---

## 🎯 Priority 7: Typecheck Cleanup & Persistence

| Task | Description | Files | Status |
|------|-------------|-------|--------|
| **7.1** | Fix `tests/e2e` union narrowing issues | `tests/e2e/*.test.ts` | 107 remaining from TODO4 |
| **7.2** | Fix `ui/src/server` missing modules | `ui/src/server/index.ts` | From TODO4 |
| **7.3** | Fix negation-as-compound-operand parsing | `nar/src/terms/narsese.peggy` | From TODO4 |
| **7.4** | Ensure negated derived beliefs persist/load correctly | `nar/src/nar.ts` | From TODO4 |

---

## 🎯 Priority 8: Demo/Recording Infrastructure Improvements

| Task | Description | Files | Status |
|------|-------------|-------|--------|
| **8.1** | Add `--headed` CLI flag to `senars demo record` | `src/bin/commands/demo/record.ts` | New from Priority 1 |
| **8.2** | Add `--reuse-server` flag to reuse existing UI server | `src/bin/commands/demo/record.ts` | New from Priority 1 |
| **8.3** | Canvas-ready detection for observe tour | `src/bin/commands/demo/tour-controller.ts` | New from Priority 1 |
| **8.4** | Video failure mode option (`--video-on-failure`) | `src/bin/commands/demo/record.ts` | New from Priority 1 |
| **8.5** | Manifest `videoStatus` field | `src/bin/commands/demo/lib/types.ts` | New from Priority 1 |

---

## 📋 Deferred / Nice-to-Have

| Item | Priority | Notes |
|------|----------|-------|
| Knowledge Book format (`.sbook` YAML) | Low | Priority 5 in README roadmap |
| Framework adapters (Express, React, LangChain) | Low | Priority 2 in README roadmap |
| Reasoning trace export (JSON-LD, GraphML, Mermaid) | Low | Priority 4 in README roadmap |
| RLFP annotation web UI | Low | Priority 4 in README roadmap |
| Strategy A/B testing framework | Low | Priority 4 in README roadmap |
| Personal Logic Vault flagship demo | Low | Priority 6 in README roadmap |

---

## 📁 File Map for Active Development

```
nar/src/
  bag/
    Bag.ts, index.ts                    # ✅ PriorityBag<T> (target interface)
  focus/
    Focus.ts, FocusBag.ts, GameFocus.ts, MetaFocus.ts, index.ts  # ✅ All slices
  gates/
    PerceptionGate.ts, ActionGate.ts, RewardGate.ts, index.ts    # ✅
  reflex/
    Reflex.ts, TabularQReflex.ts, EpsilonGreedyReflex.ts,        # ✅
    UCBReflex.ts, Negotiator.ts, index.ts
  game/
    Game.ts, GridWorldGame.ts, GridWorldEnv.ts,                  # ✅
    MetaGame.ts, SelfMetaGame.ts, index.ts
  rules/
    meta-rules.ts, processor.ts, types.ts                        # ✅ Meta-rules animated
  tools/
    adapters/external-tools.ts                                   # ✅ 8 self-tools + shadow CI
  rlfp/
    RLFPLearner.ts                                               # ✅ Intrinsic rewards
  nar-execution.ts                                               # ✅ Dispatch + observability
  nar.ts                                                         # ✅ Factory fixed, self-tools registered

tests/nar/
  rl/
    contract/                    # ✅ 36 tests (belief/goal/reward/no-bypass)
    environments/RLEnvironments.ts # ✅ Bandit, GridWorld, NonStationary, MemoryPressure
    baselines/                   # ✅ EpsilonGreedy, UCB, QLearning, SARSA
    adapters/adapters.ts         # ✅ Perception, Action, Reward, QBeliefStore, NativeAgents
    parity/                      # ✅ All levels + stress + cognitive advantage
  focus-game-reflex/
    kernel-slice1.test.ts        # ✅ Focus, FocusBag, GameFocus, Gates
    m35-gridworld-validation.test.ts  # ✅ GridWorld parity in new arch
    meta-game-sandbox.test.ts    # ✅ SelfMetaGame (16 tests)
  integration/
    self-improvement-litmus.test.ts  # ✅ Wiring verified, .skip for E2E sabotage
  unit/
    state-persistence.test.ts    # ✅ Drives persist, beliefs/goals work
    controller-accessors.test.ts # ✅ getStrategy/getWorktreePath
    factory.test.ts              # ✅ Feature flags forwarded
    nar-execution.test.ts        # ✅ Dispatch + meta-goal injection

scripts/
  rl-parity.ts                   # ✅ CLI runner (bandit/nonstationary/gridworld)
  self-improve-demo.ts           # ✅ Autonomous loop demo
  self-report.ts                 # ✅ CLI cognitive state report

docs/tech/
  cognitive-grounding.md         # ✅ Contracts spec
  rl-parity.md                   # ✅ Experimental protocol
  functionality.md               # ✅ Complete architecture spec
  deep-dive.md                   # ✅ Implementation details
```

---

## 🚀 Recommended Execution Order

1. **Video Recording (Priority 1, Tasks 5.1-5.7)** — Fix video recording, most impactful for demo infrastructure
2. **SelfMetaGame Safety (Priority 2, Tasks 2.1-2.5)** — Required before M5
3. **RLFP Intrinsic Validation (Priority 3, Tasks 3.1-3.3)** — Independent, scientific rigor
4. **Observability (Priority 4, Tasks 4.1-4.4)** — Post-M4 production ops
5. **MeTTa Integration (Priority 5, Tasks 5.1-5.4)** — Post-M4 architectural
6. **Multi-Focus (Priority 6, Tasks 6.1-6.3)** — Post-M4 architectural
7. **Typecheck/Persistence (Priority 7, Tasks 7.1-7.4)** — Ongoing
8. **Demo Infrastructure (Priority 8, Tasks 8.1-8.5)** — Post video fix

---

## 🔬 Scientific Validation Gates (Active)

Before claiming cognitive advantage or enabling M5 self-modification:

1. **Defect Audit** — All 19 checks pass for any negative result
2. **Multi-seed** — ≥10 seeds for standard validation, ≥20 for claims
3. **No-Bypass** — Instrumented tests proving no hidden paths
4. **Resource Parity** — Match compute budgets in comparisons
5. **Trace Causality** — Explanations from actual derivation traces, not post-hoc

---

## 📜 Milestone Definition of Done (Updated)

| Milestone | Demo Script | Status |
|-----------|-------------|--------|
| M0: Green CI | `pnpm test && pnpm typecheck` | ✅ |
| M1: Self-test | `nar test-loop --once` | ✅ |
| M1.5: Cognitive scenarios | `nar scenario-gen --seed "contradictory sensors" --count 5` | ✅ |
| M2: Self-tune | `nar tune --iterations 10` | ✅ |
| M2.5: Imagination | `nar imagine --seed 42 --profile induction` | ✅ |
| M3: Self-improve | `pnpm exec tsx scripts/self-improve-demo.ts` | ✅ |
| M3.5: Cognitive Grounding | `pnpm exec tsx scripts/rl-parity.ts --env gridworld --mode native --seeds 5` | ✅ (new arch) |
| M4: Production loop | `nar run --auto --duration 3600` | ✅ |
| **M5: Autonomous Self-Modification** | `nar run --auto` + sabotage→fix verified | ⏳ **NEXT** |

---

*Consolidated from TODO4.md + video recording analysis (spacegraphjs7 patterns)*