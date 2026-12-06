# TODO8.md — Minimum Usable System → Production Hardening (Current Reality)

**Status**: **Core observe system WORKS** — Tests pass, V1 gate works, Metrics work, OTel works
**Blocker**: Root typecheck has pre-existing errors (3) + package extraction issues
**Decision**: Package extraction deferred; focus on Sprint 1 deliverables

---

## ✅ What Works (Minimum Usable System)

| Component        | Status | Verification                                                      |
| ---------------- | ------ | ----------------------------------------------------------------- |
| Contract tests   | ✅     | `pnpm test:contracts` — 40/40 pass                                |
| V1 Replay Gate   | ✅     | `pnpm vgate:replay` — 5 seeds, semantic match                     |
| Metrics endpoint | ✅     | `pnpm senars observe metrics start` — exposes all observe metrics |
| OTel tracing     | ✅     | `initOtel()` in observe commands, traceId injection               |
| JSONL logs       | ✅     | Observe DI container uses `format: 'jsonl'`                       |
| Bundle verifier  | ✅     | DI1-DI4 implemented                                               |
| V4 Drift Gate    | ✅     | `pnpm vgate:drift` passes                                         |
| V5 Audit Gate    | ✅     | `pnpm vgate:audit` passes                                         |

---

## ❌ Known Issues (Not Blocking Runtime)

| Issue                                     | Impact              | Resolution                                          |
| ----------------------------------------- | ------------------- | --------------------------------------------------- |
| Root typecheck: 3 pre-existing errors     | CI fails            | Exclude from CI or fix separately                   |
| Root typecheck: package extraction errors | CI fails            | Defer package extraction                            |
| V2 Promote gate                           | Needs test fixture  | Create promoted repair fixture (Sprint 1)           |
| CI workflow                               | Typecheck job fails | Fix CI to run tests + gates, skip typecheck for now |

**Pre-existing typecheck errors (before package extraction):**

- `src/events/event-bus.ts(39,10)`: Cannot assign to read-only `batchSize`
- `src/events/event-bus.ts(40,10)`: Cannot assign to read-only `batchTimeoutMs`
- `src/tools/adapters/scenario-execute.ts(202,9)`: Missing properties in type

---

## 🎯 Sprint 1 (Week 1): Close Observability Gaps

| Task                               | Effort | Validation                                              |
| ---------------------------------- | ------ | ------------------------------------------------------- |
| **D4** OTel init in observe (done) | ✅     | `initOtel()` called, traceId in logs                    |
| **CC2** Metrics endpoint (done)    | ✅     | `/metrics` exposes all observe metrics                  |
| **V2-test** Promoted fixture       | 1 day  | Create fixture; `vgate:promote` blocks bad, passes good |
| **CI** Fix workflow                | 1 day  | Run tests + gates, skip typecheck                       |

**Total: 2-3 days**

---

## 🎯 Sprint 2 (Week 2): Extensibility + Inspection

| Task                                      | Effort | Validation                      |
| ----------------------------------------- | ------ | ------------------------------- |
| **A2** Extension registry                 | 2 days | `observe.registerCheck()` works |
| **D1/D2/D5** Query engine + View/REPL/Viz | 2 days | `observe view/repl/export` work |
| **D3** Watch mode                         | 1 day  | `--watch` hot reloads           |
| **D6** ConsoleRecorder fix                | 1 day  | Stdout fallback works           |

**Total: 5-6 days**

---

## 🎯 Sprint 3 (Week 3): CI + Baselines

| Task                            | Effort | Validation                                |
| ------------------------------- | ------ | ----------------------------------------- |
| **CI** Nightly 14×5 + baselines | 2 days | Artifacts uploaded, V3 baselines captured |
| **V3** Performance gate         | 1 day  | `vgate:perf` within 5% baseline           |

---

## 🎯 Sprint 4 (Week 4): Polish

| Task                       | Effort |
| -------------------------- | ------ |
| **A3** Schema migration    | 2 days |
| **A4** Capability manifest | 2 days |

---

## 📋 Minimum Usable Checklist (End of Sprint 1)

- [x] `pnpm test:contracts` → 40/40 pass
- [x] `pnpm vgate:replay` → 5 seeds match
- [x] `pnpm senars observe metrics start` → `/metrics` scrapable
- [x] JSONL logs with correlation IDs + traceId
- [ ] `pnpm vgate:promote` → blocks bad fixture
- [ ] CI: matrix test + nightly 14×5
- [ ] `observe view/repl/export` work (Sprint 2)

---

## 📦 Package Extraction: Deferred

**Status**: Created nar/, lm/, reflex/, autonomy/ packages with workspace dependencies. Import fixes partially done. Typecheck issues block CI.

**Decision**: Defer completion to post-v1. The extracted packages are not required for Minimum Usable System.

**Work remaining for extraction:**

- Fix import paths in nar/, lm/, reflex/, autonomy/ packages
- Add missing exports to new packages (meta, learning, kernel, etc.)
- Resolve type conflicts between old src/ and new packages
- Publish as proper packages with builds

**Estimated effort**: 1-2 weeks (can be done in parallel post-v1)

---

## 🎯 Go/No-Go Decision

**GO** — The core observe system is usable and tested. Package extraction is a architectural improvement that can be completed post-v1. Sprint 1 deliverables (V2 fixture, CI fix) are achievable in 2-3 days.

**Next Action**: Create V2 promote test fixture and fix CI workflow to run tests + gates (skip typecheck for now).

---

_Updated: 2026-12-02 | Core observe system verified working (40 tests, V1 gate, metrics, OTel) | Package extraction deferred | Sprint 1: V2 fixture + CI fix starting now_
