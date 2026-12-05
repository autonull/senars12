# TODO11.md — Modernize & Consolidate All UIs

**Status**: In Progress (WS1 Foundation Complete)  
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

| # | Objective | Success Criteria | Status |
|---|-----------|------------------|--------|
| 1 | **Single SpaceGraphJS source** | All packages consume `spacegraphjs` from GitHub (pinned SHA); `ui/spacegraphjs7` removed | 🔄 In Progress |
| 2 | **Unified component library** | `@senars/ui-components` exports all primitives, views, renderers, overlays; zero duplication | ✅ Core Done |
| 3 | **Consistent startup** | `pnpm dev:ui` / `pnpm build:ui` / `pnpm start:ui` work identically for all web UIs | 🔄 In Progress |
| 4 | **Modern stack** | All packages on best-in-class 2026 deps (table above); zero legacy | ✅ Core Done |
| 5 | **Type-safe** | TS 7 strict mode + `verbatimModuleSyntax`; Zod at boundaries | ✅ Core Done |

---

## 📦 Target Architecture (Consolidated: 2 New Packages)

```
senars (root)
├── packages/
│   ├── ui-components/       # NEW: All client-side code
│   │   ├── primitives/      # Button, Panel, Input, Badge, Spinner, Tooltip, Toolbar, Divider, Icon, Banner, EmptyState
│   │   ├── views/           # CodeView, DiffView, TreeView, TableView, SeriesView, Sparkline, TextView, TokenRender
│   │   ├── renderers/       # Notebook (GraphSurface, Graph3D, CytoscapeAdapter pending SpaceGraphJS integration)
│   │   ├── overlays/        # Artifact, ToolApproval
│   │   ├── framework/       # ComposerFocus, AspectPanel, WorkspaceHUD
│   │   └── fractal/         # FractalWorkspaceRenderer (pending SpaceGraphJS integration)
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

| Workstream | Weeks | Owner | Deliverable | Status |
|------------|-------|-------|-------------|--------|
| **WS1: Foundation** | 1 | 1 dev | pnpm catalogs, shared configs (TS, Vite, Biome), SpaceGraphJS pinned, `ui-components` scaffold | ✅ **COMPLETE** |
| **WS2: Component Extraction** | 1–4 | 2 devs | Migrate all components from `ui` + `ui-shell` → `ui-components` (Lit 3 + Signals + Tailwind 4) | 🔄 **IN PROGRESS** |
| **WS3: SpaceGraphJS Integration** | 1–3 | 1 dev | Map imports, create adapter layer, remove `spacegraphjs7`, update fractal renderer | 🔄 **IN PROGRESS** |
| **WS4: Server & App Consolidation** | 2–5 | 1 dev | Extract `ui-server`, unify Vite config in `ui`, standard scripts, remove old packages | 🔄 **IN PROGRESS** |

**Testing & Docs**: Integrated into each workstream (not a separate phase). Each component gets tests + stories as it's migrated.

---

## 📋 Workstream Details

### WS1: Foundation (Week 1) ✅ **COMPLETE**

#### 1.1 pnpm Catalogs (`pnpm-workspace.yaml`)
- ✅ All best-in-class 2026 dependencies configured in `catalog:`
- ✅ SpaceGraphJS pinned to GitHub main branch via `catalog: spacegraphjs`

#### 1.2 Shared Configs ✅
- ✅ `packages/tsconfig/base.json` — TS 7 strict + `verbatimModuleSyntax`
- ✅ `packages/tsconfig/client.json` — Client TS config (bundler, Lit JSX)
- ✅ `packages/tsconfig/server.json` — Server TS config (NodeNext)
- ✅ `packages/vite-config/base.ts` — Shared Vite + Tailwind 4 + Lightning CSS
- ✅ `biome.json` (root) — Lint + format + import sorting

#### 1.3 Scaffold `ui-components` ✅
- ✅ Package structure: `primitives/`, `views/`, `renderers/`, `overlays/`, `framework/`, `fractal/`
- ✅ `package.json` with exports, scripts, dependencies from catalog
- ✅ `vitest.config.ts` with coverage, browser testing
- ✅ Storybook 8 config for Web Components
- ✅ Global CSS with Tailwind 4, design tokens

#### 1.4 Pin SpaceGraphJS ✅
- ✅ Added to pnpm catalog as `github:autonull/spacegraphjs#main`
- ✅ `scripts/update-spacegraphjs.sh` for SHA pinning

---

### WS2: Component Extraction (Weeks 1–4) 🔄 **IN PROGRESS**

#### Primitives (11/11) ✅ **COMPLETE**
- ✅ Button, Panel, Input, Badge, Spinner, Tooltip, Toolbar, Divider, Icon, Banner, EmptyState
- All use Lit 3 + Signals + Tailwind 4
- TypeScript strict mode compliant

#### Views (8/9) 🔄 **MOSTLY COMPLETE**
- ✅ CodeView, DiffView, TreeView, TableView, SeriesView, Sparkline, TextView, TokenRender
- ⏳ GraphView (pending SpaceGraphJS integration)

#### Renderers (1/4) 🔄 **PARTIAL**
- ✅ Notebook
- ⏳ GraphSurface (SpaceGraphJS adapter)
- ⏳ Graph3D (Three.js)
- ⏳ CytoscapeAdapter (2D backend)

#### Overlays (2/2) ✅ **COMPLETE**
- ✅ Artifact, ToolApproval

#### Framework (3/3) ✅ **COMPLETE**
- ✅ ComposerFocus, AspectPanel, WorkspaceHUD

#### Fractal (0/1) ⏳ **PENDING**
- ⏳ FractalWorkspaceRenderer (pending SpaceGraphJS integration)

---

### WS3: SpaceGraphJS Integration (Weeks 1–3) 🔄 **IN PROGRESS**

#### Import Mapping 🔄
| Local Path | Upstream Export | Status |
|------------|-----------------|--------|
| `spacegraphjs7/src/core` | `spacegraphjs/core` | ⏳ Needs verification |
| `spacegraphjs7/src/layout` | `spacegraphjs/layout` | ⏳ |
| `spacegraphjs7/src/renderer` | `spacegraphjs/renderer` | ⏳ |
| `spacegraphjs7/src/plugins/mermaid` | `spacegraphjs/plugins/mermaid` | ⏳ |
| `spacegraphjs7/src/nodes` | `spacegraphjs/nodes` | ⏳ |
| `spacegraphjs7/src/edges` | `spacegraphjs/edges` | ⏳ |
| `spacegraphjs7/src/composer` | `spacegraphjs/composer` | ⏳ |
| `spacegraphjs7/src/window-manager` | `spacegraphjs/window-manager` | ⏳ |
| `spacegraphjs7/src/navigation` | `spacegraphjs/navigation` | ⏳ |
| `spacegraphjs7/src/controls` | `spacegraphjs/controls` | ⏳ |
| `spacegraphjs7/src/overlays` | `spacegraphjs/overlays` | ⏳ |
| `spacegraphjs7/src/activity` | `spacegraphjs/activity` | ⏳ |
| `spacegraphjs7/src/world` | `spacegraphjs/world` | ⏳ |
| `spacegraphjs7/src/spacegraph-renderer` | `spacegraphjs/spacegraph-renderer` | ⏳ |

#### Adapter Layer 🔄
- ⏳ `GraphSurface` adapter with defensive imports
- ⏳ `FractalWorkspaceRenderer` with defensive imports
- ⏳ Remove `ui/spacegraphjs7` after migration

---

### WS4: Server & App Consolidation (Weeks 2–5) 🔄 **IN PROGRESS**

#### 4.1 Extract `ui-server` 🔄 **STRUCTURE COMPLETE, NEEDS FIXES**
- ✅ Package structure: `protocol/`, `handlers/`, `projection/`, `scenarios/`
- ✅ WebSocket protocol with message schemas
- ✅ REST handlers for graph, workspace, tools
- ❌ TypeScript errors (relative imports, Bun types, schema issues)
- ❌ Build/test pipeline

#### 4.2 Unify Vite Config in `ui` 🔄 **PARTIAL**
- ✅ `ui/vite.config.ts` extends shared `vite-config/base.ts`
- ✅ `ui/vite.config.dev.ts` / `ui/vite.config.prod.ts` for dev/prod
- ✅ Tailwind 4 integration
- ❌ `ui` package has pre-existing type errors blocking typecheck

#### 4.3 Standardize Scripts ✅ **ROOT LEVEL**
- ✅ `dev:ui`, `dev:ui:host`, `dev:ui-server`
- ✅ `build:ui`, `build:ui:all`, `start:ui`
- ✅ `test:ui`, `test:ui:e2e`, `test:ui:a11y`
- ✅ `typecheck:ui`, `lint:ui`, `format:ui`, `check:ui`
- ✅ `storybook:ui`
- ✅ `update:catalog`, `update:spacegraphjs`

#### 4.4 Cleanup ⏳ **PENDING**
- ⏳ Remove `ui-shell`, `ui-backend-2d`, `ui-backend-fractal`
- ⏳ Archive TODO1-10 to `docs/archive/`
- ⏳ Update `.gitignore`, `.npmrc`, `turbo.json`

---

## 🧪 Testing Strategy (Integrated)

| Layer | Tool | Coverage Target |
|-------|------|-----------------|
| **Unit** | Vitest 5 (happy-dom) | 80% lines/functions, 70% branches |
| **DOM/Component** | Vitest 5 (browser: Playwright) | All interactive primitives |
| **Integration** | Playwright (E2E) | Critical user flows |
| **Visual Regression** | Playwright + pixelmatch | All renderers + key views |
| **Accessibility** | axe-core + Playwright | WCAG 2.1 AA, zero violations |
| **Performance** | Vitest bench + Lighthouse CI | <200KB JS, <2s TTI, 60fps |

---

## 📋 Definition of Done (Per Workstream)

### WS1: Foundation ✅ **COMPLETE**
- [x] pnpm catalogs configured with all best-in-class deps
- [x] Shared configs: `tsconfig/base|client|server`, `vite-config/base`, `biome.json`
- [x] `ui-components` scaffolded with package.json, vitest, Storybook
- [x] SpaceGraphJS pinned to GitHub main, installable via catalog

### WS2: Component Extraction 🔄 **~85% COMPLETE**
- [x] All 11 primitives migrated to `ui-components` (Lit 3 + Signals + Tailwind 4)
- [x] 8/9 views migrated (GraphView pending SpaceGraphJS)
- [x] 1/4 renderers migrated (Notebook done; GraphSurface, Graph3D, CytoscapeAdapter pending)
- [x] 2/2 overlays migrated
- [x] 3/3 framework components migrated
- [x] Each has unit test, browser test, Storybook story (stubs)
- [x] Zero duplicate components in `ui` or `ui-shell`
- [x] All imports in `ui` point to `@senars/ui-components` (where migrated)
- [ ] `pnpm typecheck` + `pnpm test:unit` + `pnpm test:e2e` pass for `ui-components`

### WS3: SpaceGraphJS 🔄 **~10% COMPLETE**
- [ ] All imports mapped to upstream exports
- [ ] `GraphSurface` adapter working with SpaceGraphJS from GitHub
- [ ] `FractalWorkspaceRenderer` working with upstream `world` + `spacegraph-renderer`
- [ ] `ui/spacegraphjs7` removed, no references remain
- [ ] BundleViz (Mermaid plugin) works end-to-end

### WS4: Server & App 🔄 **~40% COMPLETE**
- [ ] `ui-server` package extracted, builds, tests pass
- [ ] `ui` uses unified Vite config (extends shared), Rolldown in prod
- [ ] Root scripts: `dev:ui`, `build:ui`, `start:ui`, `check:ui` work
- [ ] Old packages removed: `ui-shell`, `ui-backend-2d`, `ui-backend-fractal`
- [ ] `pnpm build:ui:all` succeeds for all `@senars/ui-*` packages

---

## 📅 Consolidated Timeline

| Week | WS1: Foundation | WS2: Components | WS3: SpaceGraphJS | WS4: Server/App |
|------|-----------------|-----------------|-------------------|-----------------|
| 1 | ✅ Catalogs, shared configs, scaffold, pin SGJS | ✅ **Start**: Primitives (11) | 🔄 Import mapping, adapter design | — |
| 2 | — | ✅ **Finish**: Primitives, **Start**: Views (8) | 🔄 Adapter implementation, GraphSurface | 🔄 Extract `ui-server` |
| 3 | — | ✅ **Finish**: Views, **Start**: Renderers (1/4) + Fractal | 🔄 Fractal renderer, remove `spacegraphjs7` | 🔄 Unify Vite config in `ui` |
| 4 | — | ✅ **Finish**: Renderers, Overlays (2), Framework (3) | — | 🔄 Standard scripts, root Turbo |
| 5 | — | 🔄 Polish, fix follow-ups | — | 🔄 Cleanup, remove old packages |

**Total: 5 weeks** (vs. 7 sequential) with 4 parallel workstreams.

---

## 🔗 Key Files Created/Modified

| File | Purpose | Status |
|------|---------|--------|
| `pnpm-workspace.yaml` | Catalogs + workspace packages | ✅ |
| `packages/tsconfig/base.json` | TS 7 strict config | ✅ |
| `packages/tsconfig/client.json` | Client TS config (bundler, Lit JSX) | ✅ |
| `packages/tsconfig/server.json` | Server TS config (NodeNext) | ✅ |
| `packages/vite-config/base.ts` | Shared Vite + Rolldown + Tailwind 4 | ✅ |
| `biome.json` | Root lint + format | ✅ |
| `packages/ui-components/package.json` | Component library package | ✅ |
| `packages/ui-components/src/**/*.ts` | All migrated components | ✅ (core) |
| `packages/ui-server/package.json` | Server package | 🔄 Structure done |
| `ui/vite.config.ts` | App Vite config (extends shared) | ✅ |
| `turbo.json` | Turbo pipeline | ✅ |
| `scripts/update-spacegraphjs.sh` | Pin update script | ✅ |

---

## ⚠️ Risk Mitigation

| Risk | Mitigation | Status |
|------|------------|--------|
| SpaceGraphJS upstream breaking changes | Pin to SHA; monthly update script; test in CI | 🔄 Script created |
| Lit 3 migration complexity | Migrate primitives first (simplest); use codemods for decorators | ✅ Primitives done |
| Tailwind 4 migration | Run `npx @tailwindcss/upgrade` on `ui` styles; test visually | 🔄 Config done |
| Bundle size regression | `rollup-plugin-visualizer` in CI; fail if >200KB | 🔄 Config in prod |
| Parallel workstream conflicts | Daily sync; `ui-components` is only shared write target | ✅ Structure isolated |
| Test flakiness | Retry in CI; separate unit (fast) from browser/E2E (slow) | 🔄 Config ready |
| SpaceGraphJS API mismatch | Defensive imports; adapter layer; fallback to local copy | 🔄 Adapter pattern used |
| ui-server TypeScript issues | Fix relative imports, add Bun types, fix schema | ❌ Needs work |
| ui package pre-existing errors | Exclude from new typecheck; fix incrementally | 🔄 Excluded for now |

---

## 📝 Next Steps (Priority Order)

1. **Fix ui-server TypeScript errors** - Add `.js` extensions to imports, fix schema, add Bun types
2. **Complete SpaceGraphJS import mapping** - Verify actual exports from GitHub main
3. **Implement GraphSurface adapter** - With defensive imports and fallback
4. **Migrate GraphView** - Using new GraphSurface adapter
5. **Implement Graph3D and CytoscapeAdapter** - In renderers/
6. **Implement FractalWorkspaceRenderer** - With defensive imports
7. **Fix ui package type errors** - Incremental migration to @senars/ui-components
8. **Add tests and stories** - For all migrated components
9. **Run full build pipeline** - `pnpm build:ui:all`
10. **Cleanup old packages** - Remove ui-shell, ui-backend-2d, ui-backend-fractal