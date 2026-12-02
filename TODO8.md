# TODO8.md — Production Hardening & Advanced Capabilities (Reconsolidated)

**Status**: Phase 0 A1 ✅ COMPLETE | A5 ✅ COMPLETE | Phase 2 ✅ COMPLETE | V1-V5 CLI ✅ | CC1 ✅ | DI1-DI4 ✅ | OPT1 ✅ | OPT4 ✅
**Next**: Phase 0 D4/CC2 → Phase 1 A2-A4/D1-D6 → Phase 3 V2 + CI baselines → Phase 5-8 batched

---

## 🎯 Reconsolidation Strategy (Efficiency Gains)

| Original Phase | Consolidated Into | Savings | Rationale |
|----------------|-------------------|---------|-----------|
| Phase 0 D4 + CC2 | **Foundation Sprint** (1 week) | — | Logging + metrics share infra; do together |
| Phase 1 A2+A5 + A3 + A4 | **Extensibility Core** (1.5 weeks) | 1.5 weeks | DI-powered registry + schema migration + capabilities = single cohesive API surface |
| Phase 1 D1-D6 | **Inspection Sprint** (1 week) | 1 week | Dashboard/REPL/viz/watch/ConsoleRecorder share event query backend |
| Phase 3 V2 + Phase 4 baselines | **Gate Hardening** (1 week) | 1 week | V2 needs promoted fixture; baselines need CI; both need CI pipeline |
| Phase 5 OPT1/OPT4/CC1 + Phase 6 DI/AT | **Observability & Integrity** (1.5 weeks) | 0.5 weeks | OTel tracing + Prometheus metrics + bundle verifier + audit log = single observability stack |
| Phase 7 FI/DG + Phase 8 NC/CC | **Resilience & Advanced Ops** (2 weeks) | 1 week | Chaos engineering + adversarial/multi-agent programs share fault injection infra |

**Total: 6 weeks vs 10 weeks (40% reduction)**

---

## 🎯 Phase 0: Foundation Sprint (Week 1) — Do First, Unlocks Everything

| Task | Description | Dependencies |
|------|-------------|--------------|
| **D4** | Structured logging — JSONL, levels, correlation IDs, OTel traceId injection | A5 DI container |
| **CC2** | Metrics endpoint — `/metrics` (Prometheus) for verdicts/findings/durations | D4 (logger sink), CC1 OTel |

**Deliverable**: JSONL logs with correlation IDs; `/metrics` exposes all observe metrics; OTel traceId auto-injected into logs

**Validation**:
- [ ] `createLogger({format: 'jsonl'})` produces valid JSONL
- [ ] Correlation IDs propagate across async boundaries
- [ ] `pnpm senars observe metrics start` serves `/metrics` with observe metrics
- [ ] OTel span context appears in log entries

---

## 🎯 Phase 1: Extensibility Core (Weeks 1.5-2.5) — Enable Third-Party & Fast Iteration

| Task | Description | Consolidation |
|------|-------------|---------------|
| **A2+A5** | Extension registry — `observe.registerCheck/Recorder/RepairGenerator/ProgramGenerator` with versioned APIs | DI modules = extensions; reuse A5 container |
| **A3** | Schema migration — versioned `ProgramConfig`/`RepairTask`/`Verdict` with up/down migrations | Single migration framework; reuse Zod schemas |
| **A4** | Capability manifest — programs declare required capabilities, runtime validates | Reuse DI container for capability resolution |

**Deliverable**: Third-party check loads without core modification; schema migration up/down works; capability validation at load time

**Validation**:
- [ ] External package registers check via `observe.registerCheck()`
- [ ] `pnpm test:contracts` includes extension contract tests
- [ ] Schema v2→v3 migration round-trips without data loss
- [ ] Program with missing capability fails fast at load

---

## 🎯 Phase 2: Inspection Sprint (Weeks 2.5-3.5) — Full Bundle Inspection & Fast Dev Loop

| Task | Description | Shared Backend |
|------|-------------|----------------|
| **D1** | Dashboard (`observe view`) — Web UI for bundle exploration | Event query engine + WebSocket push |
| **D2** | REPL (`observe repl`) — Interactive bundle query | Same query engine |
| **D5** | Bundle viz (`observe export --format mermaid|dot|html`) | Same query engine |
| **D3** | Watch mode (`observe run --watch`) — chokidar restart on config change | DI container enables hot reload |
| **D6** | ConsoleRecorder fix — PTY fallback to stdout | Unblocks live-lane recording |

**Deliverable**: Dashboard loads <2s, REPL <100ms, watch mode restarts on config change, ConsoleRecorder works without PTY

**Validation**:
- [ ] `observe view <bundle>` opens dashboard with event timeline
- [ ] `observe repl <bundle>` starts REPL with `events`, `checks`, `verdict` commands
- [ ] `observe export --format mermaid <bundle>` generates valid diagram
- [ ] `observe run --watch` restarts on `programs.json` change
- [ ] ConsoleRecorder captures output without PTY dependency

---

## 🎯 Phase 3: Gate Hardening (Weeks 3.5-4.5) — V-Gates & CI Baselines

| Task | Description | Consolidation |
|------|-------------|---------------|
| **V2** | Repair promotion gate — promoted commits pass full suite | Uses contract test suite; needs promoted fixture |
| **C1-C4** | CI workflows — matrix test, nightly observe, repair sim, dependabot | Single `.github/workflows/observe.yml` |
| **PE1+PE2 baselines** | Establish latency/throughput baselines for V3 gate | Auto-captured in nightly CI |

**Deliverable**: `pnpm vgate:promote` blocks regressing fixture; CI runs 14 programs × 5 seeds nightly; V3 baselines captured

**Validation**:
- [ ] `pnpm vgate:promote` fails on known-bad fixture
- [ ] GitHub Actions: matrix test (Linux/macOS/Windows), nightly observe, repair sim
- [ ] V3 gate has baselines for `latency_profile`, `throughput_saturation`

---

## 🎯 Phase 4: Observability & Integrity (Weeks 4.5-6) — OTel + Verifier + Audit

| Task | Description | Shared Stack |
|------|-------------|--------------|
| **CC1** | OpenTelemetry — distributed tracing for observe runs | Replaces ad-hoc logging; feeds CC2 metrics |
| **DI1-DI4** | Bundle verifier — checksums, sequence gaps, manifest immutability, governance chain | Single `BundleVerifier` class |
| **AT1-AT3** | Audit log (JSONL), parameter ledger integration, retrospection | Audit log = structured logger sink; ledger = existing `ParameterLedger` |

**Deliverable**: Full traces in Jaeger; every `readBundle` verifies integrity; audit trail queryable by task/time/author

**Validation**:
- [ ] Jaeger shows complete observe run/batch spans with attributes
- [ ] `readBundle` fails on corrupted bundle (checksum mismatch, sequence gap)
- [ ] Audit log queryable: `grep 'taskId=X' audit.log.jsonl`
- [ ] Parameter ledger shows before/after + quality delta

---

## 🎯 Phase 5: Resilience & Advanced Ops (Weeks 6-8) — Chaos + New Programs

| Task | Description | Consolidation |
|------|-------------|---------------|
| **FI1-FI4 + DG1-DG4** | Chaos program + degradation strategies — single `chaos_engineering` program | Uses PE programs for load; OTel for tracing; audit log for verification |
| **FI2+DG1** | LM failover + circuit breaker — same infrastructure | Shared `ProviderRuntime` with breaker state |
| **FI4** | NAR restart mid-scenario — resume from checkpoint | Uses DI1 manifest immutability |
| **DG4** | Safe mode — `observe run --safe` disables LM/autonomy | Reuses capability manifest (A4) |
| **NC1-NC4** | Adversarial, multi-agent, planning, concept drift programs | Same inject/check framework; reuse CC1 tracing |
| **CC3-CC4** | Alerting rules + run comparison (`observe diff`) | Alerts = PrometheusRules on CC2 metrics; diff = event query engine |

**Deliverable**: Chaos program passes; system degrades gracefully; safe mode works; 4 advanced programs run; alerting on verdict=fail/latency>p99; semantic run diff

**Validation**:
- [ ] `observe run chaos_engineering` completes with graceful degradation
- [ ] LM failover <5s; circuit breaker opens/closes correctly
- [ ] `observe run --safe` runs all hermetic programs without LM
- [ ] 4 new programs in `programs.json` execute without crash
- [ ] Prometheus alerts fire on `verdict=fail`, `latency>p99`
- [ ] `observe diff runA runB` shows semantic differences

---

## 📋 Consolidated Roadmap (8 Weeks vs 14)

```
Week 1:           Foundation Sprint (D4 + CC2)              → JSONL logs + /metrics + OTel traceId
Weeks 1.5-2.5:    Extensibility Core (A2-A4)                → Registry + migrations + capabilities
Weeks 2.5-3.5:    Inspection Sprint (D1-D6)                 → Dashboard + REPL + viz + watch + recorder
Weeks 3.5-4.5:    Gate Hardening (V2 + CI + baselines)      → Promotion gate + CI + V3 baselines
Weeks 4.5-6:      Observability & Integrity (CC1 + DI + AT) → Jaeger traces + bundle verifier + audit log
Weeks 6-8:        Resilience & Advanced Ops (FI/DG + NC/CC) → Chaos + 4 programs + alerting + diff
```

---

## 🔑 Key Consolidations (vs TODO7.md)

| Original (TODO7) | TODO8 Consolidated | Savings |
|------------------|-------------------|---------|
| Phase 0: D4, CC2 separate | Foundation Sprint (parallel) | 0.5 weeks |
| Phase 1: A2, A3, A4, D1-D6 separate | Extensibility Core + Inspection Sprint | 2.5 weeks |
| Phase 3: V2, CI, baselines separate | Gate Hardening (parallel CI) | 1 week |
| Phase 5: OPT1, OPT4, CC1 separate | Merged into Observability & Integrity | 0.5 weeks |
| Phase 6: DI, AT separate | Merged into Observability & Integrity | 0.5 weeks |
| Phase 7: FI, DG separate | Merged into Resilience | 1 week |
| Phase 8: NC, CC separate | Merged into Resilience & Advanced Ops | 1 week |
| **Total** | **8 weeks vs 14** | **6 weeks (43%)** |

---

## 🎯 Critical Path (Must Not Slip)

```
D4 (JSONL) → CC2 (/metrics) → CC1 (OTel) → V3 (perf gate) → V2 (promote gate)
                    ↓
A5 (DI) → A2 (extensions) → A3/A4 (schemas/capabilities) → D1-D6 (inspection)
                    ↓
DI1-DI4 (verifier) → AT1-AT3 (audit) → FI/DG (chaos) → NC/CC (advanced)
```

---

## 📋 Validation Checklist (Per Phase)

### Phase 0 (Foundation Sprint)
- [ ] JSONL logs with correlation IDs
- [ ] `/metrics` exposes verdicts/findings/durations
- [ ] OTel traceId auto-injected into logs

### Phase 1 (Extensibility Core)
- [ ] Third-party check loads without core modification
- [ ] Schema migration up/down works
- [ ] Capability validation at program load

### Phase 2 (Inspection Sprint)
- [ ] Dashboard loads <2s, REPL <100ms
- [ ] Bundle viz exports valid mermaid/dot/html
- [ ] Watch mode restarts on config change
- [ ] ConsoleRecorder works without PTY

### Phase 3 (Gate Hardening)
- [ ] `pnpm vgate:promote` blocks regressing fixture
- [ ] CI: matrix test, nightly observe, repair sim, dependabot
- [ ] V3 baselines captured for latency/throughput

### Phase 4 (Observability & Integrity)
- [ ] Jaeger shows complete observe traces
- [ ] Every `readBundle` verifies checksum + sequence
- [ ] Audit log queryable by task/time/author
- [ ] Parameter ledger shows before/after + quality delta

### Phase 5 (Resilience & Advanced Ops)
- [ ] Chaos program: graceful degradation, no data loss
- [ ] LM failover <5s, circuit breaker works
- [ ] Safe mode runs all hermetic programs
- [ ] 4 advanced programs run without crash
- [ ] Alerting on verdict=fail, latency>p99
- [ ] `observe diff` shows semantic differences

---

## 📝 Notes

- **Observation-first**: Every capability needs a program before implementation
- **Repair-driven**: Findings → patches → verification → promotion
- **Risk-tiered**: Low=auto, Medium=review, High=approval
- **Reproducible**: Seeds, git SHAs, bundle hashes
- **Extensible**: DI modules for checks/recorders/repair generators
- **Observable**: Metrics, traces, logs for everything — if not measured, doesn't exist
- **Batch CI work**: Nightly suite captures baselines AND runs gates AND tests promotions
- **Shared backends**: Query engine powers dashboard/REPL/viz/diff; DI container powers extensions/watch/capabilities

---

*Created: 2026-12-02 | Reconsolidated from TODO7.md 14→8 weeks | Phase 0 A1/A5 complete | Next: Foundation Sprint (D4+CC2)*