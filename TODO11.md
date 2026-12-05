# TODO11.md — Modernize & Consolidate All UIs

**Status**: Planning  
**Date**: 2026-12-05  
**Context**: Multiple UI packages (`ui`, `ui-shell`, `ui-contract`, `ui-backend-2d`, `ui-backend-fractal`) + local `spacegraphjs7` copy. Goal: unify on SpaceGraphJS from GitHub, shared component library, consistent dev/prod startup.

---

## 🛠️ Best-in-Class Tooling & Dependencies (2026)

| Category | Tools | Version | Rationale |
|----------|-------|---------|-----------|
| **Build** | Vite, Rolldown, tsdown, esbuild | 8, 1, 0.5, 0.25 | Native ESM, Rust bundler for prod, TS-aware lib bundler, fallback |
| **TypeScript** | TypeScript | 7.0.2 | `isolatedDeclarations`, `verbatimModuleSyntax`, `erasableSyntaxOnly` |
| **Monorepo** | pnpm, Turbo | 12.3.4, 2.11 | `catalog:` + `catalogs:`, remote caching, task pipeline |
| **Framework** | Lit, @lit/reactive, @lit/context | 3.3, 1.0, 1.1 | Web Components, signals, context DI |
| **Styling** | Tailwind CSS, Lightning CSS | 4.1, 1.29 | Native Vite plugin, fast CSS transformer |
| **State** | @preact/signals, @tanstack/store, Zod | 2.0, 0.7, 4.6 | Fine-grained reactivity, atomic state, schema validation |
| **Visualization** | SpaceGraphJS, Three.js, Cytoscape, Chart.js, GSAP | GitHub main, 0.187, 3.35, 4.6, 3.15 | ZUI engine, WebGL, 2D layouts, charts, animation |
| **Testing** | Vitest, Playwright, axe-core, Lighthouse CI | 5.1, 1.65, 4.10, latest | Unit+browser, E2E+visual+a11y, perf budgets |
| **Lint/Format** | Biome, TypeScript ESLint | 2.2, 8.69 | Rust-based lint+format, gaps only |
| **Server** | tsx, ws, Hono | 4.23, 8.23, 4.12 | TS execution, WebSocket, fast web framework |

---

## 🎯 Objectives (Prioritized)

| # | Objective | Success Criteria |
|---|-----------|------------------|
| 1 | **Single SpaceGraphJS source** | All packages consume `spacegraphjs` from GitHub (pinned SHA); `ui/spacegraphjs7` removed |
| 2 | **Unified component library** | `@senars/ui-components` exports all primitives, views, renderers, overlays; zero duplication |
| 3 | **Consistent startup** | `pnpm dev:ui` / `pnpm build:ui` / `pnpm start:ui` work identically for all web UIs |
| 4 | **Modern stack** | All packages on best-in-class 2026 deps (table above); zero legacy |
| 5 | **Type-safe** | TS 7 strict mode + `isolatedDeclarations` + `verbatimModuleSyntax`; Zod at boundaries |

---

## 📦 Target Architecture (Consolidated: 2 New Packages)

```
senars (root)
├── packages/
│   ├── ui-components/       # NEW: All client-side code
│   │   ├── primitives/      # Button, Panel, Input, Badge, Spinner, Tooltip, Toolbar, Divider, Icon, Banner, EmptyState
│   │   ├── views/           # GraphView, CodeView, DiffView, TreeView, TableView, SeriesView, Sparkline, TextView, TokenRender
│   │   ├── renderers/       # GraphSurface (SpaceGraphJS), Graph3D (Three), Notebook, CytoscapeAdapter (2D backend)
│   │   ├── overlays/        # Artifact, ToolApproval
│   │   ├── framework/       # ComposerFocus, AspectPanel, WorkspaceHUD
│   │   └── fractal/         # FractalWorkspaceRenderer (SpaceGraphJS world)
│   ├── ui-contract/         # Types only (ViewSpec, WorkspaceGraph, registries, modulation) — unchanged
│   └── ui-server/           # NEW: HTTP/WS server, protocol, handlers, projection
├── observe/                 # Unchanged
└── ... (other root packages)
```

**Key consolidations vs. original plan**:
- ❌ No separate `ui-backend` package — renderers live in `ui-components/renderers` + `fractal/`
- ❌ No separate `ui-app` package — main app stays in `ui` (renamed/refactored in place)
- ✅ `ui-shell` → merged into `ui-components/primitives`
- ✅ `ui-backend-2d` + `ui-backend-fractal` → merged into `ui-components/renderers` + `fractal/`
- ✅ `ui/spacegraphjs7` → removed, GitHub dependency via catalog

---

## ⚡ Execution Strategy: 4 Parallel Workstreams (5 Weeks)

| Workstream | Weeks | Owner | Deliverable |
|------------|-------|-------|-------------|
| **WS1: Foundation** | 1 | 1 dev | pnpm catalogs, shared configs (TS, Vite, Biome), SpaceGraphJS pinned, `ui-components` scaffold |
| **WS2: Component Extraction** | 1–4 | 2 devs | Migrate all components from `ui` + `ui-shell` → `ui-components` (Lit 3 + Signals + Tailwind 4) |
| **WS3: SpaceGraphJS Integration** | 1–3 | 1 dev | Map imports, create adapter layer, remove `spacegraphjs7`, update fractal renderer |
| **WS4: Server & App Consolidation** | 2–5 | 1 dev | Extract `ui-server`, unify Vite config in `ui`, standard scripts, remove old packages |

**Testing & Docs**: Integrated into each workstream (not a separate phase). Each component gets tests + stories as it's migrated.

---

## 📋 Workstream Details

### WS1: Foundation (Week 1)

#### 1.1 pnpm Catalogs (`pnpm-workspace.yaml`)
```yaml
catalog:
  # Build & Tooling
  typescript: "7.0.2"
  vite: "^8.4.1"
  "@rolldown/vite-plugin": "^1.0.0"
  tsdown: "^0.5.0"
  tsx: "^4.23.15"
  turbo: "^2.11.13"

  # Testing
  vitest: "^5.1.2"
  "@vitest/coverage-v8": "^5.1.2"
  "@playwright/test": "^1.65.2"
  "@axe-core/playwright": "^4.10.0"

  # Framework
  lit: "^3.3.3"
  "@lit/reactive": "^1.0.0"
  "@lit/context": "^1.1.0"

  # Styling
  tailwindcss: "^4.1.0"
  "@tailwindcss/typography": "^0.5.16"
  "@tailwindcss/forms": "^0.5.10"
  lightningcss: "^1.29.0"

  # State
  "@preact/signals": "^2.0.0"
  "@tanstack/store": "^0.7.0"
  zod: "^4.6.7"

  # Visualization
  three: "^0.187.0"
  "three-mesh-bvh": "^0.10.0"
  cytoscape: "^3.35.0"
  "chart.js": "^4.6.2"
  "chartjs-adapter-date-fns": "^3.0.0"
  gsap: "^3.15.1"

  # Utilities
  date-fns: "^4.1.0"
  "date-fns-tz": "^3.0.0"
  marked: "^18.4.0"
  dompurify: "^3.5.1"
  "isomorphic-dompurify": "^2.0.0"
  katex: "^0.19.1"
  onnxruntime-web: "^1.31.1"

  # Server
  ws: "^8.23.1"
  hono: "^4.12.0"

  # Lint/Format
  "@biomejs/biome": "^2.2.0"
  "typescript-eslint": "^8.69.0"

catalogs:
  spacegraphjs:
    spacegraphjs: "github:autonull/spacegraphjs#<COMMIT_SHA>"
```

#### 1.2 Shared Configs (create in Week 1, use immediately)
- `packages/tsconfig/base.json` — TS 7 strict + `isolatedDeclarations` + `verbatimModuleSyntax`
- `packages/tsconfig/client.json` — extends base, bundler module resolution, Lit JSX
- `packages/tsconfig/server.json` — extends base, NodeNext
- `packages/vite-config/base.ts` — Vite + Rolldown + Tailwind 4 + Lightning CSS + manual chunks
- `biome.json` (root) — lint + format + import sorting

#### 1.3 Scaffold `ui-components`
```bash
mkdir -p packages/ui-components/src/{primitives,views,renderers,overlays,framework,fractal}
```
- `package.json`: `@senars/ui-components`, exports all subpaths, deps from catalog
- `vitest.config.ts`: extends shared, browser mode enabled
- `.storybook/`: Storybook 11 config for Web Components

#### 1.4 Pin SpaceGraphJS
```bash
SHA=$(git ls-remote https://github.com/autonull/spacegraphjs.git main | cut -f1)
# Update pnpm-workspace.yaml catalogs.spacegraphjs.spacegraphjs
pnpm install --filter @senars/ui-components
```

---

### WS2: Component Extraction (Weeks 1–4, Parallel)

**Principle**: Migrate one component at a time — write test + story, migrate, delete old, update imports.

#### Priority Order (High → Low Impact)
| Week | Components | Source | Target |
|------|------------|--------|--------|
| 1 | **Primitives** (Button, Panel, Input, Icon, Badge, Spinner, Tooltip, Toolbar, Divider, Banner, EmptyState) | `ui-shell` + `ui/src/client/components/primitives` | `ui-components/primitives` |
| 1–2 | **Views** (GraphView, CodeView, DiffView, TreeView, TableView, SeriesView, Sparkline, TextView, TokenRender) | `ui/src/client/components/views` | `ui-components/views` |
| 2–3 | **Renderers** (GraphSurface, Graph3D, Notebook, CytoscapeAdapter) | `ui/src/client/components/renderers` | `ui-components/renderers` |
| 3 | **Fractal** (FractalWorkspaceRenderer) | `ui-backend-fractal` + `ui/src/client/spacegraph` | `ui-components/fractal` |
| 3–4 | **Overlays** (Artifact, ToolApproval) | `ui/src/client/components/overlays` | `ui-components/overlays` |
| 4 | **Framework** (ComposerFocus, AspectPanel, WorkspaceHUD) | `ui/src/client/components` | `ui-components/framework` |

#### Modern Component Template (Lit 3 + Signals + Tailwind 4)
```ts
// packages/ui-components/src/primitives/button.ts
import { LitElement, html, css } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { signal } from '@preact/signals';
import { classMap } from 'lit/directives/class-map.js';

@customElement('sg-button')
export class Button extends LitElement {
  static styles = css`
    :host { display: inline-flex; }
    button {
      @apply inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2
             font-medium transition-colors focus-visible:outline-none
             focus-visible:ring-2 focus-visible:ring-offset-2
             disabled:opacity-50 disabled:cursor-not-allowed;
    }
    .primary { @apply bg-blue-600 text-white hover:bg-blue-700 focus-visible:ring-blue-500; }
    .secondary { @apply bg-gray-100 text-gray-900 hover:bg-gray-200 focus-visible:ring-gray-500 dark:bg-gray-800 dark:text-gray-100 dark:hover:bg-gray-700; }
    .ghost { @apply bg-transparent hover:bg-gray-100 focus-visible:ring-gray-500 dark:hover:bg-gray-800; }
    .loading { @apply relative pr-8; }
    .spinner { @apply absolute right-3 h-4 w-4 animate-spin text-current; }
  `;

  @property({ type: String }) variant: 'primary' | 'secondary' | 'ghost' = 'primary';
  @property({ type: Boolean }) disabled = false;
  @property({ type: Boolean }) loading = false;
  private _pressed = signal(false);

  render() {
    return html`
      <button
        class=${classMap({ [this.variant]: true, loading: this.loading })}
        ?disabled=${this.disabled || this.loading}
        @mousedown=${() => (this._pressed.value = true)}
        @mouseup=${() => (this._pressed.value = false)}
        @mouseleave=${() => (this._pressed.value = false)}
        @click=${(e: Event) => this.dispatchEvent(new CustomEvent('sg-click', { detail: e }))}
      >
        ${this.loading
          ? html`<svg class="spinner" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" fill="none" stroke-dasharray="30 60" stroke-linecap="round"/></svg>`
          : html`<slot></slot>`}
      </button>
    `;
  }
}
```

#### Per-Component Checklist
- [ ] Create `*.ts` in `ui-components` with modern template
- [ ] Write `*.test.ts` (unit) + `*.test.browser.ts` (DOM)
- [ ] Write `*.stories.ts` (Storybook with controls + a11y)
- [ ] Run `pnpm test:unit --filter ui-components` + `pnpm test:e2e --filter ui-components`
- [ ] Update all imports in `ui` to `@senars/ui-components/...`
- [ ] Delete old file from `ui-shell` or `ui`
- [ ] Verify no broken imports (`pnpm typecheck`)

---

### WS3: SpaceGraphJS Integration (Weeks 1–3, Parallel)

#### 3.1 Import Mapping (Week 1)
| Local Path | Upstream Export |
|------------|-----------------|
| `spacegraphjs7/src/core` | `spacegraphjs/core` |
| `spacegraphjs7/src/layout` | `spacegraphjs/layout` |
| `spacegraphjs7/src/renderer` | `spacegraphjs/renderer` |
| `spacegraphjs7/src/plugins/mermaid` | `spacegraphjs/plugins/mermaid` |
| `spacegraphjs7/src/nodes` | `spacegraphjs/nodes` |
| `spacegraphjs7/src/edges` | `spacegraphjs/edges` |
| `spacegraphjs7/src/composer` | `spacegraphjs/composer` |
| `spacegraphjs7/src/window-manager` | `spacegraphjs/window-manager` |
| `spacegraphjs7/src/navigation` | `spacegraphjs/navigation` |
| `spacegraphjs7/src/controls` | `spacegraphjs/controls` |
| `spacegraphjs7/src/overlays` | `spacegraphjs/overlays` |
| `spacegraphjs7/src/activity` | `spacegraphjs/activity` |
| `spacegraphjs7/src/world` | `spacegraphjs/world` |
| `spacegraphjs7/src/spacegraph-renderer` | `spacegraphjs/spacegraph-renderer` |

#### 3.2 Adapter Layer (Week 2)
`packages/ui-components/src/renderers/graph-surface.ts`:
```ts
import { LitElement, html } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { signal } from '@preact/signals';
import {
  SpaceGraphViewport,
  createGraph,
  LayoutRegistry,
  MermaidPlugin,
  NodePlugin,
  EdgePlugin,
  type GraphModel,
  type ViewportConfig,
} from 'spacegraphjs';

@customElement('sg-graph-surface')
export class GraphSurface extends LitElement {
  @property({ type: Object }) config!: ViewportConfig;
  @property({ type: Object }) model!: GraphModel;
  @state() private viewport = signal<SpaceGraphViewport | null>(null);

  connectedCallback() {
    super.connectedCallback();
    this.initViewport();
  }

  private initViewport() {
    const vp = new SpaceGraphViewport(this.renderRoot.querySelector('#canvas')!, {
      ...this.config,
      plugins: [MermaidPlugin, NodePlugin, EdgePlugin],
    });
    vp.graph.load(this.model);
    this.viewport.value = vp;
  }

  render() {
    return html`<canvas id="canvas" part="canvas"></canvas>`;
  }
}

export { SpaceGraphViewport, createGraph, LayoutRegistry, MermaidPlugin };
```

#### 3.3 Fractal Renderer (Week 3)
`packages/ui-components/src/fractal/fractal-workspace-renderer.ts`:
```ts
import { World, SpaceGraphRenderer } from 'spacegraphjs';
import { FractalWorkspaceConfig } from '@senars/ui-contract';

export class FractalWorkspaceRenderer {
  private world: World;
  private renderer: SpaceGraphRenderer;

  constructor(config: FractalWorkspaceConfig) {
    this.world = new World(config.worldOptions);
    this.renderer = new SpaceGraphRenderer(this.world, config.rendererOptions);
  }

  render(container: HTMLElement) {
    this.renderer.mount(container);
  }

  updateModel(model: GraphModel) {
    this.world.load(model);
  }
}
```

#### 3.4 Remove `spacegraphjs7` (Week 3)
```bash
rm -rf ui/spacegraphjs7
# Remove from pnpm-workspace.yaml, ui/package.json
pnpm install
pnpm typecheck
pnpm test:unit
```

---

### WS4: Server & App Consolidation (Weeks 2–5)

#### 4.1 Extract `ui-server` (Week 2)
```bash
mkdir -p packages/ui-server/src/{protocol,handlers,projection,scenarios}
mv ui/src/server/* packages/ui-server/src/
```
- `package.json`: `@senars/ui-server`, exports, scripts (`dev`, `build`, `start`, `typecheck`, `test:unit`)
- `tsconfig.json`: extends `@senars/tsconfig/server`
- `vitest.config.ts`: extends shared (Node env)

#### 4.2 Unify Vite Config in `ui` (Week 3)
`ui/vite.config.ts` → extends `packages/vite-config/base.ts`:
```ts
import { mergeConfig } from 'vite';
import baseConfig from '@senars/vite-config/base';
import tailwindcss from '@tailwindcss/vite';

export default mergeConfig(baseConfig, {
  plugins: [tailwindcss()],
  resolve: {
    alias: {
      '@senars/ui-components': '/packages/ui-components/src',
      '@senars/ui-contract': '/packages/ui-contract/src',
      '@senars/ui-server': '/packages/ui-server/src',
    },
  },
});
```

`ui/vite.config.dev.ts` / `ui/vite.config.prod.ts` — dev/prod overrides (Rolldown in prod).

#### 4.3 Standardize Scripts (Week 3)
```json
// ui/package.json
{
  "scripts": {
    "dev": "vite --config vite.config.dev.ts",
    "dev:host": "vite --config vite.config.dev.ts --host",
    "build": "vite build --config vite.config.prod.ts",
    "build:test": "vite build --mode test --config vite.config.prod.ts",
    "preview": "vite preview --config vite.config.prod.ts",
    "typecheck": "tsc --noEmit --isolatedDeclarations --verbatimModuleSyntax",
    "test:unit": "vitest run --coverage",
    "test:e2e": "playwright test",
    "test:a11y": "playwright test --grep @a11y",
    "lint": "biome check --apply-unsafe .",
    "format": "biome format --write .",
    "check": "pnpm typecheck && pnpm lint && pnpm test:unit",
    "storybook": "storybook dev -p 6006"
  }
}
```

#### 4.4 Root Turbo + Scripts (Week 4)
```json
// turbo.json
{
  "$schema": "https://turbo.build/schema.json",
  "pipeline": {
    "dev": { "cache": false, "persistent": true },
    "build": { "dependsOn": ["^build"], "outputs": ["dist/**"] },
    "typecheck": { "dependsOn": ["^build"] },
    "test:unit": { "dependsOn": ["build"], "outputs": ["coverage/**"] },
    "test:e2e": { "dependsOn": ["build"], "cache": false },
    "lint": { "outputs": [] },
    "check": { "dependsOn": ["build", "typecheck", "lint", "test:unit"] }
  },
  "globalEnv": ["NODE_ENV"],
  "globalDependencies": ["pnpm-lock.yaml", "pnpm-workspace.yaml"]
}
```

```json
// Root package.json scripts
{
  "scripts": {
    "dev:ui": "pnpm --filter ui dev",
    "dev:ui:host": "pnpm --filter ui dev:host",
    "dev:ui-server": "pnpm --filter ui-server dev",
    "build:ui": "pnpm --filter ui build",
    "build:ui:all": "pnpm -r --filter \"@senars/ui-*\" build",
    "start:ui": "pnpm --filter ui-server start & pnpm --filter ui preview",
    "test:ui": "pnpm -r --filter \"@senars/ui-*\" test:unit",
    "test:ui:e2e": "pnpm --filter ui test:e2e",
    "test:ui:a11y": "pnpm --filter ui test:a11y",
    "typecheck:ui": "pnpm -r --filter \"@senars/ui-*\" typecheck",
    "lint:ui": "pnpm -r --filter \"@senars/ui-*\" lint",
    "format:ui": "pnpm -r --filter \"@senars/ui-*\" format",
    "check:ui": "pnpm -r --filter \"@senars/ui-*\" check",
    "storybook:ui": "pnpm --filter ui-components storybook",
    "update:catalog": "pnpm up -Lri --workspace --catalog",
    "update:spacegraphjs": "bash scripts/update-spacegraphjs.sh"
  }
}
```

#### 4.5 Cleanup (Week 5)
```bash
# Remove old packages
rm -rf ui-shell ui-backend-2d ui-backend-fractal
# Remove from pnpm-workspace.yaml
# Archive TODO1-10 to docs/archive/
# Update .gitignore, .npmrc, turbo.json
# Remove old tsup.config.ts, vite.aliases.ts
```

---

## 🧪 Testing Strategy (Integrated, Not Phased)

| Layer | Tool | When | Coverage Target |
|-------|------|------|-----------------|
| **Unit** | Vitest 5 (happy-dom) | Per component (WS2) | 80% lines/functions, 70% branches |
| **DOM/Component** | Vitest 5 (browser: Playwright) | Per component (WS2) | All interactive primitives |
| **Integration** | Playwright (E2E) | Per feature (WS2/WS4) | Critical user flows |
| **Visual Regression** | Playwright + pixelmatch | Per renderer/view (WS2) | All renderers + key views |
| **Accessibility** | axe-core + Playwright | Per primitive (WS2) | WCAG 2.1 AA, zero violations |
| **Performance** | Vitest bench + Lighthouse CI | Per renderer (WS2/WS3) | <200KB JS, <2s TTI, 60fps |

**CI Pipeline** (GitHub Actions):
```yaml
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - run: pnpm install --frozen-lockfile
      - run: pnpm check:ui          # typecheck + lint + unit
      - run: pnpm test:ui:e2e       # E2E + visual + a11y
      - run: pnpm build:ui:all      # Production builds
```

---

## 📋 Definition of Done (Per Workstream)

### WS1: Foundation ✅
- [ ] pnpm catalogs configured with all best-in-class deps
- [ ] Shared configs: `tsconfig/base|client|server`, `vite-config/base`, `biome.json`
- [ ] `ui-components` scaffolded with package.json, vitest, Storybook
- [ ] SpaceGraphJS pinned to commit SHA, installable via catalog

### WS2: Component Extraction ✅
- [ ] All 35+ components migrated to `ui-components` (Lit 3 + Signals + Tailwind 4)
- [ ] Each has unit test, browser test, Storybook story
- [ ] Zero duplicate components in `ui` or `ui-shell`
- [ ] All imports in `ui` point to `@senars/ui-components`
- [ ] `pnpm typecheck` + `pnpm test:unit` + `pnpm test:e2e` pass for `ui-components`

### WS3: SpaceGraphJS ✅
- [ ] All imports mapped to upstream exports
- [ ] `GraphSurface` adapter working with SpaceGraphJS from GitHub
- [ ] `FractalWorkspaceRenderer` working with upstream `world` + `spacegraph-renderer`
- [ ] `ui/spacegraphjs7` removed, no references remain
- [ ] BundleViz (Mermaid plugin) works end-to-end

### WS4: Server & App ✅
- [ ] `ui-server` package extracted, builds, tests pass
- [ ] `ui` uses unified Vite config (extends shared), Rolldown in prod
- [ ] Root scripts: `dev:ui`, `build:ui`, `start:ui`, `check:ui` work
- [ ] Old packages removed: `ui-shell`, `ui-backend-2d`, `ui-backend-fractal`
- [ ] `pnpm build:ui:all` succeeds for all `@senars/ui-*` packages

---

## 📅 Consolidated Timeline

| Week | WS1: Foundation | WS2: Components | WS3: SpaceGraphJS | WS4: Server/App |
|------|-----------------|-----------------|-------------------|-----------------|
| 1 | Catalogs, shared configs, scaffold, pin SGJS | **Start**: Primitives (11) | Import mapping, adapter design | — |
| 2 | — | **Finish**: Primitives, **Start**: Views (9) | Adapter implementation, GraphSurface | Extract `ui-server` |
| 3 | — | **Finish**: Views, **Start**: Renderers (4) + Fractal | Fractal renderer, remove `spacegraphjs7` | Unify Vite config in `ui` |
| 4 | — | **Finish**: Renderers, Overlays (2), Framework (3) | — | Standard scripts, root Turbo |
| 5 | — | Polish, fix follow-ups | — | Cleanup, remove old packages |

**Total: 5 weeks** (vs. 7 sequential) with 4 parallel workstreams.

---

## 🔗 Key Files to Create/Modify

| File | Purpose |
|------|---------|
| `pnpm-workspace.yaml` | Catalogs + workspace packages |
| `packages/tsconfig/base.json` | TS 7 strict config |
| `packages/tsconfig/client.json` | Client TS config (bundler, Lit JSX) |
| `packages/tsconfig/server.json` | Server TS config (NodeNext) |
| `packages/vite-config/base.ts` | Shared Vite + Rolldown + Tailwind 4 |
| `biome.json` | Root lint + format |
| `packages/ui-components/package.json` | Component library package |
| `packages/ui-components/src/**/*.ts` | All migrated components |
| `packages/ui-server/package.json` | Server package |
| `ui/vite.config.ts` | App Vite config (extends shared) |
| `turbo.json` | Turbo pipeline |
| `scripts/update-spacegraphjs.sh` | Pin update script |

---

## ⚠️ Risk Mitigation

| Risk | Mitigation |
|------|------------|
| SpaceGraphJS upstream breaking changes | Pin to SHA; monthly update script; test in CI |
| Lit 3 migration complexity | Migrate primitives first (simplest); use codemods for decorators |
| Tailwind 4 migration | Run `npx @tailwindcss/upgrade` on `ui` styles; test visually |
| Bundle size regression | `rollup-plugin-visualizer` in CI; fail if >200KB |
| Parallel workstream conflicts | Daily sync; `ui-components` is only shared write target; use feature flags |
| Test flakiness | Retry in CI; separate unit (fast) from browser/E2E (slow) |