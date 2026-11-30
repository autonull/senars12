# TODO7.md — Testing, Observation & System Hardening

**Status**: Weeks 1-8 complete (O1-O8, R1-R3, P1-P9, I3-I5, L1-L4, M1-M2, S1-S2 ✅)
**Next**: Weeks 9-12 (Arch/Ext/DX, V-gates/CI/Docs) + System Hardening

---

## 🎯 Priority 9: Remaining Core Architecture (Weeks 9-10)

### Architecture Boundaries & Extensions (Arch, Ext)

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **A1** | **Package structure refactor** — enforce clean boundaries between `observe`, `nar`, `lm`, `reflex`, `autonomy` | `package.json`, `pnpm-workspace.yaml`, `tsconfig.*.json` | L | No circular deps; each package has single responsibility |
| **A2** | **Extension point registry** — `observe.registerCheck/Recorder/RepairGenerator/ProgramGenerator` with versioned APIs | `observe/src/extensions.ts` (new) | M | Third-party extensions load without core modification |
| **A3** | **Schema versioning** — migration path for `ProgramConfig`, `RepairTask`, `Verdict` across versions | `observe/src/schema.ts`, `observe/src/migration.ts` (new) | M | Old bundle directories readable after schema changes |
| **A4** | **Capability manifest integration** — observe programs declare required capabilities; runtime validates | `capability-manifest.json`, `observe/src/programs.ts` | S | Program fails fast if capability unavailable |
| **A5** | **Dependency injection container** — replace manual `deps` passing with declarative wiring | `src/di/container.ts` (new) | M | All observe commands use DI; testable with mocks |

### Developer Experience (DX)

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **D1** | **Interactive dashboard** — `observe view <runId>` (TUI + web) | `observe/src/view.ts`, `ui/` | L | Loads <2s; shows verdict, findings, repair task, event timeline |
| **D2** | **REPL for bundle inspection** — `observe repl <runId>` | `observe/src/repl.ts` (new) | M | Query events, marks, checks; tab completion |
| **D3** | **Watch mode** — `observe run --watch` re-runs on code/config changes | `observe/src/commands/run.ts`, `chokidar` | S | Sub-second restart on changes |
| **D4** | **Structured logging** — JSONL output, log levels, correlation IDs | `src/util/logger.ts`, `observe/src/logger.ts` | S | `--log-format jsonl --correlation-id` works |
| **D5** | **Bundle visualization** — `observe export <runId> --format mermaid|dot|html` | `observe/src/export.ts` | M | Generates dependency graph of events/checks/findings |
| **D6** | **ConsoleRecorder fix** — resolve "Failed to start console recording" | `observe/src/console-recorder.ts` | S | PTY spawns reliably; fallback to stdout capture |

---

## 🎯 Priority 10: Validation Gates & CI (Weeks 11-12)

### V-Gates (Verification Gates)

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **V1** | **Deterministic replay gate** — 5 seeds must replay byte-identical | `observe/src/vgates.ts` (new), `scripts/vgate-replay.ts` | L | `pnpm vgate:replay` passes on CI |
| **V2** | **Repair promotion gate** — promoted commits must pass full observe suite | `observe/src/vgates.ts`, `.github/workflows/vgate-promote.yml` | M | Auto-promoted fixtures never regress |
| **V3** | **Performance regression gate** — latency/throughput within 5% of baseline | `benchmarks/`, `scripts/vgate-perf.ts` | M | `pnpm vgate:perf` fails on >5% regression |
| **V4** | **Schema drift gate** — generated artifacts match committed schemas | `scripts/generated-artifacts.ts`, `scripts/schema-drift.ts` | S | Already implemented; verify in CI |
| **V5** | **Self-improvement audit gate** — every promoted repair has traceable lineage | `observe/src/vgates.ts`, `src/governance/artifacts.ts` | M | `pnpm vgate:audit` shows full chain |

### CI Integration

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **C1** | **GitHub Actions workflow** — matrix test (unit, integration, observe, benchmarks) | `.github/workflows/ci.yml` | M | Runs on PR; posts summary comment |
| **C2** | **Nightly observe suite** — all 14 programs, 5 seeds each, publishes dashboard | `.github/workflows/nightly.yml` | M | Artifacts uploaded; flaky test detection |
| **C3** | **Repair simulation CI** — inject known failures, verify auto-repair generates valid patches | `.github/workflows/repair-sim.yml` | L | End-to-end repair loop validated |
| **C4** | **Dependency freshness** — Renovate/Dependabot config for security + minor updates | `renovate.json`, `.github/dependabot.yml` | S | Weekly PRs; auto-merge on green CI |

### Documentation

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **DOC1** | **Architecture decision records** — ADR template + index for key decisions | `docs/adr/` | S | `pnpm docs:adr` generates index |
| **DOC2** | **Observe user guide** — programs, checks, repair loop, dashboard | `docs/observe-guide.md` | M | Covers all CLI commands with examples |
| **DOC3** | **Extension authoring guide** — how to write checks, recorders, repair generators | `docs/extensions.md` | M | Hello-world extension in <30 min |
| **DOC4** | **API reference** — TypeDoc generated from schemas | `docs/api/` | S | `pnpm docs:api` publishes to GitHub Pages |

---

## 🎯 Priority 11: System Correctness — Property-Based & Contract Testing

### Property-Based Testing (PBT)

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **PB1** | **Scenario invariants** — `runScenario` preserves: no crash, monotonic steps, event ordering | `tests/observe/pbt/scenario-invariants.ts` (new) | M | `fast-check` finds 0 counterexamples in 10k runs |
| **PB2** | **Check determinism** — same bundle + same program = same check results | `tests/observe/pbt/check-determinism.ts` (new) | S | 1000 iterations, 0 diffs |
| **PB3** | **Repair patch idempotence** — applying same patch twice = no-op | `tests/observe/pbt/repair-idempotence.ts` (new) | M | Verified for all generated patch types |
| **PB3** | **Verdict monotonicity** — fixing a finding never introduces new `fail` findings | `tests/observe/pbt/verdict-monotonicity.ts` (new) | M | Property holds across all programs |

### Contract Testing

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **CT1** | **NAR event bus contract** — `NAREventMap` shape validated at runtime | `src/types/events.ts`, `tests/contracts/nar-event-bus.ts` | M | Zod validation on every emit in test mode |
| **CT2** | **Observe program contract** — `ObserveProgram` schema validates against `ScenarioSpec` | `observe/src/programs.ts`, `tests/contracts/observe-program.ts` | S | Invalid programs rejected at load time |
| **CT3** | **Repair task contract** — `RepairTask` round-trips through JSON + governance | `observe/src/schema.ts`, `tests/contracts/repair-task.ts` | S | Governance artifact registry accepts all tasks |
| **CT4** | **LM service contract** — `ILMService` implementations conform to interface | `src/lm/interfaces.ts`, `tests/contracts/lm-service.ts` | M | All providers pass contract suite |

---

## 🎯 Priority 12: Efficiency — Performance Observation & Optimization

### Performance Observation Programs

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **PE1** | **Latency distribution program** — p50/p95/p99 latency under load | `observe/programs.json` (add `latency_profile`), `src/tools/adapters/scenario-execute.ts` | S | Generates HDR histogram |
| **PE2** | **Throughput saturation** — find max derivations/sec before budget exhaustion | `observe/programs.json` (add `throughput_saturation`) | S | Reports knee point |
| **PE3** | **Memory profile program** — concept growth, GC pressure, cache hit rates | `observe/programs.json` (add `memory_profile`) | M | Outputs flamegraph-ready data |
| **PE4** | **CPU hot path identification** — cycle breakdown by stage (admission, ranking, derivation) | `observe/programs.json` (add `cpu_profile`) | M | Integrates with `--cpu-prof` |

### Optimization Targets

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **OPT1** | **Event bus optimization** — batched emits, zero-copy for hot paths | `src/events/event-bus.ts`, `src/types/events.ts` | L | >2x throughput on `derivation:accepted` |
| **OPT2** | **Bundle I/O streaming** — avoid full bundle load for checks/verdicts | `observe/src/bundle.ts`, `observe/src/verify.ts` | M | `observe verify` memory <50MB for 10k events |
| **OPT3** | **Parallel program execution** — `observe batch --parallel N` | `observe/src/commands/batch.ts` | M | Linear speedup to CPU cores |
| **OPT4** | **Lazy LM loading** — defer provider initialization until first call | `src/lm/providers.ts`, `src/lm/lm-service.ts` | S | Startup time <500ms without LM |

---

## 🎯 Priority 13: Integrity — Data Consistency & Audit

### Data Integrity

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **DI1** | **Bundle checksum verification** — SHA256 of events/marks/frames on read | `observe/src/bundle.ts`, `observe/src/vgates.ts` | S | Corrupted bundles detected at load |
| **DI2** | **Event sequence gap detection** — verify `seq` monotonic, no gaps in replay | `src/log/replay.ts`, `observe/src/verify.ts` | S | Gaps reported as findings |
| **DI3** | **Manifest immutability** — `Manifest` hash matches `gitSha` + `runId` | `observe/src/schema.ts`, `observe/src/run/index.ts` | S | Tamper-evident bundles |
| **DI4** | **Governance artifact chain** — every repair task links to baseline + promoted commit | `src/governance/artifacts.ts`, `observe/src/promote/index.ts` | M | Full lineage queryable |

### Audit Trail

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **AT1** | **Structured audit log** — JSONL: who/what/when/why for every repair action | `observe/src/audit.ts` (new), `src/governance/artifacts.ts` | M | `observe audit --task <id>` shows full chain |
| **AT2** | **Parameter ledger integration** — every config change recorded with outcome | `src/config/parameter-ledger.ts`, `observe/src/task.ts` | M | `.parameters` shows before/after + quality delta |
| **AT3** | **Self-improvement retrospection** — periodic summary: patches applied, risk distribution, ROI | `src/bin/commands/dialogue/retrospective.ts` | S | Monthly report auto-generated |

---

## 🎯 Priority 14: Robustness — Fault Tolerance & Degradation

### Fault Injection & Chaos

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **FI1** | **Chaos observe program** — random LM failures, network partitions, OOM kills | `observe/programs.json` (add `chaos_engineering`) | L | System degrades gracefully; no data loss |
| **FI2** | **LM provider failover** — automatic switch on timeout/error budget | `src/lm/providers.ts`, `src/lm/provider-runtime.ts` | M | <5s failover; no hung requests |
| **FI3** | **Disk full handling** — bundle write failures don't crash observe | `observe/src/bundle.ts`, `observe/src/run/index.ts` | S | Graceful error + retry |
| **FI4** | **NAR restart mid-scenario** — resume from checkpoint, verify continuity | `src/nar/core.ts`, `src/tools/adapters/scenario-execute.ts` | M | `contradiction_detected_within` still accurate |

### Degradation Strategies

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **DG1** | **Circuit breaker for LM calls** — open after 5 errors, half-open probe | `src/lm/LMRule.ts`, `src/lm/provider-runtime.ts` | M | Prevents cascade failures |
| **DG2** | **Budget-aware check execution** — skip expensive checks under pressure | `observe/src/checks.ts`, `observe/src/run/index.ts` | S | `budget_storm` finding triggers degradation |
| **DG3** | **Partial bundle recovery** — read events up to corruption point | `observe/src/bundle.ts`, `src/log/replay.ts` | M | `observe replay --partial` works |
| **DG4** | **Safe mode** — `observe run --safe` disables LM, autonomy, external I/O | `observe/src/commands/run.ts`, `observe/src/programs.ts` | S | Runs hermetic programs only |

---

## 🎯 Priority 15: Advanced Observation Capabilities

### New Program Categories

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **NC1** | **Adversarial input program** — fuzzed Narsese, malformed truths, injection attempts | `observe/programs.json` (add `adversarial_input`) | M | No crash; sanitization findings |
| **NC2** | **Multi-agent interaction** — multiple NAR instances communicating | `observe/programs.json` (add `multi_agent`), `src/nar/core.ts` | L | Message passing verified |
| **NC3** | **Long-horizon planning** — goal sequences with intermediate milestones | `observe/programs.json` (add `planning_horizon`) | M | Derives sub-goals correctly |
| **NC4** | **Concept drift detection** — statistical test for belief distribution shift | `observe/programs.json` (add `concept_drift`), `src/observability/metrics/` | M | KS-test p-value reported |

### Cross-Cutting Observability

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **CC1** | **Distributed tracing** — OpenTelemetry integration for observe runs | `src/otel/`, `observe/src/run/index.ts` | M | Jaeger/Zipkin shows full trace |
| **CC2** | **Metrics endpoint** — `/metrics` for Prometheus: verdicts, findings, durations | `src/metrics/prometheus.ts`, `observe/src/run/index.ts` | S | Grafana dashboard available |
| **CC3** | **Alerting rules** — PrometheusRule for: verdict=fail, findings>threshold, latency>p99 | `monitoring/alerts.yml` | S | PagerDuty/Slack integration |
| **CC4** | **Run comparison** — `observe diff <runA> <runB>` shows semantic diff | `observe/src/commands/diff.ts` | M | Highlights behavioral changes |

---

## 📋 Execution Roadmap (Weeks 9-16+)

```
Weeks 9-10:  A1-A5, D1-D6         → Architecture boundaries, extensions, DX
Weeks 11-12: V1-V5, C1-C4, DOC1-4 → V-gates, CI, documentation
Weeks 13-14: PB1-PB4, CT1-CT4     → Property-based & contract testing
Weeks 15-16: PE1-PE4, OPT1-OPT4   → Performance observation & optimization
Weeks 17-18: DI1-DI4, AT1-AT3     → Data integrity & audit trail
Weeks 19-20: FI1-FI4, DG1-DG4     → Fault injection & degradation
Weeks 21-22: NC1-NC4, CC1-CC4     → Advanced programs & cross-cutting obs
```

---

## 🔬 Validation Checklist (Extended)

### Correctness
- [ ] All 14+ programs run without crash (5 seeds each)
- [ ] Property-based tests pass (10k iterations each)
- [ ] Contract tests pass for all interfaces
- [ ] Deterministic replay verified (byte-identical)
- [ ] Repair promotion never regresses

### Efficiency
- [ ] Dashboard loads <2s (10k events)
- [ ] REPL responds <100ms
- [ ] Batch parallel speedup >3x on 4 cores
- [ ] Memory <500MB for full suite
- [ ] Performance gate catches >5% regression

### Integrity
- [ ] Bundle checksums verified on every read
- [ ] Governance artifact chain complete for all repairs
- [ ] Parameter ledger shows before/after for every config change
- [ ] Audit log queryable by task, time, author

### Robustness
- [ ] Chaos program: system degrades gracefully
- [ ] LM failover <5s, zero data loss
- [ ] Safe mode runs all hermetic programs
- [ ] Partial bundle recovery works

---

## 📝 Notes

- **Observation-first**: Every new capability needs an observe program before implementation
- **Repair-driven**: Findings → patches → verification → promotion is the core loop
- **Risk-tiered**: Low=auto, Medium=review, High=approval — never bypass
- **Reproducible**: Seeds, git SHAs, bundle hashes — everything traceable
- **Extensible**: Third-party checks/recorders/repair generators without core changes
- **Observable**: If it's not measured, it doesn't exist — metrics, traces, logs for everything

---

*Last updated: 2026-11-29 | Next: TODO8.md for production hardening, multi-tenancy, federation*