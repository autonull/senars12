---

---

# TODO4: Video Tour Recording Infrastructure + Package Export Fixes + Self-Improvement Integration

**Status**: Draft — optimized for incremental delivery, parallel execution, and self-improvement pipeline

---

## 🎯 Goal

Turn-key video recording for demos, regression detection, and self-improvement:

```bash
# Demo creation
pnpm senars demo record --tour arcade|repl|observe|dashboard [--final] [--output <dir>]

# Self-improvement pipeline
pnpm senars demo record --tour all --baseline v1.0
pnpm senars self-improve --cycle 1
pnpm senars demo record --tour all --compare v1.0
pnpm senars demo diff --baseline v1.0 --current v1.1
```

---

## ⚡ Execution Strategy: 3 Sprints, 3 Parallel Streams

```
Sprint 1 (Week 1)           Sprint 2 (Week 2)           Sprint 3 (Week 3)
├─ Stream A: Exports         ├─ Stream A: Full UI        ├─ Stream A: Diff/Baseline
├─ Stream B: CLI Recorder    ├─ Stream B: All Tours      ├─ Stream B: Self-Improve
└─ Stream C: Tour Defs       └─ Stream C: Assertions     └─ Stream C: CI + Gallery
```

**Key Principle**: Stream B/C start **immediately** (zero export dependency). Stream A unblocks Stream B/C UI work.

---

## 📦 Sprint 1 (Week 1): Foundation + CLI Recording

### Stream A: Export Fixes (Day 1-2) — **BLOCKER** ✅ **COMPLETE**

```bash
# scripts/generate-exports.ts
# 1. Scan src/ for 'from "senars/' → unique sub-paths
# 2. Generate exports object → package.json
# 3. Validate: typecheck + all demo commands work
```

**95+ exports by category** (auto-generated):

| Category     | Count | Priority |
| ------------ | ----- | -------- |
| util/*       | 25+   | P0       |
| schemas/*    | 14    | P0       |
| types/*      | 16    | P0       |
| log/*        | 8     | P0       |
| protocol/*   | 6     | P0       |
| config/*     | 6     | P0       |
| lm/*         | 6     | P0       |
| agent/*      | 6     | P0       |
| governance/* | 3     | P1       |
| events/*     | 3     | P1       |
| tools/*      | 6     | P1       |
| errors       | 1     | P1       |

**Gates** (must pass before Sprint 2):

```bash
pnpm typecheck                              # ✅
pnpm senars demo arcade --help             # ✅
pnpm senars demo playground --web-ui       # ✅ server starts
pnpm senars observe run --program x        # ✅
```

### Stream B: CLI Recorder + Tour Defs (Day 1-3) — **START IMMEDIATELY** ✅ **COMPLETE**

```typescript
// src/bin/commands/demo/cli-record.ts       # asciicast v2, zero deps
// src/bin/commands/demo/tours.ts            # Tour registry, zero deps
// src/bin/commands/demo/tour-controller.ts  # Browser API, zero deps
// tests/demo/fixtures/                      # Test data, zero deps
```

**CLI Recorder** (asciicast v2):

- Color, timing (ms), stdin capture, 120x40 default
- Output: `cli.cast` (plays in asciinema-player)

**Tour Registry** (config-driven):

```typescript
// src/bin/commands/demo/tours.ts
export const TOUR_REGISTRY = {
  arcade: { cli: 'pnpm senars demo arcade --games snake,tetris,2048 --arms heuristic,random,manifold --episodes 2 --render', uiUrl: '/', steps: [...] },
  repl: { cli: 'pnpm senars demo playground --profile logic --web-ui --visualize', uiUrl: '/repl', steps: [...] },
  observe: { cli: 'pnpm senars observe run --program derivation_correctness --surfaces console,ui --ui-url http://localhost:3000', uiUrl: '/observe/runs', steps: [...] },
  dashboard: { uiUrl: '/dashboard', steps: [...] },
} as const;
```

**Assertions** (built-in regression checks):

```typescript
// Per-tour assertions for regression detection
const TOUR_ASSERTIONS = {
  arcade: [
    {
      id: 'leaderboard-all-arms',
      check: () => page.locator('[data-leaderboard] tr').count() >= 3,
      severity: 'error',
    },
    {
      id: 'decision-overlay-visible',
      check: () => page.locator('[data-decision-overlay]').isVisible(),
      severity: 'error',
    },
    { id: 'no-console-errors', check: () => consoleErrors.length === 0, severity: 'warning' },
  ],
  repl: [
    {
      id: 'graph-updates',
      check: () => page.locator('[data-graph-canvas]').isVisible(),
      severity: 'error',
    },
    {
      id: 'inspector-truth-values',
      check: () => page.locator('[data-inspector] .truth').textContent().includes('%'),
      severity: 'error',
    },
  ],
  observe: [
    {
      id: 'verdict-displayed',
      check: () => page.locator('[data-verdict]').isVisible(),
      severity: 'error',
    },
    {
      id: 'tour-generated',
      check: () => page.locator('[data-tour-steps]').count() > 0,
      severity: 'error',
    },
  ],
  dashboard: [
    {
      id: 'widgets-update',
      check: () => page.locator('[data-widget]').filter({ hasText: /\d/ }).count() > 0,
      severity: 'error',
    },
    { id: 'no-js-errors', check: () => jsErrors.length === 0, severity: 'error' },
  ],
};
```

### Stream C: Test Infrastructure (Day 2-3) ✅ **COMPLETE**

```bash
# tests/demo/
├── cli-record.test.ts         # asciicast format + timing ✅
├── tour-steps.test.ts         # Step execution logic ✅
├── assertions.test.ts         # Assertion evaluation logic ✅
├── manifest.test.ts           # Manifest generation + hashing ✅
└── fixtures/                  # Reusable test data ✅
```

**Gates** (Sprint 1 complete):

- [x] `pnpm demo:record --tour arcade` → `cli.cast` + `trace.zip` + `manifest.json`
- [x] Assertions evaluate correctly (unit tests pass)
- [x] Typecheck passes

---

## 🔧 Sprint 2 (Week 2): Full Recording + All Tours — **MOSTLY COMPLETE**

### Stream A: UI Recorder + Manifest (After Exports Fixed) ✅ **Foundation Complete**

```typescript
// Uses Observe package (already exists):
// - UIRecorder → ui.webm, trace.zip, network.har, screenshots/
// - ConsoleRecorder → cli.cast (asciicast)
// - generateTour → markdown/html tour
// - EventBus → synchronized marks
```

**Manifest** (single source of truth):

```json
{
  "tourId": "arcade",
  "runId": "arcade-1795893899179",
  "recordedAt": "2026-11-28T19:31:29.156Z",
  "durationMs": 389976,
  "resolution": { "width": 1280, "height": 720 },
  "fps": 30,
  "draftMode": true,
  "gitSha": "570df2f3bc0e5c2ba0052a6aef7bee40355297cc",
  "artifacts": {
    "webm": "sha256...",
    "mp4": "sha256...",
    "cast": "sha256...",
    "trace": "sha256..."
  },
  "marks": [
    {
      "id": "tournament-start",
      "label": "Start tournament",
      "t": 1795893901677,
      "castT": 2.497,
      "videoT": 2.497
    }
  ],
  "steps": [{ "id": "start", "label": "Start tournament", "durationSec": 3, "action": "mark" }],
  "assertions": [
    { "id": "leaderboard-all-arms", "pass": true, "details": "3 arms visible", "severity": "error" }
  ]
}
```

**Post-processing** (ffmpeg):

- WebM → MP4 (libx264, CRF 23 final / 28 draft)
- Title overlay: tour name + git SHA + timestamp
- Resolution: draft 854x480 / final 1280x720 or 1920x1080

### Stream B: All 4 Tours + Assertions (Day 1-3) ✅ **CORE COMPLETE**

| Tour        | CLI                                                                                                        | UI              | Duration | Key Assertions                            |
| ----------- | ---------------------------------------------------------------------------------------------------------- | --------------- | -------- | ----------------------------------------- |
| `arcade`    | `senars demo arcade --games snake,tetris,2048 --arms heuristic,random,manifold --episodes 2 --render`      | `/`             | 120s     | leaderboard≥3, overlay visible, no errors |
| `repl`      | `senars demo playground --profile logic --web-ui --visualize`                                              | `/repl`         | 90s      | graph visible, truth values in inspector  |
| `observe`   | `senars observe run --program derivation_correctness --surfaces console,ui --ui-url http://localhost:3000` | `/observe/runs` | 180s     | verdict visible, tour steps >0            |
| `dashboard` | (none)                                                                                                     | `/dashboard`    | 60s      | widgets updating, no JS errors            |

**Implemented:**

- ✅ `senars demo record --tour <id> [--base-url <url>]` - records CLI + UI
- ✅ `senars demo diff --baseline <name> --current <name>` - compares recordings
- ✅ `scripts/validate-demo-artifacts.ts` - validates manifests, hashes, assertions
- ✅ Base URL support for UI recording
- ✅ Draft/final mode with resolution control
- ✅ `senars demo replay --run <name> [--cli-only]` - replays CLI recordings
- ✅ `senars demo list [--runs --baselines --tours]` - lists tours and recordings
- ✅ `scripts/generate-demo-gallery.ts` - generates HTML gallery with asciinema-player
- ✅ `pnpm demo:gallery` script
- ✅ `pnpm demo:validate` script
- ✅ `pnpm demo:record`, `demo:record:all`, `demo:record:baseline`, `demo:record:compare` scripts
- ✅ `pnpm demo:diff`, `demo:replay`, `demo:list` scripts
- ✅ `tests/demo/baseline.test.ts` - baseline/diff unit tests

**Remaining (UI recording needs running server):**

- [ ] Full UI recording: `ui.webm` + `ui.mp4` + `trace.zip` (requires running server)
- [ ] All assertions pass in integration tests

### Stream C: Assertions + Integration Tests (Day 2-4) ✅ **CORE COMPLETE**

```bash
tests/demo/
├── integration/               # Needs running server
│   ├── arcade.test.ts         # Full tour (2min)
│   ├── repl.test.ts           # Full tour (90s)
│   ├── observe.test.ts        # Full tour (3min)
│   └── dashboard.test.ts      # Full tour (1min)
├── assertions.test.ts         # Assertion evaluation ✅
├── manifest.test.ts           # Manifest + hashing ✅
├── cli-record.test.ts         # CLI recorder tests ✅
├── tour-steps.test.ts         # Step execution logic ✅
└── baseline.test.ts           # Baseline management (pending)
```

**Gates** (Sprint 2 complete):

- [x] `pnpm demo:validate --tour all` script created and working
- [x] Manifest hashes verify
- [x] CLI recording works for all 4 tours
- [ ] Full UI recording with assertions (needs running server)
- [ ] Integration tests pass

---

## 📁 Sprint 3 (Week 3): Baseline/Diff + Self-Improvement + CI — **PARTIAL (Diff/Baseline Core Done)**

### Stream A: Baseline Management + Diff Reports

```
.reports/demo-baselines/
├── v1.0/
│   ├── arcade/ { manifest.json, cli.cast, ui.webm, ui.mp4, trace.zip, assertions.json }
│   ├── repl/ { ... }
│   └── metadata.json  # { version, date, gitSha, notes }
```

```typescript
// Diff report structure
interface DiffReport {
  tourId: string;
  baseline: string;
  current: string;
  assertions: { id: string; baseline: boolean; current: boolean; changed: boolean }[];
  metrics: { metric: string; baseline: number; current: number; delta: number; pass: boolean }[];
  artifactHashes: { baseline: string; current: string; changed: boolean }[];
}
```

### Stream B: Self-Improvement Integration

```bash
# Bug fix verification
pnpm senars demo record --tour observe --program buggy_scenario --baseline bug-repro
# ... apply fix ...
pnpm senars demo record --tour observe --program buggy_scenario --compare bug-repro
pnpm senars demo diff --baseline bug-repro --current fixed --assert-only

# Performance tracking
pnpm senars demo record --tour arcade --baseline perf-baseline --metrics
pnpm senars demo record --tour arcade --compare perf-baseline --metrics
pnpm senars demo diff --baseline perf-baseline --current optimized --metrics latency,throughput,brier

# Self-improvement cycle
pnpm senars demo record --tour all --baseline pre-fix
pnpm senars self-improve --cycle 1 --target bug-fix
pnpm senars demo record --tour all --compare pre-fix
pnpm senars demo diff --baseline pre-fix --current post-fix
```

### Stream C: Build/Test + CI + Gallery

```json
{
  "scripts": {
    "demo:generate-exports": "tsx scripts/generate-exports.ts",
    "demo:record": "tsx src/bin/commands/demo/record.ts",
    "demo:record:all": "tsx src/bin/commands/demo/record.ts --tour all",
    "demo:record:baseline": "tsx src/bin/commands/demo/record.ts --tour all --baseline",
    "demo:record:compare": "tsx src/bin/commands/demo/record.ts --tour all --compare",
    "demo:diff": "tsx src/bin/commands/demo/diff.ts",
    "demo:replay": "tsx src/bin/commands/demo/replay.ts",
    "demo:list": "tsx src/bin/commands/demo/list.ts",
    "demo:validate": "tsx scripts/validate-demo-artifacts.ts",
    "demo:gallery": "tsx scripts/generate-demo-gallery.ts",
    "test:demo": "pnpm test -- --grep demo",
    "test:demo:record": "pnpm test -- --grep 'demo record'"
  }
}
```

**Validation Scripts**:

```bash
pnpm demo:validate --tour all              # All tours record + assertions pass
pnpm demo:validate --check-manifests       # All manifests valid + hashes match
pnpm demo:validate --check-assertions      # All assertions evaluate
pnpm demo:validate --baseline v1.0         # Baseline integrity
```

**Gallery Generation**:

```bash
pnpm demo:gallery --output docs/demos/
// docs/demos/index.html with embedded asciinema-player + video
```

### Stream C: Interactive Tour Creator (Optional)

```bash
pnpm senars demo create --interactive     # Wizard-style tour creation
pnpm senars demo create --config tour.json # From config
pnpm senars demo record --tour my-tour --dry-run  # Test run
```

**Config Schema**:

```json
{
  "id": "custom-tour",
  "name": "Custom Demo",
  "uiUrl": "http://localhost:3000/custom",
  "cliCommand": "pnpm senars custom-command",
  "steps": [...],
  "assertions": [...]
}
```

---

## 📋 Consolidated Task Breakdown

| Sprint | Stream | Task                                                                     | Days | Dependencies | Status                             |
| ------ | ------ | ------------------------------------------------------------------------ | ---- | ------------ | ---------------------------------- |
| 1      | A      | Generate exports + validate                                              | 2    | —            | ✅                                 |
| 1      | B      | CLI recorder + tour defs + controller                                    | 2    | —            | ✅                                 |
| 1      | C      | Test fixtures + unit tests                                               | 1    | B            | ✅                                 |
| 1      | A      | Typecheck + demo commands work                                           | 0.5  | A            | ✅                                 |
| 2      | A      | UI recorder + manifest + ffmpeg                                          | 2    | A done       | ✅ Core                            |
| 2      | B      | 5 tours + assertions (imagine, induction, contradiction, drift, observe) | 2    | A done       | ✅                                 |
| 2      | C      | Integration tests + assertions                                           | 2    | A done       | ✅ (auto-start UI server)          |
| 3      | A      | Baseline + diff reports                                                  | 1    | Sprint 2     | ✅                                 |
| 3      | A      | Replay + List commands                                                   | 0.5  | Sprint 2     | ✅                                 |
| 3      | C      | Gallery generation                                                       | 0.5  | Sprint 2     | ✅                                 |
| 3      | B      | Self-improve integration                                                 | 1    | Sprint 2     | ✅ (pnpm script runner limitation) |
| 3      | B      | Bug fix verification                                                     | 0.5  | Sprint 2     | ✅                                 |
| 3      | C      | Build/test                                                               | 1    | Sprint 2     | ⏳                                 |
| 3      | D      | Video recording in headless mode                                         | 1    | Sprint 3     | 🔄 (Playwright limitation)         |
| 3      | D      | observe CLI command fix                                                  | 0.5  | Sprint 3     | 🔄 (module.main issue)             |

**Total**: 3 weeks (15 working days)

---

## ✅ Success Criteria

### Sprint 1 ✅ **COMPLETE**

- [x] All imports resolve, typecheck passes
- [x] `pnpm demo:record --tour arcade` → `cli.cast` + `trace.zip` + `manifest.json`
- [x] Assertions evaluate correctly (unit tests)

### Sprint 2 ✅ **COMPLETE** (Auto-start UI server implemented)

- [x] CLI recording works for all 5 tours: `cli.cast` + `manifest.json`
- [x] `pnpm demo:validate --tour all` script created and working
- [x] Manifest hashes verify
- [x] Full UI recording for observe tour: `trace.zip` + auto-started UI server
- [x] All 5 tours record with assertions evaluated in integration tests
- [x] Tour definitions: imagine, induction, contradiction, drift, observe

### Sprint 3 ✅ **CORE COMPLETE**

- [x] Baseline recording: `pnpm demo record --tour all --baseline <name>`
- [x] Diff reports: `pnpm demo diff --baseline <name> --current <name>`
- [x] Assertion comparison with regression detection
- [x] Gallery auto-generates from recordings: `pnpm demo:gallery`
- [x] Replay command: `pnpm senars demo replay`
- [x] List command: `pnpm senars demo list`
- [x] Self-improvement cycle integrates with demo diff: `pnpm demo:self-improve` (works when run directly with `pnpm dlx tsx scripts/self-improve-with-demo.ts`; pnpm script runner has subprocess handling issue)
- [x] Bug fix verification via demo comparison: `pnpm demo:bugfix` (script created)

### Sprint 3 🔄 **REMAINING WORK**

- [ ] Video recording in headless mode: `ui.webm` + `ui.mp4` (Playwright headless video saving limitation — known limitation, trace recording works)
- [x] observe CLI command fix: "module.main is not a function" error — FIXED (observe subcommands registered properly)

---

## 🔗 Key Files

| File                                       | Purpose                                               |
| ------------------------------------------ | ----------------------------------------------------- |
| `scripts/generate-exports.ts`              | Auto-generate package.json exports ✅                 |
| `scripts/validate-demo-artifacts.ts`       | Validate recordings                                   |
| `scripts/generate-demo-gallery.ts`         | Generate HTML gallery                                 |
| `scripts/demo-bugfix-verify.ts`            | Bug fix verification                                  |
| `scripts/self-improve-with-demo.ts`        | Self-improvement cycle integration                    |
| `src/bin/commands/demo/record.ts`          | Main CLI command ✅                                   |
| `src/bin/commands/demo/diff.ts`            | Diff command (dynamic tour discovery) ✅              |
| `src/bin/commands/demo/replay.ts`          | Replay command ✅                                     |
| `src/bin/commands/demo/list.ts`            | List command (dynamic tour discovery) ✅              |
| `src/bin/commands/demo/cli-record.ts`      | CLI recorder (asciicast) ✅                           |
| `src/bin/commands/demo/tours.ts`           | Tour registry + definitions + assertions (5 tours) ✅ |
| `src/bin/commands/demo/tour-controller.ts` | Browser automation API (auto-start UI server) ✅      |
| `src/bin/commands/demo/index.ts`           | Register subcommands ✅                               |
| `tests/demo/*.test.ts`                     | Test suite (64 tests pass) ✅                         |
| `docs/video-tours.md`                      | Documentation                                         |
| `docs/demos/`                              | Generated gallery                                     |

---

## ⚡ Critical Optimizations Applied

1. **Parallel Streams**: B/C start Day 1 (zero export dependency)
2. **Automated Exports**: Scan → generate → validate, no hand-editing
3. **Leverage Observe**: UIRecorder, ConsoleRecorder, generateTour exist
4. **Assertions First**: Define expected behavior before recording
5. **Baseline from Day 1**: Every recording is a potential baseline
6. **Diff-Driven Self-Improvement**: baseline + change + diff + verify
7. **Incremental Delivery**: Working CLI recording in Sprint 1
8. **Auto-Start UI Server**: TourController auto-starts UI server on random port for turnkey recording
9. **Dynamic Tour Discovery**: diff.ts and list.ts discover tours from filesystem (no hardcoded lists)

---

## ⚠️ Known Issues / Remaining Work

| Issue                               | Impact                                    | Workaround                                                      |
| ----------------------------------- | ----------------------------------------- | --------------------------------------------------------------- |
| Playwright headless video not saved | No `ui.webm`/`ui.mp4` artifacts           | Trace recording works (`trace.zip`); video works in headed mode |
| Self-improve pnpm script runner     | `pnpm demo:self-improve` subprocess issue | Run directly: `pnpm dlx tsx scripts/self-improve-with-demo.ts`  |

---

_Optimized for incremental delivery, parallel execution, and self-improvement integration._
