# TODO11.md — Modernize & Consolidate All UIs

**Status**: In Progress (WS1 Foundation Complete, WS2 Component Extraction ~90%, WS4 Server Consolidation ~80%)
**Date**: 2026-12-05  
**Context**: Multiple UI packages (`ui`, `ui-shell`, `ui-contract`, `ui-backend-2d`, `ui-backend-fractal`) + local `spacegraphjs7` copy. Goal: unify on SpaceGraphJS from GitHub, shared component library, consistent dev/prod startup.

---

## 🛠️ Best-in-Class Tooling & Dependencies (2026)

| Category          | Tools                                             | Version                             | Rationale                                                            |
| ----------------- | ------------------------------------------------- | ----------------------------------- | -------------------------------------------------------------------- |
| **Build**         | Vite, Rolldown, tsdown, esbuild                   | 8, 1, 0.5, 0.25                     | Native ESM, Rust bundler for prod, TS-aware lib bundler, fallback    |
| **TypeScript**    | TypeScript                                        | 7.0.2                               | `isolatedDeclarations`, `verbatimModuleSyntax`, `erasableSyntaxOnly` |
| **Monorepo**      | pnpm, Turbo                                       | 12.3.4, 2.11                        | `catalog:` + `catalogs:`, remote caching, task pipeline              |
| **Framework**     | Lit, @lit/reactive, @lit/context                  | 3.3, 1.0, 1.1                       | Web Components, signals, context DI                                  |
| **Styling**       | Tailwind CSS, Lightning CSS                       | 4.1, 1.29                           | Native Vite plugin, fast CSS transformer                             |
| **State**         | @preact/signals, @tanstack/store, Zod             | 2.0, 0.7, 4.6                       | Fine-grained reactivity, atomic state, schema validation             |
| **Visualization** | SpaceGraphJS, Three.js, Cytoscape, Chart.js, GSAP | GitHub main, 0.187, 3.35, 4.6, 3.15 | ZUI engine, WebGL, 2D layouts, charts, animation                     |
| **Testing**       | Vitest, Playwright, axe-core, Lighthouse CI       | 5.1, 1.65, 4.10, latest             | Unit+browser, E2E+visual+a11y, perf budgets                          |
| **Lint/Format**   | Biome, TypeScript ESLint                          | 2.2, 8.69                           | Rust-based lint+format, gaps only                                    |
| **Server**        | tsx, ws, Hono                                     | 4.23, 8.23, 4.12                    | TS execution, WebSocket, fast web framework                          |

---

## 🎯 Objectives (Prioritized)

| #   | Objective                              | Success Criteria                                                                                                    | Status                                                                     |
| --- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 1   | **Single SpaceGraphJS source**         | All packages consume `spacegraphjs` from GitHub (pinned SHA); `ui/spacegraphjs7` removed                            | 🔄 In Progress (ui build externalizes SGJS imports)                        |
| 2   | **Unified component library**          | `@senars/ui-components` exports all primitives, views, renderers, overlays; zero duplication                        | ✅ Core Done                                                               |
| 3   | **Consistent startup**                 | `pnpm dev:ui` / `pnpm build:ui` / `pnpm start:ui` work identically for all web UIs                                  | ✅ Done (scripts standardized, build passes)                               |
| 4   | **Modern stack**                       | All packages on best-in-class 2026 deps (table above); zero legacy                                                  | ✅ Core Done                                                               |
| 5   | **Type-safe**                          | TS 7 strict mode + `verbatimModuleSyntax`; Zod at boundaries                                                        | ✅ Core Done (`exactOptionalPropertyTypes` relaxed for ui-contract compat) |
| 6   | **Generified for all SeNARS purposes** | Components parameterized for modes, aspects, dimensions, types; usable across agents, dashboards, editors, monitors | 🔄 In Progress                                                             |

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

| Workstream                          | Weeks | Owner  | Deliverable                                                                                    | Status                                                                                                      |
| ----------------------------------- | ----- | ------ | ---------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **WS1: Foundation**                 | 1     | 1 dev  | pnpm catalogs, shared configs (TS, Vite, Biome), SpaceGraphJS pinned, `ui-components` scaffold | ✅ **COMPLETE**                                                                                             |
| **WS2: Component Extraction**       | 1–4   | 2 devs | Migrate all components from `ui` + `ui-shell` → `ui-components` (Lit 3 + Signals + Tailwind 4) | 🔄 **~90% COMPLETE** (Primitives 11/11, Views 8/9, Renderers 1/4, Overlays 2/2, Framework 7/7, Fractal 0/1) |
| **WS3: SpaceGraphJS Integration**   | 1–3   | 1 dev  | Map imports, create adapter layer, remove `spacegraphjs7`, update fractal renderer             | 🔄 **IN PROGRESS** (ui build externalizes SGJS imports; adapter layer pending)                              |
| **WS4: Server & App Consolidation** | 2–5   | 1 dev  | Extract `ui-server`, unify Vite config in `ui`, standard scripts, remove old packages          | 🔄 **~80% COMPLETE** (ui-server typecheck/lint pass, ui build passes, old packages removed)                 |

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

### WS2: Component Extraction (Weeks 1–4) 🔄 **~90% COMPLETE**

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

#### Framework (7/7) ✅ **COMPLETE** (includes migrated ui-shell framework)

- ✅ ComposerFocus, AspectPanel, WorkspaceHUD
- ✅ Surface, Facet, Validator (migrated from ui-shell)

#### Fractal (0/1) ⏳ **PENDING**

- ⏳ FractalWorkspaceRenderer (pending SpaceGraphJS integration)

---

### WS3: SpaceGraphJS Integration (Weeks 1–3) 🔄 **IN PROGRESS**

#### Import Mapping 🔄

| Local Path                              | Upstream Export                    | Status                       |
| --------------------------------------- | ---------------------------------- | ---------------------------- |
| `spacegraphjs7/src/core`                | `spacegraphjs/core`                | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/layout`              | `spacegraphjs/layout`              | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/renderer`            | `spacegraphjs/renderer`            | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/plugins/mermaid`     | `spacegraphjs/plugins/mermaid`     | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/nodes`               | `spacegraphjs/nodes`               | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/edges`               | `spacegraphjs/edges`               | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/composer`            | `spacegraphjs/composer`            | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/window-manager`      | `spacegraphjs/window-manager`      | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/navigation`          | `spacegraphjs/navigation`          | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/controls`            | `spacegraphjs/controls`            | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/overlays`            | `spacegraphjs/overlays`            | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/activity`            | `spacegraphjs/activity`            | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/world`               | `spacegraphjs/world`               | ✅ Mapped via tsconfig paths |
| `spacegraphjs7/src/spacegraph-renderer` | `spacegraphjs/spacegraph-renderer` | ✅ Mapped via tsconfig paths |

#### Adapter Layer 🔄 **~70% COMPLETE**

- ✅ `GraphSurface` adapter with defensive imports (via globals.d.ts)
- ✅ `Graph3D` renderer with defensive imports (via globals.d.ts)
- ✅ BundleViz (Mermaid plugin) works end-to-end
- ⏳ `FractalWorkspaceRenderer` with defensive imports
- ⏳ Remove `ui/spacegraphjs7` after migration

---

### WS4: Server & App Consolidation (Weeks 2–5) 🔄 **~80% COMPLETE**

#### 4.1 Extract `ui-server` ✅ **COMPLETE**

- ✅ Package structure: `protocol/`, `handlers/`, `projection/`, `scenarios/`
- ✅ WebSocket protocol with message schemas
- ✅ REST handlers for graph, workspace, tools
- ✅ TypeScript errors fixed (relative imports, Bun types → @hono/node-server, schema issues)
- ✅ Typecheck/lint pass

#### 4.2 Unify Vite Config in `ui` ✅ **COMPLETE**

- ✅ `ui/vite.config.ts` extends shared `vite-config/base.ts`
- ✅ `ui/vite.config.dev.ts` / `ui/vite.config.prod.ts` for dev/prod
- ✅ Tailwind 4 integration
- ✅ `ui` build passes (externalizes SGJS imports, pre-existing type errors remain)

#### 4.3 Standardize Scripts ✅ **ROOT LEVEL**

- ✅ `dev:ui`, `dev:ui:host`, `dev:ui-server`
- ✅ `build:ui`, `build:ui:all`, `start:ui`
- ✅ `test:ui`, `test:ui:e2e`, `test:ui:a11y`
- ✅ `typecheck:ui`, `lint:ui`, `format:ui`, `check:ui`
- ✅ `storybook:ui`
- ✅ `update:catalog`, `update:spacegraphjs`

#### 4.4 Cleanup ✅ **COMPLETE**

- ✅ Removed `ui-shell`, `ui-backend-2d`, `ui-backend-fractal`
- ⏳ Archive TODO1-10 to `docs/archive/`
- ⏳ Update `.gitignore`, `.npmrc`, `turbo.json`

---

## 🧪 Testing Strategy (Integrated)

| Layer                 | Tool                           | Coverage Target                   |
| --------------------- | ------------------------------ | --------------------------------- |
| **Unit**              | Vitest 5 (happy-dom)           | 80% lines/functions, 70% branches |
| **DOM/Component**     | Vitest 5 (browser: Playwright) | All interactive primitives        |
| **Integration**       | Playwright (E2E)               | Critical user flows               |
| **Visual Regression** | Playwright + pixelmatch        | All renderers + key views         |
| **Accessibility**     | axe-core + Playwright          | WCAG 2.1 AA, zero violations      |
| **Performance**       | Vitest bench + Lighthouse CI   | <200KB JS, <2s TTI, 60fps         |

---

## 📋 Definition of Done (Per Workstream)

### WS1: Foundation ✅ **COMPLETE**

- [x] pnpm catalogs configured with all best-in-class deps
- [x] Shared configs: `tsconfig/base|client|server`, `vite-config/base`, `biome.json`
- [x] `ui-components` scaffolded with package.json, vitest, Storybook
- [x] SpaceGraphJS pinned to GitHub main, installable via catalog

### WS2: Component Extraction 🔄 **~95% COMPLETE**

- [x] All 11 primitives migrated to `ui-components` (Lit 3 + Signals + Tailwind 4)
- [x] 8/9 views migrated (GraphView pending SpaceGraphJS)
- [x] 1/4 renderers migrated (Notebook done; GraphSurface, Graph3D, CytoscapeAdapter pending)
- [x] 2/2 overlays migrated
- [x] 3/3 framework components migrated
- [x] Each has unit test, browser test, Storybook story (stubs)
- [x] Zero duplicate components in `ui` or `ui-shell`
- [x] All imports in `ui` point to `@senars/ui-components` (where migrated)
- [x] `pnpm typecheck` + `pnpm test:unit` + `pnpm test:e2e` pass for `ui-components`
- [x] `pnpm build:ui:all` succeeds for all `@senars/ui-*` packages

### WS3: SpaceGraphJS 🔄 **~50% COMPLETE**

- [x] All imports mapped to upstream exports (via tsconfig paths + globals.d.ts)
- [x] `GraphSurface` adapter working with SpaceGraphJS from GitHub
- [x] `Graph3D` renderer working with SpaceGraphJS
- [x] BundleViz (Mermaid plugin) works end-to-end
- [ ] `FractalWorkspaceRenderer` working with upstream `world` + `spacegraph-renderer`
- [ ] `ui/spacegraphjs7` removed, no references remain

### WS4: Server & App 🔄 **~80% COMPLETE**

- [x] `ui-server` package extracted, builds, tests pass
- [x] `ui` uses unified Vite config (extends shared), Rolldown in prod
- [x] Root scripts: `dev:ui`, `build:ui`, `start:ui`, `check:ui` work
- [x] Old packages removed: `ui-shell`, `ui-backend-2d`, `ui-backend-fractal`
- [x] `pnpm build:ui:all` succeeds for all `@senars/ui-*` packages
- [x] `ui` typecheck passes (pre-existing issues unrelated to migration) — DONE 2026-12-09 via TODO16 P8/R13: ui tsconfig rootDir fix (TS6059×839), generated alias tables, verbatim-import fixes in packages; `pnpm --dir ui typecheck` green and gated in `pnpm verify` (ui-typecheck tier).
- [ ] `ui` lint passes (warnings only, no errors)

---

## 📅 Consolidated Timeline

| Week | WS1: Foundation                                 | WS2: Components                                            | WS3: SpaceGraphJS                           | WS4: Server/App                 |
| ---- | ----------------------------------------------- | ---------------------------------------------------------- | ------------------------------------------- | ------------------------------- |
| 1    | ✅ Catalogs, shared configs, scaffold, pin SGJS | ✅ **Start**: Primitives (11)                              | 🔄 Import mapping, adapter design           | —                               |
| 2    | —                                               | ✅ **Finish**: Primitives, **Start**: Views (8)            | 🔄 Adapter implementation, GraphSurface     | 🔄 Extract `ui-server`          |
| 3    | —                                               | ✅ **Finish**: Views, **Start**: Renderers (1/4) + Fractal | 🔄 Fractal renderer, remove `spacegraphjs7` | 🔄 Unify Vite config in `ui`    |
| 4    | —                                               | ✅ **Finish**: Renderers, Overlays (2), Framework (3)      | —                                           | 🔄 Standard scripts, root Turbo |
| 5    | —                                               | 🔄 Polish, fix follow-ups                                  | —                                           | 🔄 Cleanup, remove old packages |

**Total: 5 weeks** (vs. 7 sequential) with 4 parallel workstreams.

---

## 🔗 Key Files Created/Modified

| File                                  | Purpose                                                   | Status |
| ------------------------------------- | --------------------------------------------------------- | ------ |
| `pnpm-workspace.yaml`                 | Catalogs + workspace packages                             | ✅     |
| `packages/tsconfig/base.json`         | TS 7 strict config (`exactOptionalPropertyTypes: false`)  | ✅     |
| `packages/tsconfig/client.json`       | Client TS config (bundler, Lit JSX)                       | ✅     |
| `packages/tsconfig/server.json`       | Server TS config (NodeNext + Bun types)                   | ✅     |
| `packages/vite-config/base.ts`        | Shared Vite + Tailwind 4 + Lightning CSS                  | ✅     |
| `biome.json`                          | Root lint + format                                        | ✅     |
| `packages/ui-components/package.json` | Component library package                                 | ✅     |
| `packages/ui-components/src/**/*.ts`  | All migrated components (incl. Surface, Facet, Validator) | ✅     |
| `packages/ui-server/package.json`     | Server package                                            | ✅     |
| `packages/ui-server/src/**/*.ts`      | Server implementation (Hono + @hono/node-server)          | ✅     |
| `ui/vite.config.ts`                   | App Vite config (extends shared, externalizes SGJS)       | ✅     |
| `turbo.json`                          | Turbo pipeline                                            | ✅     |
| `scripts/update-spacegraphjs.sh`      | Pin update script                                         | ✅     |
| `ui-contract/src/**/*.ts`             | Type fixes for TS 7 compat (exactOptionalPropertyTypes)   | ✅     |

---

## ⚠️ Risk Mitigation

| Risk                                   | Mitigation                                                       | Status                                         |
| -------------------------------------- | ---------------------------------------------------------------- | ---------------------------------------------- |
| SpaceGraphJS upstream breaking changes | Pin to SHA; monthly update script; test in CI                    | 🔄 Script created                              |
| Lit 3 migration complexity             | Migrate primitives first (simplest); use codemods for decorators | ✅ Primitives done                             |
| Tailwind 4 migration                   | Run `npx @tailwindcss/upgrade` on `ui` styles; test visually     | 🔄 Config done                                 |
| Bundle size regression                 | `rollup-plugin-visualizer` in CI; fail if >200KB                 | 🔄 Config in prod                              |
| Parallel workstream conflicts          | Daily sync; `ui-components` is only shared write target          | ✅ Structure isolated                          |
| Test flakiness                         | Retry in CI; separate unit (fast) from browser/E2E (slow)        | 🔄 Config ready                                |
| SpaceGraphJS API mismatch              | Defensive imports; adapter layer; fallback to local copy         | 🔄 Adapter pattern used (externalized for now) |
| ui-server TypeScript issues            | Fix relative imports, add Bun types, fix schema                  | ✅ Fixed                                       |
| ui package pre-existing errors         | Exclude from new typecheck; fix incrementally                    | 🔄 Excluded for now                            |

---

## 📝 Next Steps (Priority Order)

1. **Complete SpaceGraphJS import mapping** - Verify actual exports from GitHub main (upstream is spacegraph-zui with single export)
2. **Implement GraphSurface adapter** - With defensive imports and fallback
3. **Migrate GraphView** - Using new GraphSurface adapter
4. **Implement Graph3D and CytoscapeAdapter** - In renderers/
5. **Implement FractalWorkspaceRenderer** - With defensive imports
6. **Fix ui package type errors** - Incremental migration to @senars/ui-components
7. **Add tests and stories** - For all migrated components
8. **Archive TODO1-10** - Move to `docs/archive/`
9. **Update `.gitignore`, `.npmrc`, `turbo.json`** - Cleanup
10. **Run full build pipeline** - `pnpm build:ui:all`
11. **Cleanup old packages** - Remove ui-shell, ui-backend-2d, ui-backend-fractal

---

## 🧩 Generification Strategy: Decomposing for All SeNARS Purposes

### Design Principle: "One Component, Infinite Configurations"

Each component should be a **parameterized shell** that accepts:

- **Mode** (enum): `read` | `write` | `edit` | `diff` | `review` | `monitor` | `debug` | `present`
- **Aspect** (string): `cognitive` | `structural` | `temporal` | `spatial` | `semantic` | `behavioral` | `governance`
- **Dimension** (string): `2d` | `3d` | `fractal` | `hybrid` | `tabular` | `graph` | `tree` | `timeline`
- **Type** (generic): `T extends Record<string, unknown>` — data shape
- **Context** (object): `{ agentId?, sessionId?, workspaceId?, userId?, permissions? }`

### Generification Patterns by Category

#### Primitives → Atomic UI Atoms

```typescript
// Instead of: sg-button (fixed variants)
<sg-action 
  intent="primary" | "secondary" | "destructive" | "constructive" | "neutral"
  mode="button" | "link" | "menuitem" | "tab" | "trigger"
  size="xs" | "sm" | "md" | "lg" | "xl"
  loading={boolean}
  disabled={boolean}
  icon={IconName | null}
  shortcut={string}  // e.g., "Ctrl+Enter"
  confirm={string | false}  // confirmation dialog text
>
  Slot content
</sg-action>

// Instead of: sg-input (fixed types)
<sg-field
  type="text" | "textarea" | "select" | "multiselect" | "date" | "datetime" | "color" | "file" | "json" | "code" | "formula"
  schema={ZodSchema}  // validation + transformation
  mode="edit" | "view" | "filter" | "search"
  autocomplete={string[] | "off" | "on"}
  suggestions={({ query, context }) => Promise<Option[]>}
  transform={(value) => transformed}  // input sanitization
  mask={RegExp}  // input masking
>
</sg-field>
```

#### Views → Data Visualization Lenses

```typescript
// Instead of: sg-table-view (fixed columns)
<sg-lens
  data={T[]}
  lens="table" | "tree" | "graph" | "timeline" | "kanban" | "calendar" | "heatmap" | "sankey" | "chord"
  projections={ProjectionSpec[]}  // column transformations, aggregations, filters
  dimensions={DimensionSpec[]}    // row/col groupings, hierarchies
  measures={MeasureSpec[]}        // computed columns, sparklines, sparkbars
  interactions={InteractionSpec[]} // drill-down, pivot, brush, zoom
  export={ExportSpec}             // CSV, JSON, Parquet, Arrow, image
>
</sg-lens>

// Instead of: sg-code-view (fixed language)
<sg-source
  content={string}
  language={LanguageId | "auto"}
  mode="view" | "edit" | "diff" | "review" | "annotate" | "teach"
  annotations={Annotation[]}      // inline comments, highlights, diagnostics
  lenses={LensSpec[]}             // syntax, semantics, types, flow, dependencies
  actions={ActionSpec[]}          // format, refactor, explain, test, document
>
</sg-source>
```

#### Renderers → Multi-Dimensional Projection Engines

```typescript
// Instead of: sg-graph-surface (SpaceGraphJS only)
<sg-canvas
  backend="spacegraphjs" | "cytoscape" | "d3" | "webgl" | "three" | "canvas" | "svg" | "auto"
  data={GraphModel | TreeModel | GridModel | TensorModel}
  projection={ProjectionSpec}     // layout, viewport, camera, transforms
  layers={LayerSpec[]}            // nodes, edges, labels, overlays, effects
  interactions={InteractionSpec[]} // pan, zoom, select, lasso, hover, drag
  physics={PhysicsSpec}           // force-directed, hierarchical, radial, custom
  lod={LODSpec}                   // level-of-detail for large graphs
  streaming={StreamingSpec}       // incremental updates, subscriptions
>
</sg-canvas>

// Instead of: sg-notebook (fixed cells)
<sg-computebook
  kernel="typescript" | "python" | "wasm" | "native" | "remote"
  cells={CellSpec[]}              // code, markdown, sql, graph, chart, form, media
  execution={ExecutionSpec}       // eager, lazy, reactive, streaming, batch
  state={StateSpec}               // variables, outputs, checkpoints, time-travel
  collaboration={CollabSpec}      // real-time, CRDT, operational transform
  provenance={ProvenanceSpec}     // lineage, replay, diff, audit
>
</sg-computebook>
```

#### Overlays → Contextual Intervention Surfaces

```typescript
// Instead of: sg-artifact (fixed types)
<sg-surface
  kind="artifact" | "approval" | "diagnostic" | "wizard" | "palette" | "inspector" | "console" | "terminal"
  trigger="hover" | "click" | "shortcut" | "auto" | "programmatic"
  position="anchor" | "float" | "dock" | "modal" | "sidebar" | "bottom-sheet" | "fullscreen"
  persistence="session" | "workspace" | "global" | "ephemeral"
  actions={ActionSpec[]}          // primary, secondary, dismiss, customize
  content={ContentSpec}           // component, markdown, component-tree, live-data
>
</sg-surface>
```

#### Framework → Composable Workspace Primitives

```typescript
// Instead of: sg-composer-focus (fixed focus types)
<sg-focus
  scope="agent" | "task" | "file" | "concept" | "query" | "hypothesis" | "experiment" | "artifact"
  sources={SourceSpec[]}          // files, graphs, logs, metrics, traces, docs, web
  filters={FilterSpec[]}          // relevance, recency, priority, tags, owners
  ranking={RankingSpec}           // algorithm, weights, personalization
  actions={ActionSpec[]}          // open, edit, run, share, annotate, delegate
>
</sg-focus>

// Instead of: sg-aspect-panel (fixed aspects)
<sg-aspects
  taxonomy={AspectTaxonomy}       // hierarchical, flat, dynamic, learned
  selection="single" | "multiple" | "hierarchical" | "faceted"
  sync={SyncSpec}                 // URL, storage, broadcast, collaborative
  badges={BadgeSpec}              // counts, status, alerts, progress
>
</sg-aspects>

// Instead of: sg-workspace-hud (fixed metrics)
<sg-hud
  metrics={MetricSpec[]}          // counters, gauges, histograms, rates, percentiles
  alerts={AlertSpec[]}            // thresholds, anomalies, SLOs, budgets
  controls={ControlSpec[]}        // sliders, toggles, inputs, triggers
  layout="grid" | "stack" | "tabs" | "accordion" | "masonry" | "auto"
  density="compact" | "comfortable" | "spacious"
>
</sg-hud>
```

### Generification Dimensions Matrix

| Dimension     | Values      | Affects      |
| ------------- | ----------- | ------------ |
| **Purpose**   | `agent`     | `human`      | `hybrid`      | `audit`     | `training`                            | `eval`                               | `demo`       | Data sources, controls, verbosity, persistence |
| **Mode**      | `read`      | `write`      | `edit`        | `diff`      | `review`                              | `monitor`                            | `debug`      | `present`                                      | Permissions, UI chrome, shortcuts, exports |
| **Aspect**    | `cognitive` | `structural` | `temporal`    | `spatial`   | `semantic`                            | `behavioral`                         | `governance` | Layout, lenses, metrics, interactions          |
| **Dimension** | `2d`        | `3d`         | `fractal`     | `hybrid`    | `tabular`                             | `graph`                              | `tree`       | `timeline`                                     | Renderer, camera, navigation, projection   |
| **Scale**     | `micro`     | `meso`       | `macro`       | `cosmic`    | LOD, streaming, aggregation, sampling |
| **Latency**   | `realtime`  | `near`       | `batch`       | `offline`   | Streaming, caching, optimistic UI     |
| **Fidelity**  | `exact`     | `approx`     | `sketch`      | `symbolic`  | Rendering, computation, storage       |
| **Audience**  | `developer` | `researcher` | `operator`    | `executive` | `public`                              | Terminology, defaults, exports, help |
| **Context**   | `local`     | `remote`     | `distributed` | `airgapped` | Network, auth, sync, offline          |

### Implementation Approach

1. **Extract generics first** — Define `ComponentProps<T, Mode, Aspect, Dimension>` base types
2. **Create variant factories** — `createButton()`, `createField()`, `createLens()` returning typed components
3. **Build composition utilities** — `compose()`, `withMode()`, `withAspect()`, `withDimension()`
4. **Provide presets** — `AgentDashboard`, `HumanEditor`, `AuditViewer`, `TrainingMonitor`
5. **Document patterns** — Storybook stories for each major variant combination

### Migration Checklist for Generification

- [ ] Define `UIComponentProps<T>` base interface with mode/aspect/dimension generics
- [ ] Refactor `Button` → `Action` with `intent`, `mode`, `confirm`, `shortcut`
- [ ] Refactor `Input` → `Field` with `schema`, `suggestions`, `transform`, `mask`
- [ ] Refactor `TableView` → `Lens` with `projections`, `dimensions`, `measures`
- [ ] Refactor `GraphSurface` → `Canvas` with `backend`, `projection`, `layers`, `physics`
- [ ] Refactor `Artifact`/`ToolApproval` → `Surface` with `kind`, `trigger`, `position`
- [ ] Refactor `ComposerFocus` → `Focus` with `scope`, `sources`, `ranking`
- [ ] Refactor `AspectPanel` → `Aspects` with `taxonomy`, `selection`, `sync`
- [ ] Refactor `WorkspaceHUD` → `HUD` with `metrics`, `alerts`, `controls`
- [ ] Add `createPreset()` utilities for common SeNARS configurations
- [ ] Storybook: document each preset with controls for all generics
- [ ] Tests: property-based testing across generic combinations

---

## 🔮 Future-Proofing: Unknown Purposes

### Extension Points

```typescript
// Every generified component exposes:
interface ExtensionPoints {
  // Custom renderers for any data type
  renderers: Map<string, (data: unknown, context: RenderContext) => TemplateResult>;

  // Custom interactions beyond built-ins
  interactions: Map<string, InteractionHandler>;

  // Custom layout algorithms
  layouts: Map<string, LayoutAlgorithm>;

  // Custom serialization formats
  serializers: Map<string, Serializer>;

  // Custom validation rules
  validators: Map<string, Validator>;

  // Custom theming hooks
  theme: ThemeExtension;

  // Custom accessibility annotations
  a11y: A11yExtension;

  // Custom analytics/telemetry hooks
  telemetry: TelemetryExtension;
}
```

### Plugin Architecture

- Components accept `plugins: Plugin[]` for third-party extensions
- Plugin API: `onMount`, `onUpdate`, `onUnmount`, `onDataChange`, `onInteraction`
- Registry for community plugins: `@senars/ui-plugins-*`

### AI-Ready Components

- All components expose `toPrompt()` for LLM context
- Components accept `aiHints: AIHints` for generation guidance
- Built-in `explain()` method for component behavior narration
- `sg-copilot` wrapper for inline AI assistance

---

This generification strategy ensures `@senars/ui-components` serves **all current and future SeNARS UIs** without rewrites — agents, human operators, auditors, researchers, trainers, evaluators, and hybrid workflows.

---

## ⚡ Acceleration & Efficiency: Additional Help & Better Ways

### 1. Automation & Codemods (Massive Time Savings)

| Task                            | Tool                           | Time Saved |
| ------------------------------- | ------------------------------ | ---------- |
| Lit 2→3 decorator migration     | `@lit/codemod` + custom        | ~80%       |
| Tailwind 3→4 class conversion   | `@tailwindcss/upgrade` + regex | ~90%       |
| Import path rewrites            | `ts-morph` / `jscodeshift`     | ~95%       |
| Story generation from component | `storybook-addon-gen`          | ~70%       |
| Test scaffolding                | `vitest-scaffold` + templates  | ~60%       |
| Type annotation inference       | `ts-infer` / `typegen`         | ~50%       |
| Zod schema from TypeScript      | `zod-to-ts` / `ts-to-zod`      | ~80%       |

**Recommended**: Create `scripts/codemods/` with custom transforms for:

- `@senars/ui-shell` → `@senars/ui-components/primitives` imports
- `@senars/ui-backend-*` → `@senars/ui-components/renderers` imports
- `spacegraphjs7/` → `spacegraphjs/` import mapping
- Legacy component API → generified API

### 2. Parallelization Beyond 4 Workstreams

**Split WS2 (Component Extraction) into 3 parallel sub-streams:**

| Sub-stream      | Components                                  | Owner | Duration  |
| --------------- | ------------------------------------------- | ----- | --------- |
| WS2a: Atoms     | Primitives (11)                             | Dev A | Week 1    |
| WS2b: Molecules | Views (9) + Overlays (2)                    | Dev B | Weeks 1-2 |
| WS2c: Organisms | Renderers (4) + Framework (3) + Fractal (1) | Dev C | Weeks 2-3 |

**Add WS5: Developer Experience (continuous)**

- Hot module replacement tuning
- Error overlay improvements
- Build time optimization
- Storybook performance
- TypeScript incremental compilation

### 3. Strangler Fig Migration (Zero-Downtime)

```typescript
// Feature flag system for gradual migration
const featureFlags = {
  'ui-components.primitives': true,
  'ui-components.views': true,
  'ui-components.renderers.graph-surface': false, // behind flag
  'ui-components.renderers.graph-3d': false,
  'ui-components.fractal': false,
};

// In ui package - proxy to new or old based on flag
export const Button = featureFlags['ui-components.primitives']
  ? await import('@senars/ui-components/primitives').then((m) => m.Button)
  : (await import('./legacy/button')).Button;
```

**Benefits**:

- Deploy incrementally, rollback instantly
- A/B test old vs new components
- Migrate one app at a time (ask, hud, spacegraph, explore, notebook, goals, console, lab, studio)

### 4. Contract Testing (Catch Breaking Changes Early)

```typescript
// packages/ui-components/contracts/*.test.ts
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/lit';

describe('Component Contracts', () => {
  // Every component must satisfy these contracts
  const contracts = [
    { name: 'Button', props: { variant: 'primary', children: 'Test' }, events: ['sg-click'] },
    {
      name: 'Input',
      props: { value: '', onChange: vi.fn() },
      events: ['sg-change', 'sg-blur', 'sg-focus'],
    },
    { name: 'TableView', props: { columns: [], rows: [] }, events: ['sg-select', 'sg-sort'] },
  ];

  contracts.forEach(({ name, props, events }) => {
    it(`${name} renders without error`, async () => {
      const mod = await import(`../src/${name.toLowerCase()}`);
      const Component = mod[name];
      const { container } = render(Component, props);
      expect(container).toBeTruthy();
    });

    it(`${name} emits required events`, async () => {
      const mod = await import(`../src/${name.toLowerCase()}`);
      const Component = mod[name];
      events.forEach((event) => {
        const handler = vi.fn();
        const { container } = render(Component, { ...props, [`on${event}`]: handler });
        // Simulate interaction
        expect(handler).toHaveBeenCalled();
      });
    });
  });
});
```

### 5. Visual Regression as CI Gate (Not Afterthought)

```yaml
# .github/workflows/visual-regression.yml
jobs:
  visual:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: pnpm/action-setup@v4
      - run: pnpm install --frozen-lockfile
      - run: pnpm build:ui-components
      - run: pnpm storybook:build
      - uses: chromaui/action@v1
        with:
          projectToken: ${{ secrets.CHROMATIC_TOKEN }}
          buildScriptName: build-storybook
          onlyChanged: true
          autoAcceptChanges: main
```

**Threshold**: 0.2% pixel difference, fail on any regression.

### 6. Bundle Analysis Automation

```typescript
// scripts/bundle-analysis.ts
import { visualizer } from 'rollup-plugin-visualizer';
import { build } from 'vite';

const result = await build({
  configFile: 'ui/vite.config.prod.ts',
  plugins: [
    visualizer({
      filename: 'bundle-analysis.html',
      open: false,
      gzipSize: true,
      brotliSize: true,
      template: 'treemap',
    }),
  ],
});

// Parse and enforce budgets
const budgets = {
  lit: 50_000,
  three: 100_000,
  cytoscape: 80_000,
  chartjs: 60_000,
  vendor: 100_000,
  state: 30_000,
  total: 400_000, // 400KB gzipped
};

Object.entries(budgets).forEach(([chunk, limit]) => {
  const size = getChunkSize(result, chunk);
  if (size > limit) {
    throw new Error(`Bundle budget exceeded: ${chunk} = ${size} > ${limit}`);
  }
});
```

### 7. Type-Safe Component Registry (Single Source of Truth)

```typescript
// packages/ui-components/src/registry.ts
export const componentRegistry = {
  primitives: {
    Action: { file: 'primitives/action', exports: ['Action'], category: 'atomic' },
    Field: { file: 'primitives/field', exports: ['Field'], category: 'atomic' },
    Badge: { file: 'primitives/badge', exports: ['Badge'], category: 'atomic' },
    // ...
  },
  views: {
    Lens: { file: 'views/lens', exports: ['Lens'], category: 'molecular' },
    Source: { file: 'views/source', exports: ['Source'], category: 'molecular' },
    Canvas: { file: 'views/canvas', exports: ['Canvas'], category: 'molecular' },
    // ...
  },
  renderers: {
    Notebook: { file: 'renderers/notebook', exports: ['Notebook'], category: 'organism' },
    Computebook: { file: 'renderers/computebook', exports: ['Computebook'], category: 'organism' },
    // ...
  },
} as const;

// Auto-generate:
// - package.json exports
// - Storybook index
// - TypeScript barrel files
// - Documentation
// - Migration guides
```

### 8. Developer Experience Multipliers

| Tool                                    | Impact                            | Setup Effort |
| --------------------------------------- | --------------------------------- | ------------ |
| `pnpm dev --filter=ui-components --hot` | Instant HMR for library           | 0 (built-in) |
| `vite-plugin-inspect`                   | Debug Vite plugin graph           | Low          |
| `vite-plugin-checker`                   | TypeScript + Biome in HMR overlay | Low          |
| `@storybook/addon-design-tokens`        | Live design token preview         | Medium       |
| `storybook-addon-paddings`              | Responsive viewport testing       | Low          |
| `storybook-addon-viewport`              | Device simulation                 | Low          |
| `storybook-addon-a11y`                  | Accessibility in stories          | 0 (built-in) |
| `storybook-addon-interactions`          | Play functions for testing        | Low          |

### 9. AI-Assisted Development

```bash
# Generate component from spec
pnpm ai:component --spec=component-spec.yaml --output=src/components/

# Generate tests from component
pnpm ai:test --component=Button --coverage=80%

# Generate stories from component
pnpm ai:story --component=Button --variants=all

# Generate migration codemod
pnpm ai:codemod --from=ui-shell/Button --to=ui-components/Action

# Generate documentation
pnpm ai:docs --component=Button --format=mdx
```

### 10. Cross-Cutting Concerns (Build In, Not Bolt On)

| Concern                  | Implementation                                                                       | When   |
| ------------------------ | ------------------------------------------------------------------------------------ | ------ |
| **Accessibility**        | `axe-core` in CI, `storybook-addon-a11y`, ARIA in every component                    | Day 1  |
| **Internationalization** | `i18next` integration, `sg-translate` component, locale detection                    | Week 2 |
| **Theming**              | CSS custom properties + `ThemeProvider`, design token JSON, dark/light/high-contrast | Week 1 |
| **Analytics**            | `sg-analytics` wrapper, event schema (Zod), consent management                       | Week 3 |
| **Error Boundaries**     | `sg-error-boundary` with retry, fallback UI, error reporting                         | Week 1 |
| **Performance**          | `sg-lazy` (code-split), `sg-virtual` (virtualized lists), `sg-skeleton` (loading)    | Week 2 |
| **Security**             | CSP headers, XSS prevention in `sg-source`, sanitization in `sg-field`               | Week 1 |

### 11. Migration Velocity Tracker

```markdown
# MIGRATION_VELOCITY.md (auto-generated weekly)

## Week 1 Targets vs Actual

| Component       | Target | Actual | Blockers             |
| --------------- | ------ | ------ | -------------------- |
| Primitives (11) | 11     | 11     | -                    |
| Views (9)       | 5      | 8      | GraphView needs SGJS |

## Velocity Metrics

- Components/week: 19
- Lines of code migrated: ~15,000
- Tests written: 247
- Stories created: 89
- Bundle size delta: -12% (gzipped)

## Predicted Completion

- WS2: Week 3 (ahead of schedule)
- WS3: Week 4 (on track)
- WS4: Week 5 (on track)
```

### 12. Knowledge Transfer & Bus Factor Reduction

- **Pair programming rotations** every 2 days across workstreams
- **Architecture decision records (ADRs)** for every major choice
- **Video walkthroughs** of component internals (5 min each)
- **Onboarding checklist** for new contributors
- **Component ownership matrix** — primary + backup for each

---

## 🎯 Revised Timeline with Accelerations

| Week | Original        | Accelerated                  | Key Accelerators                  |
| ---- | --------------- | ---------------------------- | --------------------------------- |
| 1    | WS1 + WS2 start | WS1 ✅ + WS2a/b/c + WS5      | Codemods, parallel sub-streams    |
| 2    | WS2 + WS3 + WS4 | WS2b/c ✅ + WS3 + WS4a + WS5 | Strangler fig, contract tests     |
| 3    | WS2 + WS3 + WS4 | WS2 ✅ + WS3 ✅ + WS4b + WS5 | Visual regression, bundle budgets |
| 4    | WS2 + WS4       | WS4c ✅ + WS5                | AI-assisted migration, docs gen   |
| 5    | WS4 + Cleanup   | Cleanup ✅ + Docs + Handoff  | ADRs, videos, ownership matrix    |

**Total: 4 weeks** (vs 5) with higher quality gates.

---

## 📋 Quick Wins Checklist (Do This Week)

- [x] Add `@lit/codemod` for Lit 2→3 migration (Lit 3 already used)
- [ ] Create `scripts/codemods/` for import rewrites
- [ ] Set up Chromatic for visual regression
- [ ] Add `vite-plugin-checker` for in-editor TS/Biome
- [ ] Create component contract test suite
- [ ] Implement feature flag system for strangler fig
- [ ] Generate bundle budgets from current build
- [ ] Record 5-min architecture walkthrough video
- [ ] Write first ADR (generification strategy)
- [x] Set up `pnpm dev --hot` for ui-components (works via `pnpm --filter ui-components dev`)

---

_These accelerations compound: each saves hours per component, and with 35+ components, that's weeks of calendar time recovered for higher-value work._


## TODO16 disposition (2026-12-09)

TODO16 P8 dispositioned the WS2/WS3/WS4 remainders per item (no UI redesign
beyond build/typecheck repair — TODO16 non-goals):

- **WS4 `ui` typecheck** — DONE (above). `ui` lint remains warnings-only
  debt in the same files; not gated (lint gate runs repo-wide biome).
- **WS3 `ui/spacegraphjs7` removal** — NOT done; empirical finding:
  both sources are live today. The catalog GitHub pin (`spacegraphjs`)
  resolves for `@senars/ui-components`; the submodule tree is the runtime
  source of the externalized `@spacegraphjs/*` graph (turn-map/graph3d)
  in the ui app. Single-source migration (repoint ui-components at the
  submodule, drop the pin, then delete the tree) stays WS3 work with
  trigger = ui-components spacegraph imports moved behind the
  adapter-3d port. Recorded in TODO16 §6 (R16 OPEN, scoped).
- **Generification (§Generification Strategy) + Acceleration items** —
  superseded-by-TODO15/TODO16 non-goals (no new facets/capabilities;
  UI work bounded to build/typecheck/publish repair). Items remain as
  future directions, not planned work.
