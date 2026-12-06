# Video Tour Recording System

Complete infrastructure for recording, comparing, and managing video tours for demos, regression detection, and self-improvement.

## Quick Start

```bash
# Record all tours (CLI only, no UI server needed)
pnpm senars demo record --tour all --draft --no-video --no-trace

# Record with UI (requires running server at localhost:3000)
pnpm senars demo record --tour all --base-url http://localhost:3000

# Create baseline
pnpm senars demo record --tour all --baseline v1.0

# Compare with baseline
pnpm senars demo diff --baseline v1.0 --current latest-run

# Generate gallery
pnpm demo:gallery

# CI regression detection
pnpm demo:ci --baseline v1.0 --record-new --compare
```

## Commands

### `senars demo record`

Record video tours for demos and regression testing.

**Options:**

- `--tour <id>` - Tour to record: `imagine` | `induction` | `contradiction` | `drift` | `observe` | `all` (default: all)
- `--baseline <name>` - Save as baseline with given name
- `--compare <name>` - Compare with baseline after recording
- `--output <dir>` - Output directory (default: `.reports/demo-runs/<runId>`)
- `--draft` - Draft mode: lower resolution (854x480), faster (default: true)
- `--final` - Final mode: full resolution (1280x720), CRF 23
- `--headless` - Run browser headless (default: true)
- `--no-video` - Skip video recording
- `--no-trace` - Skip trace recording
- `--base-url <url>` - Base URL for UI (e.g., `http://localhost:3000`)
- `--metrics` - Collect performance metrics
- `--metrics-filter <csv>` - Comma-separated metric keys to include

**Examples:**

```bash
# Quick CLI-only recording
pnpm senars demo record --tour imagine --draft --no-video --no-trace

# Full recording with UI (server must be running)
pnpm senars demo record --tour all --base-url http://localhost:3000 --final

# Create baseline for regression testing
pnpm senars demo record --tour all --baseline v1.0 --final

# Record and compare with baseline in one command
pnpm senars demo record --tour all --compare v1.0 --final
```

### `senars demo edit`

Trim a recorded UI take to its manifest marks at the final frame rate.

**Options:**

- `--run <name|path>` - Run directory (default: latest under `.reports/demo-runs/`)
- `--tour <id>` - Tour to edit (default: all)
- `--fps <n>` - Frame rate for the cut (default: 60)
- `--output <dir>` - Output directory (default: `<runDir>/edit`)

The command writes one MP4 per take and an `edit.json` window log. Artifacts stay
under `.reports/` and are never committed.

**Examples:**

```bash
# Edit the latest take at 60fps
pnpm senars demo edit

# Edit one tour from a named run
pnpm senars demo edit --run all-1796300071766 --tour observe --fps 60
```

### `senars demo diff`

Compare demo recordings between baseline and current.

**Options:**

- `--baseline <name>` - Baseline name (directory in `.reports/demo-baselines/`)
- `--current <name>` - Current run name (directory in `.reports/demo-runs/`)
- `--tour <id>` - Filter by tour: `imagine` | `induction` | `contradiction` | `drift` | `observe` | `all`
- `--assert-only` - Only compare assertions
- `--metrics` - Compare metrics
- `--output <file>` - Output diff report as JSON

**Examples:**

```bash
# Compare all tours
pnpm senars demo diff --baseline v1.0 --current v1.1

# Compare specific tour with metrics
pnpm senars demo diff --baseline v1.0 --current v1.1 --tour observe --metrics

# Output JSON report for CI
pnpm senars demo diff --baseline v1.0 --current v1.1 --output diff-report.json
```

### `senars demo replay`

Replay recorded CLI tours (asciicast format).

**Options:**

- `--run <name>` - Run name (directory in `.reports/demo-runs/`)
- `--baseline <name>` - Baseline name (directory in `.reports/demo-baselines/`)
- `--tour <id>` - Filter by tour
- `--cli-only` - Replay only CLI recording

**Examples:**

```bash
# Replay specific run
pnpm senars demo replay --run all-1796302060666 --tour observe

# Replay baseline
pnpm senars demo replay --baseline v1.0 --tour observe --cli-only
```

### `senars demo list`

List available tours and recorded runs.

**Options:**

- `--runs` - List recorded runs (default: true)
- `--baselines` - List baseline recordings
- `--tours` - List available tour definitions (default: true)
- `--all` - List everything

**Examples:**

```bash
# List everything
pnpm senars demo list --all

# List only baselines
pnpm senars demo list --baselines
```

### `senars demo create`

Create custom demo tours interactively or from config.

**Options:**

- `--interactive` - Interactive wizard (default)
- `--config <file>` - Load tour from JSON config file
- `--output <file>` - Output config file (default: stdout)
- `--dry-run` - Validate and show tour without saving

**Examples:**

```bash
# Interactive wizard
pnpm senars demo create --interactive

# Load from config and save
pnpm senars demo create --config tour.json --output my-tour.json

# Validate tour config
pnpm senars demo create --config tour.json --dry-run
```

### `pnpm demo:validate`

Validate demo artifacts (manifests, hashes, assertions).

**Options:**

- `--check-manifests` - Validate manifest structure and hashes
- `--check-assertions` - Check assertion results
- `--baseline <name>` - Validate specific baseline
- `--tour <id>` - Filter by tour
- `--output <dir>` - Custom output directory

**Examples:**

```bash
# Validate all
pnpm demo:validate --check-manifests --check-assertions

# Validate specific baseline
pnpm demo:validate --baseline v1.0
```

### `pnpm demo:gallery`

Generate HTML gallery from recorded tours.

**Options:**

- `--output <dir>` - Output directory (default: `docs/demos/`)

**Examples:**

```bash
# Generate gallery
pnpm demo:gallery --output docs/demos/
```

### `pnpm demo:ci`

CI regression detection - record, compare, and exit with error on regressions.

**Options:**

- `--baseline <name>` - Baseline name (required)
- `--current <name>` - Current run name
- `--record-baseline` - Record new baseline
- `--record-new` - Record new current run
- `--compare` - Compare with baseline
- `--tours <csv>` - Comma-separated tours (default: all)
- `--draft` - Draft mode
- `--fail-on-warning` - Treat warnings as failures
- `--skip-validate` - Skip validation
- `--skip-gallery` - Skip gallery generation

**Examples:**

```bash
# Full CI pipeline
pnpm demo:ci --baseline v1.0 --record-new --compare

# Record baseline only
pnpm demo:ci --baseline v1.0 --record-baseline

# Compare existing runs
pnpm demo:ci --baseline v1.0 --current latest-run --compare
```

### `pnpm demo:bugfix`

Bug fix verification via demo comparison.

**Options:**

- `--bug <name>` - Bug name (required)
- `--tour <id>` - Tour to use (default: observe)
- `--draft` - Draft mode
- `--skip-buggy` - Skip buggy demo recording
- `--skip-fixed` - Skip fixed demo recording
- `--skip-diff` - Skip comparison

**Examples:**

```bash
# Full bug fix verification
pnpm demo:bugfix --bug my-bug --tour observe

# Just verify fix (buggy already recorded)
pnpm demo:bugfix --bug my-bug --tour observe --skip-buggy
```

### `pnpm demo:self-improve`

Self-improvement cycle integrated with demo recording.

**Options:**

- `--baseline <name>` - Baseline name (default: pre-improve)
- `--current <name>` - Current name (default: post-improve)
- `--cycles <n>` - Number of self-improvement cycles (default: 1)
- `--tours <csv>` - Comma-separated tours (default: all)
- `--draft` - Draft mode
- `--skip-record` - Skip demo recording
- `--skip-improve` - Skip self-improvement cycle
- `--skip-diff` - Skip comparison
- `--skip-validate` - Skip validation
- `--skip-gallery` - Skip gallery generation

**Examples:**

```bash
# Full self-improvement cycle
pnpm demo:self-improve --cycles 3

# Just record baseline and current
pnpm demo:self-improve --skip-improve --skip-diff
```

## Tour Definitions

Tours are defined in `src/bin/commands/demo/tours.ts` with:

- **CLI Command** - Command to run for CLI recording
- **UI URL** - Path to navigate for UI recording
- **Steps** - Sequence of actions (mark, wait, click, type, navigate)
- **Assertions** - Regression checks (error/warning severity)

### Built-in Tours

| Tour            | CLI                                                                                     | UI                                        | Duration | Key Assertions                                             |
| --------------- | --------------------------------------------------------------------------------------- | ----------------------------------------- | -------- | ---------------------------------------------------------- |
| `imagine`       | `senars demo imagine --profile overload --multiplier 2 --analyze --steps 100`           | —                                         | 60s      | no JS errors, CLI completes, no console errors             |
| `induction`     | `senars demo imagine --profile induction --seed 42 --steps 100`                         | —                                         | 60s      | no JS errors, CLI completes                                |
| `contradiction` | `senars demo imagine --profile contradiction_storm --seed 42 --steps 100`               | —                                         | 60s      | no JS errors, CLI completes                                |
| `drift`         | `senars demo imagine --profile drift --seed 42 --steps 100`                             | —                                         | 60s      | no JS errors, CLI completes                                |
| `observe`       | `senars observe run --program contradictory_sensors --surfaces console --lane hermetic` | `/apps/studio/?preset=chat-graph&mode=3d` | 60s      | no console errors, CLI completes, trace DAG + two overlays |

Draft takes are 854×480; `--final` is 1280×720 and converts the UI take to
H.264. `senars demo edit` then trims the take to its marks at 60fps.

## Artifacts

Each tour recording produces:

```
.reports/demo-runs/<runId>/<tourId>/
├── manifest.json          # Single source of truth
├── cli.cast               # CLI recording (asciicast v2)
├── ui.webm                # UI video (WebM)
├── ui.mp4                 # UI video (MP4, final mode only)
├── trace.zip              # Playwright trace
└── screenshots/           # Screenshots (if trace enabled)
```

## Manifest Format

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
  ],
  "metrics": {
    "duration_sec": 389.9,
    "assertions_total": 3,
    "assertions_passed": 3,
    "assertion_pass_rate": 1.0,
    "console_errors": 0,
    "js_errors": 0
  }
}
```

## Metrics

When `--metrics` is enabled, the following are collected:

| Metric                | Description                              |
| --------------------- | ---------------------------------------- |
| `duration_ms`         | Total recording duration in milliseconds |
| `duration_sec`        | Total recording duration in seconds      |
| `video_duration_sec`  | Video file duration                      |
| `video_bitrate_kbps`  | Video bitrate                            |
| `assertions_total`    | Total assertions                         |
| `assertions_passed`   | Passed assertions                        |
| `assertions_failed`   | Failed assertions                        |
| `assertion_pass_rate` | Pass rate (0-1)                          |
| `console_errors`      | Console error count                      |
| `js_errors`           | JavaScript error count                   |

## CI Integration

### GitHub Actions Example

```yaml
# .github/workflows/demo-regression.yml
name: Demo Regression Detection

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  demo-regression:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v2
      - uses: actions/setup-node@v4
        with:
          node-version: "20"
          cache: "pnpm"
      - run: pnpm install --frozen-lockfile
      - run: pnpm demo:ci --baseline main --record-new --compare --draft
        env:
          NODE_NO_WARNINGS: 1
```

## Self-Improvement Integration

The self-improvement cycle integrates with demo recording:

```bash
# 1. Record baseline
pnpm senars demo record --tour all --baseline pre-fix

# 2. Run self-improvement (your implementation)
pnpm senars self-improve --cycle 1

# 3. Record comparison
pnpm senars demo record --tour all --compare pre-fix

# 4. Diff to verify improvements
pnpm senars demo diff --baseline pre-fix --current post-fix
```

Or use the integrated script:

```bash
pnpm demo:self-improve --cycles 3 --baseline pre-improve --current post-improve
```

## Creating Custom Tours

### Interactive Wizard

```bash
pnpm senars demo create --interactive
```

### From JSON Config

Create `my-tour.json`:

```json
{
  "id": "custom-tour",
  "name": "Custom Demo",
  "description": "My custom demo tour",
  "cliCommand": "pnpm senars custom-command",
  "uiUrl": "http://localhost:3000/custom",
  "defaultDurationSec": 60,
  "resolution": { "width": 1280, "height": 720 },
  "fps": 30,
  "steps": [
    { "id": "start", "label": "Start", "durationSec": 3, "action": "mark" },
    {
      "id": "action",
      "label": "Click button",
      "durationSec": 5,
      "action": "click",
      "selector": "#my-button"
    },
    { "id": "wait", "label": "Wait for result", "durationSec": 10, "action": "wait" }
  ],
  "assertions": [
    {
      "id": "success",
      "description": "Success message shown",
      "severity": "error",
      "check": "async (page) => { return await page.locator('.success').isVisible(); }"
    }
  ]
}
```

Then:

```bash
pnpm senars demo create --config my-tour.json --output my-tour.json --dry-run
pnpm senars demo record --tour custom --base-url http://localhost:3000
```

## Requirements

### UI Recording (Video + Trace)

- Running server at `--base-url` (default: `http://localhost:3000`)
- Playwright dependencies (installed via `pnpm install`)
- Chromium browser (Playwright installs automatically)

### FFmpeg (MP4 Conversion)

- Required for `--final` mode WebM → MP4 conversion
- Install: `apt-get install ffmpeg` or `brew install ffmpeg`

### Asciinema Player (Gallery)

- Loaded from CDN in generated gallery
- No local installation needed

## Troubleshooting

### "Server not found" errors

Ensure the UI server is running:

```bash
# Start the playground server
pnpm senars demo playground --web-ui
# Or start the agent server
pnpm tsx ui/scripts/agent-server.ts 3000
```

### "ffmpeg not available" warning

Install FFmpeg for MP4 conversion in final mode:

```bash
# Ubuntu/Debian
sudo apt-get install ffmpeg

# macOS
brew install ffmpeg
```

### "Baseline directory not found"

Create a baseline first:

```bash
pnpm senars demo record --tour all --baseline v1.0
```

### Tests failing

Run unit tests only (no server needed):

```bash
pnpm test:demo
# Or
pnpm vitest run tests/demo/ --exclude tests/demo/integration
```

## Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    senars demo record                        │
├─────────────────────────────────────────────────────────────┤
│  ┌──────────────────┐         ┌──────────────────────────┐  │
│  │   CLI Recorder   │         │      Tour Controller     │  │
│  │  (asciicast v2)  │         │       (Playwright)       │  │
│  │                  │         │                          │  │
│  │ - cli.cast       │         │ - ui.webm                │  │
│  │ - timing (ms)    │         │ - trace.zip              │  │
│  │ - stdin capture  │         │ - screenshots            │  │
│  └──────────────────┘         │ - assertion results      │  │
│                               └──────────────────────────┘  │
│                                          │                    │
│                               ┌──────────┴──────────┐        │
│                               │    Manifest Gen     │        │
│                               │                     │        │
│                               │ - manifest.json     │        │
│                               │ - SHA256 hashes     │        │
│                               │ - synchronized marks│        │
│                               │ - metrics           │        │
│                               └─────────────────────┘        │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  diff / replay / list / gallery / validate / ci / bugfix    │
└─────────────────────────────────────────────────────────────┘
```

## Files

| File                                       | Purpose                       |
| ------------------------------------------ | ----------------------------- |
| `src/bin/commands/demo/record.ts`          | Main recording command        |
| `src/bin/commands/demo/diff.ts`            | Diff/comparison command       |
| `src/bin/commands/demo/replay.ts`          | Replay command                |
| `src/bin/commands/demo/list.ts`            | List command                  |
| `src/bin/commands/demo/create.ts`          | Tour creator                  |
| `src/bin/commands/demo/tours.ts`           | Tour registry & definitions   |
| `src/bin/commands/demo/tour-controller.ts` | Playwright browser automation |
| `src/bin/commands/demo/cli-record.ts`      | CLI recorder (asciicast)      |
| `scripts/validate-demo-artifacts.ts`       | Validation script             |
| `scripts/generate-demo-gallery.ts`         | Gallery generator             |
| `scripts/demo-ci-regression.ts`            | CI regression detection       |
| `scripts/demo-bugfix-verify.ts`            | Bug fix verification          |
| `scripts/self-improve-with-demo.ts`        | Self-improvement integration  |
| `tests/demo/`                              | Unit & integration tests      |
