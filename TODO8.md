# TODO8.md — Minimum Usable System → Production Hardening (Actual State)

**Status**: **85% of v1 already done** — Only 6 gaps remain

| Already Working (✅) | Gaps to v1 (❌) |
|---------------------|-----------------|
| A1 Package structure (4 packages) | OTel init in observe commands (traceId in logs) |
| A5 DI container (observe commands) | V2 promote gate test fixture |
| Phase 2 Contract tests (40 pass) | CI workflow + V3 baselines |
| V1 Replay gate (5 seeds ✅) | A2 Extension registry |
| V4 Schema drift gate | D1/D2/D5 Inspection (view/repl/viz) |
| V5 Audit gate | D3 Watch mode |
| V3 Perf gate CLI | D6 ConsoleRecorder PTY fallback |
| V2 Promote gate CLI | |
| OPT1 Batched events | |
| OPT4 Lazy LM loading | |
| CC1 OTel spans (code exists) | |
| DI1-DI4 Bundle verifier | |
| D4 JSONL logs (observe uses `format: 'jsonl'`) | |
| CC2 Metrics endpoint (`observe metrics start` ✅) | |

---

## 🎯 Realistic Sprint Plan (2 Weeks to v1)

### Sprint 1 (Week 1): Close Observability Gaps (3 days)

| Task | Effort | Validation |
|------|--------|------------|
| **OTel init in observe** | 2 hrs | `initOtel()` called before observe runs; logs show `traceId`/`spanId` |
| **V2 promote fixture** | 1 day | Create promoted repair fixture; `pnpm vgate:promote` blocks bad, passes good |
| **CI workflow** | 1.5 days | `.github/workflows/observe.yml` — matrix test, nightly 14×5, artifacts |

### Sprint 2 (Week 2): Extensibility + Inspection (5 days)

| Task | Effort | Validation |
|------|--------|------------|
| **A2 Extension registry** | 2 days | `observe.registerCheck()` works; external package loads; contract tests include it |
| **D1/D2/D5 Query engine + View/REPL/Viz** | 2 days | `observe view/repl/export` work; shared query engine |
| **D3 Watch + D6 Recorder** | 1 day | `--watch` hot reloads; ConsoleRecorder stdout fallback |

---

## 📋 Minimum Usable Checklist (End of Sprint 2)

- [ ] `pnpm senars observe run <program>` → verdict/findings/checks/bundle
- [ ] `pnpm senars observe vgate replay` → 5 seeds, semantic match ✅
- [ ] `pnpm senars observe vgate promote` → blocks regressing fixture
- [ ] `pnpm senars observe metrics start` → `/metrics` scrapable ✅
- [ ] Logs are JSONL with correlation IDs + **traceId/spanId**
- [ ] `observe view <bundle>` → interactive timeline
- [ ] `observe repl <bundle>` → query events/checks/verdict
- [ ] `observe export --format mermaid <bundle>` → valid diagram
- [ ] External package registers check via `observe.registerCheck()`
- [ ] CI: matrix + nightly 14×5 + uploads artifacts
- [ ] `observe run --watch` hot reloads
- [ ] ConsoleRecorder works without PTY

---

## 🔧 Implementation Order (Critical Path)

```
1. OTel init in observe commands (blocks traceId in logs)
   └─ src/bin/commands/observe/index.ts: add initOtel() call

2. V2 promote test fixture (blocks V2 validation)
   └─ Create promoted repair fixture in observe test fixtures

3. CI workflow (blocks V3 baselines + nightly)
   └─ .github/workflows/observe.yml with matrix + nightly

4. A2 Extension registry (enables third-party)
   └─ DI module registration API in observe

5. Event query engine (powers View/REPL/Viz/Diff)
   └─ New package: @senars/observe/query

6. View/REPL/Viz commands (user-facing inspection)
   └─ observe/src/commands/view.ts, repl.ts, export.ts

7. Watch mode + ConsoleRecorder fix
   └─ observe run --watch, console-recorder.ts PTY fallback
```

---

## 🎯 Post-v1 (Not Blocking)

| Week | Focus |
|------|-------|
| 3-4 | **Resilience**: LM failover, circuit breaker, safe mode, NAR restart |
| 5-6 | **Advanced Programs**: Adversarial, multi-agent, planning, concept drift |
| 7-8 | **Observability++**: Audit log, alerting rules, `observe diff` |
| 9+ | **Scale**: Multi-tenancy, federation, distributed observe |

---

## 📝 Notes

- **Don't overplan**: 85% done. Just close the 6 gaps.
- **OTel init is the key unlock**: Once `initOtel()` runs in observe, traceId flows to logs, metrics, and Jaeger automatically.
- **CI is the force multiplier**: Nightly 14×5 captures baselines, tests promotions, runs gates — all in one workflow.
- **Extension registry = DI modules**: Reuse A5 container; `observe.registerCheck()` = `container.registerModule(extensionModule)`
- **Query engine = single source**: View (WebSocket), REPL (stdio), Viz (CLI), Diff (future) all query the same event index.

---

*Revised: 2026-12-02 | Actual: 85% done | 2 weeks to Minimum Usable | Next: OTel init in observe (2 hrs)*