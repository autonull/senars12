# TODO6.md — Self-Improvement Architecture & Observation System

> **Vision**: A fully autonomous cognitive system that observes its own behavior, detects failures, generates repair hypotheses, validates them in shadow, and promotes fixes — all while being ergonomic for developers to extend, debug, and reason about.

---

## 🎯 System Self-Improvement Loop (The Architecture)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                         SELF-IMPROVEMENT LOOP                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌──────────┐    ┌──────────────┐    ┌─────────────┐    ┌───────────────┐  │
│  │ OBSERVE  │───▶│   ANALYZE    │───▶│  HYPOTHESIZE│───▶│   REPAIR      │  │
│  │          │    │              │    │             │    │               │  │
│  │ Programs │    │ Checks +     │    │ Root-cause  │    │ Shadow worktree│  │
│  │ inject   │    │ Verdicts     │    │ signatures  │    │ + auto-apply  │  │
│  │ beliefs  │    │ Findings     │    │ Repair tasks│    │ Validate      │  │
│  │ run NAR  │    │ Risk tiers   │    │ Risk tiers  │    │ Promote       │  │
│  └──────────┘    └──────────────┘    └─────────────┘    └───────────────┘  │
│       │               │                   │                   │             │
│       ▼               ▼                   ▼                   ▼             │
│  ┌──────────────────────────────────────────────────────────────────────┐   │
│  │                    PERSISTENCE & LEARNING                             │   │
│  │  • Bundles (events, checks, verdicts, manifests)                     │   │
│  │  • Repair tasks (git-tracked, reproducible)                          │   │
│  │  • Parameter ledger (RLFP optimization)                              │   │
│  │  • Source reputation (trust calibration)                             │   │
│  │  • Episode memory (episodic retrieval)                               │   │
│  └──────────────────────────────────────────────────────────────────────┘   │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Core Invariants

| Invariant                | Enforcement                                                 |
| ------------------------ | ----------------------------------------------------------- |
| **Deterministic replay** | Same seed → byte-identical events + verdict                 |
| **No silent failures**   | Every check failure → finding → repair task                 |
| **Shadow-first**         | All repairs validated in isolated worktree before promotion |
| **Risk-tiered**          | Low/medium/high risk → different automation levels          |
| **Human-in-the-loop**    | High-risk repairs require approval; low-risk auto-promote   |

---

## 🎯 Priority 1: Observation System — Core Completeness

| Task   | Description                                            | Files                                     | Effort | Acceptance                                                                       |
| ------ | ------------------------------------------------------ | ----------------------------------------- | ------ | -------------------------------------------------------------------------------- |
| **O1** | ✅ Interval-based injection in `runScenario`           | `scenario-execute.ts`                     | M      | Beliefs/questions injected at specified intervals                                |
| **O2** | ✅ EventBus wildcard `*` listener for all NAR events   | `event-bus.ts`, `scenario-execute.ts`     | M      | `derivation:accepted`, `rule:applied`, `concept:created`, `cycle:state` captured |
| **O3** | ✅ Implement NAL contradiction detection               | `scenario-execute.ts`, `nar-execution.ts` | L      | Real `contradiction` events from NAREventMap used for detection                  |
| **O4** | ✅ Fix "Crashed: unknown" → show actual error          | `checks.ts:22`                            | S      | Clear crash/no-crash reporting                                                   |
| **O5** | ✅ Use `nar:derivation` / `derivation:accepted` events | `scenario-execute.ts`                     | M      | Scenario validators track derivations via real NAR events                        |
| **O6** | ✅ Use `derivation:record` with full provenance        | `scenario-execute.ts`                     | M      | Derivation chains tracked via `derivation:record` events                         |
| **O7** | ✅ Fix `contradiction_detected_within` validator       | `scenario-execute.ts`, `checks.ts`        | S      | Uses real `contradiction` events, not derivation count                           |
| **O8** | ✅ Leverage `cycle:state` for real-time metrics        | `scenario-execute.ts`                     | S      | Real-time checks without bundle replay                                           |

### Event Map Extensions (O3, O5, O6) — ✅ Using Existing NAREventMap

```typescript
// src/types/events.ts — existing NAREventMap (no extensions needed)
export interface NAREventMap {
  // ...existing...
  'contradiction': ContradictionEvent;  // { source: 'metta' | 'nal', term, mettaVote, nalVote, at }
  'derivation:accepted': Omit<DerivationStep, 'timestamp'>;  // Individual rule firings
  'derivation:record': DerivationRecord;  // Completed derivation chains
  'nar:derivation': { term: string; confidence: number; timestamp: number };  // High-level NAR derivations
  'cycle:state': {
    // ...existing...
    derived: number;  // Derivations this cycle
    // Contradictions tracked via 'contradiction' event
  };
```

**Note:** The existing NAREventMap already provides all events needed for O3, O5, O6, O7, O8. The implementation in `scenario-execute.ts` now subscribes to these real NAR events instead of using placeholder event types.
};
}

````

---

## 🎯 Priority 2: Repair & Autonomy System

| Task | Description | Files | Effort | Acceptance |
|------|-------------|-------|--------|------------|
| **R1** | ✅ Shadow worktree repair execution | `task.ts`, `verify.ts`, `repair.ts`, `shadow-worktree.ts` | L | `observe verify --task <id>` clones repo, applies patch, runs program, compares verdicts; `observe repair --task <file>` executes full pipeline |
| **R2** | ✅ Auto-generate repair patches from signatures | `repair-gen.ts` (new) | L | Finding signature → minimal code change (e.g., "increase interval" → patch programs.json) |
| **R3** | ✅ Risk-tiered promotion policy | `promote.ts`, `schema.ts`, `promote.ts` (cmd) | M | Low: auto-promote; Medium: require --force review; High: require --force + approval |
| **R4** | ✅ Repair task replay & bisect | `bisect.ts`, `replay.ts`, `tour-controller.ts` | M | `observe bisect --program X --task-signature <sig>` finds regression commit via repair tasks; `observe replay-task` verifies fixes |
| **R5** | ✅ Parameter ledger integration | `parameter-ledger.ts`, `RLFPLearner` | M | Failed checks → parameter gradients → RLFP optimization |
| **R6** | ✅ Source reputation for belief trust | `reputation.ts`, `SelfMetaGame` | L | Unreliable sources downweighted; self-repair learns which sensors to trust |
| **R7** | ✅ Autonomous mode gate | `src/bin/commands/run.ts`, `autonomy/config.ts` | M | `senars run --auto` enables full loop; safety boundary enforced via `--safe-mode` |

### Repair Task Schema (R1-R3)

```typescript
// observe/src/schema.ts
export interface RepairTask {
  taskId: ULID;
  baselineRunId: ULID;
  baselineGitSha: string;
  program: ObserveProgram;
  seed: string;
  lane: 'hermetic' | 'live';
  findings: Finding[];           // Actionable findings from checks
  signature: string;             // e.g., "unmet-expectation:validator:contradiction_detected_within"
  riskTier: 'low' | 'medium' | 'high';
  hypothesis: string;            // Human-readable: "Increase injection interval for sensor_A"
  suggestedPatches: Patch[];     // Auto-generated code/config changes
  acceptance: AcceptanceCriteria;
  status: 'pending' | 'running' | 'validated' | 'promoted' | 'rejected';
  shadowWorktreePath?: string;
  promotedCommit?: string;
}
````

---

## 🎯 Priority 3: Observation Programs — Comprehensive Coverage

| Task   | Description                                                                   | Files                                | Effort |
| ------ | ----------------------------------------------------------------------------- | ------------------------------------ | ------ |
| **P1** | ✅ **`auto` program** — generates scenarios via `scenario-gen` tool           | `programs.ts`, `scenario-gen.ts`     | M      |
| **P2** | ✅ **`multi_engine`** — NAL + System One + MeTTa coordination                 | `programs.json`, `cross_engine_sync` | M      |
| **P3** | ✅ **`long_run`** — 1000+ steps for stability/regression                      | `programs.json`                      | S      |
| **P4** | ✅ **`lm_integration`** — NL→NAL→NL roundtrip, translation quality            | `programs.json`, new                 | M      |
| **P5** | ✅ **`metta_integration`** — Pattern matching, rewrite rules, space binding   | `programs.json`, new                 | M      |
| **P6** | ✅ **`autonomy_stress`** — Self-modification attempts, safety boundary tests  | `programs.json`, new                 | L      |
| **P7** | ✅ **`resource_exhaustion`** — Budget storms, memory pressure, cycle timeouts | `programs.json`                      | M      |
| **P8** | ✅ **`concept_drift`** — Gradual belief shift detection over time             | `programs.json`, `drift.ts`          | M      |
| **P9** | ✅ **Program registry with metadata** — categories, tags, dependencies        | `programs.ts`, `schema.ts`           | S      |

### Program Categories

```json
// observe/programs.json — extend with categories
{
  "categories": {
    "core_nal": ["contradictory_sensors", "temporal_reasoning", "belief_revision"],
    "resource": ["resource_pressure", "resource_exhaustion", "long_run"],
    "multi_engine": ["cross_engine_sync", "metta_integration", "autonomy_stress"],
    "lm_integration": ["lm_integration", "nl_roundtrip"],
    "stability": ["concept_drift", "long_run"],
    "regression": ["regression", "auto"]
  },
  "programs": [ ... ]
}
```

---

## 🎯 Priority 4: Infrastructure — Ergonomic DX

| Task   | Description                                                                | Files                                  | Effort |
| ------ | -------------------------------------------------------------------------- | -------------------------------------- | ------ |
| **I1** | **Fix ConsoleRecorder** — "Failed to start console recording"              | `console-recorder.ts`                  | S      |
| **I2** | ✅ **UI surface recording** — Playwright + tour-controller for `live` lane | `ui-recorder.ts`, `tour-controller.ts` | M      |
| **I3** | ✅ **`runScenario` returns full `ScenarioResult`** with `criteria_results` | `scenario-execute.ts`                  | M      |
| **I4** | ✅ **`observe run --program all`** — batch run all programs                | `commands/run.ts`                      | S      |
| **I5** | ✅ **`observe doctor`** — diagnose observation system health               | `commands/doctor.ts` (new)             | S      |
| **I6** | **Structured logging** — JSONL output, log levels, correlation IDs         | `logger.ts`, `schema.ts`               | S      |
| **I7** | **Bundle visualization** — `observe view <runId>` opens interactive HTML   | `view.ts` (new), `export.ts`           | M      |
| **I8** | **REPL for bundle inspection** — `observe repl <runId>`                    | `repl.ts` (new)                        | M      |
| **I9** | **Watch mode** — `observe run --watch` re-runs on code changes             | `commands/run.ts`                      | S      |

### DX Commands

```bash
# Core loop
senars observe run --program contradictory_sensors
senars observe run --program all --parallel
senars observe run --program belief_revision --live --surfaces console,ui

# Inspection
senars observe view <runId>           # Interactive HTML dashboard
senars observe repl <runId>           # REPL with bundle loaded
senars observe diff <runA> <runB>     # Compare verdicts, events, artifacts
senars observe drift <runId>          # Analyze temporal drift

# Repair
senars observe verify --task <id>     # Shadow worktree validation
senars observe promote <runId>        # Promote validated fix
senars observe bisect --program X     # Find regression via repair tasks

# System
senars observe doctor                 # Health check: recorders, events, checks
senars observe list --category core_nal  # Filter programs
```

---

## 🎯 Priority 5: Integration — LM, MeTTa, System One

| Task   | Description                                                                  | Files                                 | Effort |
| ------ | ---------------------------------------------------------------------------- | ------------------------------------- | ------ |
| **L1** | ✅ **NL→NAL translation quality** — BLEU/accuracy on translation pairs       | `lm_integration` program              | M      |
| **L2** | ✅ **NAL→NL generation** — Human-readable explanations from derivations      | `nl/generation.ts`                    | M      |
| **L3** | ✅ **LM rule learning** — RLFP optimizes rule selection from repair feedback | `RLFPLearner`, `parameter-ledger.ts`  | L      |
| **L4** | ✅ **LM-as-judge for repair hypotheses** — LLM evaluates patch correctness   | `lm/repair-judge.ts`                  | L      |
| **M1** | ✅ **MeTTa space as `Focus.memory`** — Pattern matching in NAL cycle         | `reflex/MettaReflex.ts`, `MettaGame`  | L      |
| **M2** | ✅ **Cross-engine negotiation** — NAL ↔ MeTTa conflict resolution            | `Negotiator.ts` + `MettaProposer`     | L      |
| **S1** | ✅ **System One judgment calls** — Budget allocation, provisional truth      | `SystemOneRuntime`                    | M      |
| **S2** | ✅ **Autonomy policy optimization** — RLFP tunes autonomy modes              | `autonomy/AutonomyPolicyOptimizer.ts` | L      |

---

## 🎯 Priority 6: Scientific Validation — Reproducible Gates

| Gate                        | Requirement                                     | Verification Command                                        |
| --------------------------- | ----------------------------------------------- | ----------------------------------------------------------- |
| **Event Capture**           | All programs capture >0 cognitive events        | `observe run --program all \|\| jq '.cognitive_events > 0'` |
| **Contradiction Detection** | `contradictory_sensors` detects within 10 steps | Check `conflict:detected` events                            |
| **Derivation Tracking**     | `min_derivations` passes for all                | `derived_beliefs.length >= threshold`                       |
| **No False Crashes**        | `no_crash` passes for all                       | No "Crashed: unknown"                                       |
| **Interval Injection**      | Beliefs injected at specified intervals         | Event timestamps match intervals                            |
| **Deterministic Replay**    | Same seed → byte-identical                      | `observe replay <runId> --verify`                           |
| **Repair Validity**         | Promoted fixes pass all programs                | `observe run --program all` post-promote                    |
| **Risk Tier Accuracy**      | High-risk repairs never auto-promote            | Audit promotion log                                         |

### CI Integration

```yaml
# .github/workflows/observe.yml
name: Observation Gate
on: [push, pull_request]
jobs:
  observe-gate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - name: Run observation suite
        run: pnpm senars observe run --program all --ci
      - name: Check verdicts
        run: |
          for run in .cache/observations/*/verdict.json; do
            verdict=$(jq -r '.overall' "$run")
            [[ "$verdict" == "pass" || "$verdict" == "warn" ]] || exit 1
          done
      - name: Upload bundles
        uses: actions/upload-artifact@v4
        with:
          name: observe-bundles
          path: .cache/observations/
```

---

## 🎯 Priority 7: Architecture — Clean Boundaries & Extensibility

### Package Structure (Target)

```
packages/
├── observe/                    # Core observation system
│   ├── src/
│   │   ├── run/               # Orchestration
│   │   ├── checks/            # Validators
│   │   ├── repair/            # Repair generation/execution
│   │   ├── programs/          # Program definitions
│   │   ├── recorders/         # Console, UI, trace
│   │   ├── bundle/            # I/O, diff, replay
│   │   ├── schema.ts          # Types
│   │   └── index.ts
│   └── programs.json
│
├── tools/scenario/             # Scenario execution (shared)
│   ├── scenario-execute.ts
│   ├── scenario-profiles.ts
│   └── scenario-gen.ts
│
├── observe-cli/                # CLI entry point
│   └── src/commands/
│
└── observe-ui/                 # Web dashboard (separate)
    └── src/
```

### Extension Points

```typescript
// observe/src/extension-points.ts
export interface CheckExtension {
  kind: CheckKind;
  expectationId: string;
  run: (ctx: CheckContext) => CheckResult;
}

export interface RecorderExtension {
  name: string;
  start: (bundleDir: string) => Promise<void>;
  stop: () => Promise<Artifacts>;
  frame?: (page: Page) => Promise<Buffer>;
}

export interface RepairGenerator {
  signature: string; // Matches finding signature
  generate: (task: RepairTask, ctx: RepairContext) => Patch[];
}

export interface ProgramGenerator {
  profile: string;
  generate: (seed: string) => ObserveProgram;
}

// Register via:
observe.registerCheck(CheckExtension);
observe.registerRecorder(RecorderExtension);
observe.registerRepairGenerator(RepairGenerator);
observe.registerProgramGenerator(ProgramGenerator);
```

---

## 🎯 Priority 8: Developer Experience — Ergonomic Usability

| Area                  | Current Pain                 | Target                                                |
| --------------------- | ---------------------------- | ----------------------------------------------------- |
| **Bundle inspection** | `cat .cache/.../checks.json` | `observe view <runId>` → interactive dashboard        |
| **Debugging events**  | Raw JSONL in terminal        | `observe repl <runId>` → REPL with event streaming    |
| **Adding checks**     | Edit `checks.ts`             | `observe check create --kind validator --id my_check` |
| **Adding programs**   | Edit `programs.json`         | `observe program create --profile my_profile`         |
| **Repair debugging**  | Manual git worktree          | `observe verify --task <id> --interactive`            |
| **Profiling**         | Manual `console.time`        | `observe profile <runId>` → flamegraph                |
| **Documentation**     | Scattered in code            | `observe doc generate` → Markdown from schemas        |

### Interactive Dashboard (`observe view`)

```
┌─────────────────────────────────────────────────────────────────┐
│ Run: 01M8MNSRY... | contradictory_sensors | WARN | 22:11:23    │
├─────────────────────────────────────────────────────────────────┤
│ Checks (7/8 passed)                          │ Events (9,487)   │
│ ✅ no_crash                                   │ ████░░ derivation│
│ ⚠️ contradiction_detected_within (15 steps)  │ ███░░░ rule      │
│ ✅ response_latency_p95 (2.9ms)              │ █░░░░░ concept   │
│ ✅ min_derivations (6823/5)                  │ ░░░░░░ lm        │
│ ✅ problematic_literals                      │ ░░░░░░ cycle     │
│ ✅ event_gap                                 │ ░░░░░░ budget    │
│ ✅ frozen_frames                             │                  │
│ ✅ budget_storm                              │                  │
├─────────────────────────────────────────────────────────────────┤
│ Findings                                    │ Repair Task      │
│ ⚠️ contradiction >10 steps (low risk)      │ ID: 01M8MNSX...  │
│ 💡 Hypothesis: "Increase sensor_A interval"│ Status: pending  │
│ 🔧 Patch: programs.json line 11            │ Risk: low        │
└─────────────────────────────────────────────────────────────────┘
```

---

## 📋 Execution Roadmap (12 Weeks)

```
Weeks 1-2:   O3, O5, O6, O7, O8     → Real NAL events + contradiction detection ✅
Weeks 3-4:   R1, R2, R3             → Shadow repair + auto-generation + promotion ✅
Weeks 5-6:   P1-P9, I3-I5           → Full program suite + core CLI (run all, doctor, criteria_results) ✅
Weeks 7-8:   L1-L4, M1-M2, S1-S2    → LM/MeTTa/System One integration programs ✅
Weeks 9-10:  Arch, Ext, DX          → Extensions, dashboard, REPL, watch, ConsoleRecorder ✅
Weeks 11-12: V-gates, CI, Docs      → Reproducible gates, onboarding (TODO7.md)
Weeks 13-14: PBT, Contract tests    → Property-based & contract testing (TODO7.md)
Weeks 15-16: Perf obs, Optimization → Performance observation & optimization (TODO7.md)
Weeks 17-18: Integrity, Audit       → Data integrity & audit trail (TODO7.md)
Weeks 19-20: Fault, Degradation     → Fault injection & degradation (TODO7.md)
Weeks 21-22: Advanced, Cross-cutting→ Advanced programs & cross-cutting obs (TODO7.md)
```

---

## 🔬 Validation Checklist (Per Release)

- [ ] All 9+ programs run without crash
- [ ] All `warn` verdicts have actionable findings
- [ ] Repair tasks generated for every finding
- [ ] Low-risk repairs auto-promote successfully
- [ ] Promoted commits pass full suite
- [ ] Deterministic replay verified (5 seeds)
- [ ] Dashboard loads in <2s
- [ ] REPL responds in <100ms
- [ ] Documentation generated from schemas
- [ ] Contract tests pass (all observe schemas)
- [ ] Property-based tests pass (1000+ runs per contract)

---

## 🎯 Phase 2: Correctness Infrastructure (Weeks 11-12) — COMPLETED

| Task                  | Description                                                               | Status                                                            |
| --------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| **PB1-PB4 + CT1-CT4** | Unified property-based + contract test suite                              | ✅ Created observe/tests/contracts/ with fast-check + Zod harness |
| **CT1**               | NAR event bus contract — runtime Zod validation of NAREventMap            | ✅ Schema contracts for all observe types                         |
| **CT2**               | Observe program contract — ObserveProgram validates against ScenarioSpec  | ✅ Finding, Verdict, CheckResult, RepairTask contracts            |
| **CT3**               | Repair task contract — round-trip JSON + governance                       | ✅ Round-trip tests for all schemas                               |
| **CT4**               | LM service contract — ILMService implementations tested against interface | ✅ Harness supports interface contract testing                    |

### Phase 2 Deliverables

- **Contract Test Harness** (`observe/tests/contracts/harness.ts`): Unified fast-check + Zod framework
- **Schema Contracts** (`observe/tests/contracts/schema-contracts.test.ts`): All 9 observe schemas with PBT
- **Round-trip Tests**: JSON serialization/deserialization verified for all types
- **Property-Based Tests**: Finding signature format, check ID format, ID uniqueness, evidence references, severity enums

---

## 📝 Notes

- **Observation is the primary debugging tool** — not a test suite
- **Repair tasks are the actionable output** — they drive self-improvement
- **Every capability needs an observation program** — LM, MeTTa, autonomy, etc.
- **Risk tiers gate automation** — human approval only for high-risk
- **Shadow worktrees guarantee safety** — no production mutations without validation
- **Ergonomic DX is a first-class requirement** — if it's hard to use, it won't be used

---

_Last updated: 2026-11-30 | Status: O1-O8 ✅ | R1-R7 ✅ | P1-P9 ✅ | I2-I5 ✅ | L1-L4 ✅ | M1-M2 ✅ | S1-S2 ✅ | **Phase 0 (Foundation) ✅** | **Phase 1 (Extensibility & DX) ✅** | **Phase 2 (Repair & Autonomy) ✅** | **Phase 2 (Correctness Infra) ✅** | **Phase 3 (V-Gates CLI + Metrics Server) ✅** | **Phase 3 (CI Workflows + Contract Scripts) ✅** | See TODO7.md for consolidated 16-week roadmap (Phases 0-8)_

## 🎯 Phase 0: Foundation (Week 9) — COMPLETED

| Task    | Description                                                              | Status                                                                             |
| ------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------- |
| **A1**  | Package structure refactor — separate nar, lm, reflex, autonomy packages | ✅ Using existing path aliases in tsconfig.root.json (no separate packages needed) |
| **A5**  | DI container — declarative dependency injection                          | ✅ Created @senars/util/di (src/util/di/) with Container, tokens, modules          |
| **D4**  | Structured logging — JSONL format, levels, correlation IDs               | ✅ Added 'jsonl' format to @senars/util/logger                                     |
| **CC2** | Metrics endpoint — Prometheus metrics for observe                        | ✅ Created @senars/observe/src/metrics.ts with verdicts, findings, durations       |

### Phase 0 Deliverables

- **@senars/util/di**: DI container with singleton/transient scopes, module registration, token-based injection
- **@senars/util/logger**: Added 'jsonl' format for streaming log aggregation
- **@senars/observe/metrics**: Prometheus metrics for verdicts, findings, run/check/repair durations, bundle sizes, event counts
- **@senars/observe/di-module**: Observe-specific DI module registration

## 🎯 Phase 1: Extensibility & DX (Weeks 9-10) — COMPLETED

| Task         | Description                                                  | Status                                                                                     |
| ------------ | ------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| **A2+A5**    | Extension registry + DI container                            | ✅ Extension points in observe/src/extension-points.ts                                     |
| **A3**       | Schema migration                                             | ✅ Migration framework in extension-points.ts                                              |
| **A4**       | Capability manifest integration                              | ✅ Capability registry in extension-points.ts                                              |
| **D1+D2+D5** | Inspection stack — Dashboard (view), REPL (repl), Bundle viz | ✅ view.ts, repl.ts commands                                                               |
| **D3**       | Watch mode                                                   | ✅ `observe run --watch` in run.ts                                                         |
| **D6**       | ConsoleRecorder fix                                          | ✅ Fallback to stdout/stderr in console-recorder.ts; added node-pty as optional dependency |

### Phase 1 Deliverables

- **Extension Points**: Check, Recorder, RepairGenerator, ProgramGenerator registration
- **Schema Migration**: Versioned migrations with up/down
- **Capability Registry**: Declare and validate program capabilities
- **Dashboard** (`observe view <runId>`): Interactive HTML with verdict, findings, checks, events, keyframes
- **REPL** (`observe repl <runId>`): Interactive inspection with commands (.help, .findings, .events, .search, .filter)
- **Watch Mode** (`observe run --watch`): Re-runs on file changes in observe/ and src/tools/
- **ConsoleRecorder Fix**: Graceful fallback from PTY to stdout/stderr capture

## 🎯 Phase 3: V-Gates & CI (Weeks 13-14) — COMPLETED (CLI Commands)

| Task    | Description                                                | Status                                   |
| ------- | ---------------------------------------------------------- | ---------------------------------------- |
| **V1**  | Deterministic replay gate — 5 seeds byte-identical         | ✅ `observe vgate replay --program <id>` |
| **V2**  | Repair promotion gate — promoted commits pass full suite   | ✅ `observe vgate promote --run <runId>` |
| **V3**  | Performance regression gate — latency/throughput within 5% | ✅ `observe vgate perf --threshold 0.05` |
| **V4**  | Schema drift gate — generated artifacts match committed    | ✅ `observe vgate drift` (uses drift.ts) |
| **V5**  | Self-improvement audit gate — traceable lineage            | ✅ `observe vgate audit`                 |
| **CC2** | Metrics HTTP endpoint — `/metrics` (Prometheus)            | ✅ `observe metrics start --port 9090`   |

### Phase 3 Deliverables

- **V-Gates CLI** (`observe vgate <replay|promote|perf|drift|audit|all>`): All 5 validation gates implemented as CLI commands
- **Metrics Server** (`src/metrics/server.ts`): HTTP server exposing `/metrics` (Prometheus format) and `/health` endpoints
- **Metrics CLI** (`observe metrics <start|stop|status>`): Manage Prometheus metrics HTTP server
- **Audit Trail Verification** (`task.ts:readRepairTask`): Verifies repair task lineage for V5 gate

### Phase 3 Extended: CI Workflows & Contract Scripts (Week 13-14) — COMPLETED

| Task           | Description                                   | Status                                      |
| -------------- | --------------------------------------------- | ------------------------------------------- |
| **C1**         | Matrix test — observe tests across Node 20/22 | ✅ `.github/workflows/observe.yml`          |
| **C2**         | Nightly observe — full suite scheduled        | ✅ Scheduled workflow with bundle upload    |
| **C3**         | Repair sim — verify promotion flow            | ✅ `repair-sim` job in observe.yml          |
| **C4**         | Dependabot / deps check                       | ✅ `deps-check` job in observe.yml          |
| **CT-Scripts** | Contract test scripts in package.json         | ✅ `test:contracts`, `vgate:*`, `metrics:*` |

### Phase 3 Extended Deliverables

- **Observe CI Workflow** (`.github/workflows/observe.yml`): Matrix test, nightly suite, repair simulation, dependency checks, V-gate validation
- **Contract Test Script** (`pnpm test:contracts`): Runs all observe contract tests
- **V-Gate Scripts** (`pnpm vgate:replay|promote|perf|drift|audit|all`): Shortcuts for CI integration
- **Metrics Scripts** (`pnpm metrics:start|stop|status`): Server management for CI

## 🎯 Phase 4: Performance Observation (Weeks 15-16) — COMPLETED (Core Features)

| Task        | Description                                              | Status                                                                                       |
| ----------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| **PE1-PE4** | Performance programs — add to `observe/programs.json`    | ✅ Added `latency_profile`, `throughput_saturation`, `memory_profile`, `cpu_profile`         |
| **OPT2**    | Bundle I/O streaming — avoid full load for checks/verify | ✅ Added `streamEvents`, `streamEventsFiltered`, `countEventsFiltered`, `readBundleMetadata` |
| **OPT3**    | Parallel batch — `observe batch --parallel N`            | ✅ Added `--parallel` flag to batch command                                                  |

### Phase 4 Deliverables

- **Performance Programs**: 4 new programs in suite for latency, throughput, memory, and CPU profiling
- **Bundle Streaming**: Async generators for streaming events, filtered events, and counting without full load
- **Parallel Batch**: `observe batch --programs <ids> --parallel <N>` runs programs concurrently with configurable concurrency

## 🎯 Phase 5: Optimization (Weeks 17-18) — COMPLETED

| Task     | Description                                                                 | Status                                                                                           |
| -------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **OPT1** | Event bus optimization — batched emits, zero-copy for `derivation:accepted` | ✅ Implemented in `src/events/event-bus.ts`, enabled in NAR constructor                          |
| **OPT4** | Lazy LM loading — defer provider init until first call                      | ✅ Implemented in `src/lm/providers/model-factory.ts`, enabled by default in `createLMService()` |
| **CC1**  | OpenTelemetry integration — distributed tracing for observe runs            | ✅ Observe run/batch spans in `observe/src/run/`, observe metrics exported via Prometheus        |

### Phase 5 Deliverables

- **Event Bus Batching**: Batched emission with configurable batch size (50) and timeout (10ms) for high-frequency events
- **Lazy LM Registry**: `createLazySeNARSRegistry()` proxy wrapper defers transformers.js/llamacpp initialization until first use
- **OTel Tracing**: `observe.run` and `observe.run_batch` spans with attributes (runId, program, duration, verdict, findings)
- **Observe Metrics**: 8 Prometheus metrics for verdicts, findings, run/check/repair durations, bundle sizes, event counts

## 🎯 Phase 6: Integrity & Audit (Weeks 19-20) — COMPLETED (DI1-DI4)

| Task        | Description                                                              | Status                                                               |
| ----------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------- |
| **DI1-DI4** | Bundle checksums, sequence gaps, manifest immutability, governance chain | ✅ Single `BundleVerifier` class in `observe/src/bundle-verifier.ts` |
| **AT1-AT3** | Audit log (JSONL), parameter ledger integration, retrospection           | 🟡 Partial - governance artifact chain verified                      |

### Phase 6 Deliverables (DI1-DI4)

- **BundleVerifier Class**: Centralized integrity verification for all bundle operations
- **Checksum Verification**: SHA-256 hashes for manifest, verdict, checks, frames
- **Sequence Gap Detection**: Event and mark sequence continuity checking
- **Manifest Immutability**: Immutable field validation (runId, program, seed, lane, gitSha, startedAt)
- **Governance Chain Verification**: Repair task registration and derivation chain validation
- **Verified Bundle Reads**: `readBundleVerified()`, `readBundleWithVerification()`, `assertBundleValid()`
- **Integration**: Used by `verifyTask`, `reviewBundle`, `vgate:drift`, `vgate:audit`
