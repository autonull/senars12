# SeNARS Visual Gallery

A unified gallery of SeNARS UI verification baselines and capability demonstrations.
One structure, one pipeline, one source of truth.

## Structure

```
gallery/
├── index.html                      # Unified gallery page (verification + demonstrations)
├── README.md                       # This file
├── assets/
│   ├── gallery.css                 # Professional dark-theme styling
│   └── gallery.js                  # Filter + copy interactivity
├── verification/                   # Test evidence (Playwright visual regression)
│   ├── baselines/
│   │   └── chromium/               # 89 committed baselines, one per matrix cell
│   ├── visual-report.json          # Machine-readable test report (regenerated per run)
│   └── coverage.json               # Coverage summary (cells, groups, journeys)
├── demonstrations/                 # Attractive capability showcase
│   ├── journeys/                   # Proven end-to-end paradigm journeys
│   ├── capabilities/               # Capability-focused demos
│   │   ├── graph/                  # Graph rendering (2D/3D, lenses, shapes)
│   │   ├── overlays/               # Overlay surfaces (chat, explain, settings…)
│   │   ├── renderers/              # Renderer capabilities (graph, notebook, 3D)
│   │   ├── layouts/                # Layout compositions (splits, tabs, grids)
│   │   ├── components/             # Standalone widgets (contradiction badge…)
│   │   ├── responsive/             # Breakpoint demonstrations (narrow, medium)
│   │   └── states/                 # Shell states (loading, error, disconnected)
│   └── spacegraphjs/               # SpaceGraphJS engine demos
│       ├── edges/                  # Edge rendering modes
│       ├── motion/                 # Motion/animation
│       ├── pi/                     # PI agent interface
│       ├── pi-durable/             # Durable PI sessions
│       ├── transcript/             # Transcript views
│       └── pi-repl/                # PI REPL proof frames
├── manual/                         # Manually captured screenshots
│   └── (from legacy ui/screenshots/)
└── pipeline/
    └── build-gallery.mjs           # Unified gallery builder
```

## Pipelines

### Generate visual cells (from surface registry)
```bash
# From ui/
pnpm generate:visual-cells          # writes ui/tests/visual/generated-cells.ts
pnpm generate:visual-cells:check    # verify cells are fresh
```

### Run visual regression tests
```bash
# From ui/
pnpm test:visual                    # runs Playwright visual suite
pnpm test:visual:update             # update baselines (VISUAL_PIXEL=1)
```

Baselines are written to `gallery/verification/baselines/chromium/`.

### Build the gallery
```bash
# From repo root
pnpm ui:gallery                     # builds gallery/index.html from report + demos
# or directly:
node gallery/pipeline/build-gallery.mjs
```

## Coverage Contract

Every registered Workspace surface (overlay, renderer, layout, view shape, panel) has a
committed screenshot baseline. The coverage gate (`visual-coverage.test.ts`) fails the moment
a surface is registered without a corresponding cell in `ui/tests/visual/matrix.ts`.

The gallery **leads with Journeys** — a small set of proven end-to-end capabilities — and keeps
every contract-required cell in the **Verification** section, so nothing the coverage gate
demands is removed to make the gallery prettier.

## Screenshot Sources

| Source | Purpose | Location |
|--------|---------|----------|
| Playwright baselines | Verification evidence | `verification/baselines/` |
| Manual captures | Demonstration | `demonstrations/manual/` |
| SpaceGraphJS engine | Spatial demos | `demonstrations/spacegraphjs/` |
| Demo run frames | Journey evidence | `demonstrations/journeys/` |

## Legacy Locations (removed)

The following directories have been consolidated into `gallery/`:

- `ui/tests/visual/baselines/` → `gallery/verification/baselines/`
- `ui/screenshots/` → `demonstrations/manual/`
- `ui/tests/visual/gallery/` → `gallery/index.html`
- `ui/spacegraphjs7/docs/screenshots/` → `demonstrations/spacegraphjs/`
- `ui/spacegraphjs7/app/*/proof/` → `demonstrations/spacegraphjs/pi-repl/`, `pi-durable/proof/`
- `.reports/demo-runs/` → `demonstrations/journeys/`
