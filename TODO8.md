# TODO8.md — Minimum Usable System → Production Hardening (Aggressive Reconsolidation)

**Status**: Phase 0 A1 ✅ | A5 ✅ | Phase 2 ✅ | V1-V5 CLI ✅ | CC1 (spans) ✅ | DI1-DI4 ✅ | OPT1 ✅ | OPT4 ✅
**Gap to Minimum Usable**: D4, CC2, V2 test, CI baselines, A2, D1-D2,D5
**Target**: 4 weeks to Minimum Usable System → iterative enhancements

---

## 🎯 Ruthless Prioritization: What "Usable" Actually Means

| Must Have (v1) | Nice to Have (v1.1+) | Defer (v2+) |
|----------------|---------------------|-------------|
| D4 JSONL logs + correlation IDs | D3 Watch mode | FI/DG Chaos engineering |
| CC2 `/metrics` endpoint | D6 ConsoleRecorder PTY fix | NC1-NC4 Advanced programs |
| V2 Promotion gate test | D4 Dashboard (keep REPL/viz) | CC3-CC4 Alerting + diff |
| CI baselines for V3 | AT1-AT3 Full audit log | Multi-tenancy |
| A2 Extension registry | Full OTel/Jaeger | Federation |
| D1,D2,D5 Inspection (view/repl/viz) | A3 Schema migration | |
| | A4 Capability manifest | |

**Insight**: We already have 80% of "usable" — V1/V4/V5 gates work, contract tests pass, DI container works, bundle verifier works. Just need observability plumbing + extension point + basic inspection.

---

## 🎯 Sprint 1 (Week 1): Observability Plumbing — Unblocks Everything

**Parallel execution** — D4 and CC2 share the logger/metrics infrastructure.

| Task | Owner | Deliverable | Validation |
|------|-------|-------------|------------|
| **D4** | Logger | JSONL format, levels, correlation IDs, OTel traceId injection | `createLogger({format:'jsonl'})` → valid JSONL; correlation IDs propagate; traceId in logs |
| **CC2** | Metrics | `/metrics` endpoint serving all observe metrics | `pnpm senars observe metrics start` → Prometheus scrapes verdicts/findings/durations |
| **V2-test** | Gate | Promoted fixture that passes promotion gate | `pnpm vgate:promote` blocks known-bad, passes known-good |

**Shared code**: `src/util/logger.ts` (add JSONL + traceId enricher), `src/metrics/server.ts` (already exists), `observe/src/metrics.ts` (already registers metrics)

**Time**: 3-4 days parallel → 1 day integration/test

---

## 🎯 Sprint 2 (Week 2): Extension Point + Core Inspection — Enables Third-Party & Debugging

**Parallel execution** — A2 and D1-D2,D5 share the event query engine.

| Task | Owner | Deliverable | Validation |
|------|-------|-------------|------------|
| **A2** | Registry | `observe.registerCheck/Recorder/RepairGen/ProgGen` via DI modules | External package registers check; `pnpm test:contracts` includes it |
| **D1** | View | `observe view <bundle>` — Web UI with event timeline | Loads <2s, shows events/checks/verdict |
| **D2** | REPL | `observe repl <bundle>` — Interactive query | <100ms startup, `events`, `checks`, `verdict` commands |
| **D5** | Viz | `observe export --format mermaid|dot|html` | Generates valid diagram |

**Shared backend**: Event query engine (new) — indexes bundle events, serves WebSocket (view), REPL (stdio), CLI (export). Reuses `BundleVerifier` (DI1-DI4) for integrity.

**Time**: 4 days parallel → 1 day integration

---

## 🎯 Sprint 3 (Week 3): CI Pipeline + OTel Completion — Production-Ready

| Task | Owner | Deliverable | Validation |
|------|-------|-------------|------------|
| **CI** | Pipeline | `.github/workflows/observe.yml` — matrix test, nightly 14×5, repair sim | Green on PR; nightly artifacts uploaded |
| **V3-baselines** | Gate | Latency/throughput baselines captured nightly | V3 gate has `latency_profile`, `throughput_saturation` baselines |
| **OTel-complete** | Tracing | Jaeger export, traceId in logs, full observe spans | Jaeger shows complete run/batch spans; logs have traceId |

**Leverages**: Sprint 1 (logger/metrics), Sprint 2 (query engine), existing CC1 spans

**Time**: 3 days CI + 2 days OTel

---

## 🎯 Sprint 4 (Week 4): Polish + Remaining v1 — Ship It

| Task | Owner | Deliverable | Validation |
|------|-------|-------------|------------|
| **A3** | Migration | Schema v2→v3 up/down for `ProgramConfig`/`RepairTask`/`Verdict` | Round-trip without data loss |
| **A4** | Capabilities | Program declares `requiredCapabilities[]`; runtime validates at load | Missing capability → fast fail at load |
| **D3** | Watch | `observe run --watch` restarts on config change | Chokidar watches `programs.json`, hot reloads DI |
| **D6** | Recorder | ConsoleRecorder stdout fallback (PTY optional) | Live-lane recording works without native deps |

**Time**: 2 days parallel → 2 days integration/test

---

## 📋 4-Week Sprint Plan (Gantt-style)

```
Week 1:  [D4 ████] [CC2 ████] [V2-test ██]
         └─ Logger + Metrics + Promotion test (parallel)

Week 2:  [A2 ██████] [D1/D2/D5 ██████]
         └─ Registry + Query Engine + View/REPL/Viz (parallel)

Week 3:  [CI █████] [V3-base ███] [OTel ████]
         └─ CI pipeline + baselines + Jaeger (sequential CI→OTel)

Week 4:  [A3 ██] [A4 ██] [D3 ██] [D6 ██]
         └─ Migration + Capabilities + Watch + Recorder (parallel)
```

---

## 🔧 Technical Leverage Points (Do Once, Use Everywhere)

| Infrastructure | Used By | Already Exists? |
|----------------|---------|-----------------|
| **DI Container (A5)** | A2 registry, D3 watch, A4 capabilities, V2 gate | ✅ |
| **BundleVerifier (DI1-DI4)** | D1/D2/D5 query engine, V5 gate, replay | ✅ |
| **Contract Test Harness** | A2 extension tests, V2 gate, CI matrix | ✅ |
| **Event Query Engine (new)** | D1 view, D2 REPL, D5 viz, CC4 diff | 🔨 Build once |
| **Logger + traceId enricher (D4)** | CC2 metrics, CC1 OTel, AT1 audit, all commands | 🔨 Extend existing |
| **Metrics Server (CC2)** | V3 gate, CC1 OTel, CC3 alerting, dashboard | ✅ Exists |
| **OTel Tracer (CC1)** | D4 logs, CC2 metrics, V3 gate, chaos traces | ✅ Spans exist |

---

## 🎯 Post-v1 Iterative Enhancements (Not Blocking)

| Week | Focus | Tasks |
|------|-------|-------|
| 5-6 | **Resilience** | FI2 LM failover, DG1 circuit breaker, DG4 safe mode, FI4 NAR restart |
| 7-8 | **Advanced Programs** | NC1 adversarial, NC2 multi-agent, NC3 planning, NC4 concept drift |
| 9-10 | **Observability++** | AT1-AT3 audit log, CC3 alerting rules, CC4 `observe diff` |
| 11+ | **Scale** | Multi-tenancy, federation, distributed observe |

---

## 📋 Validation Gates (Automated in CI)

```yaml
# Every PR must pass:
- pnpm test:contracts          # 40 tests, 0 failures
- pnpm vgate:replay            # V1: 5 seeds, semantic match
- pnpm vgate:drift             # V4: no schema drift
- pnpm vgate:audit             # V5: audit trail valid
- pnpm vgate:promote           # V2: blocks bad, passes good (Sprint 1)
- pnpm vgate:perf              # V3: within 5% of baseline (Sprint 3)
- pnpm build                   # TypeScript compiles
```

---

## 🚀 Minimum Usable System Checklist (End of Sprint 4)

- [ ] `pnpm senars observe run <program>` → verdict, findings, checks, bundle
- [ ] `pnpm senars observe vgate replay` → 5 seeds, semantic match ✅
- [ ] `pnpm senars observe vgate promote` → blocks regressing fixture
- [ ] `pnpm senars observe metrics start` → `/metrics` scrapable
- [ ] Logs are JSONL with correlation IDs + traceId
- [ ] `observe view <bundle>` → interactive timeline
- [ ] `observe repl <bundle>` → query events/checks/verdict
- [ ] `observe export --format mermaid <bundle>` → valid diagram
- [ ] External package can register check via `observe.registerCheck()`
- [ ] CI runs matrix + nightly 14×5 + uploads artifacts
- [ ] Jaeger shows complete observe traces
- [ ] Schema migration v2→v3 works
- [ ] Program capability validation at load
- [ ] `observe run --watch` hot reloads
- [ ] ConsoleRecorder works without PTY

---

## 🎯 Critical Path (Zero Slack)

```
D4 (logger) ──┬──→ CC2 (metrics) ──┬──→ V3 baselines (nightly CI)
              │                    │
              └──→ OTel traceId    └──→ Jaeger export
                     │
A5 (DI) ──→ A2 (registry) ──→ D1/D2/D5 (query engine) ──→ View/REPL/Viz
                     │
                     └──→ D3 (watch) ──→ Hot reload
                     └──→ A4 (capabilities) ──→ Load-time validation
```

**No task on critical path can start before its dependencies complete.**

---

## 📝 Notes

- **Cut scope ruthlessly**: If it's not in the Minimum Usable checklist, it's v1.1+
- **Parallelize aggressively**: D4∥CC2, A2∥D1-D5, A3∥A4∥D3∥D6
- **Reuse existing**: DI container, BundleVerifier, Contract tests, Metrics server, OTel spans
- **Build once**: Event query engine powers View + REPL + Viz + Diff
- **Automate validation**: Every checklist item = CI gate
- **Ship at Sprint 4**: Everything after is iterative enhancement

---

*Revised: 2026-12-02 | 4 weeks to Minimum Usable | Based on actual completion: A1/A5/Phase2/V1-V5/CC1/DI/OPT done | Next: Sprint 1 (D4+CC2+V2-test)*