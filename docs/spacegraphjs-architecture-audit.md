# SpaceGraphJS Architecture Audit — Patterns to Absorb into SeNARS

**Date**: 2026-12-03
**Source**: `ui/spacegraphjs7` (v8.5.0, commit eed8851e)

---

## 1. Package Architecture (Monorepo with Explicit Export Subpaths)

### What SpaceGraphJS Does

- **Root package** (`spacegraphjs`) publishes 40+ export subpaths via `LIBRARY_ENTRIES`
- **Workspace packages** under `packages/` and `packages/domain/` each have their own `package.json` with explicit `exports` maps
- **Test asserts** build outputs match `exports` map (`test/package-exports.test.ts`)

### SeNARS Gap

- SeNARS has a flat `package.json` with all exports in one file
- No per-package `exports` maps in workspace packages
- No test asserting exports integrity

### Action

```
✅ Adopt explicit subpath exports per workspace package
✅ Add test:exports validation (like SpaceGraphJS test/package-exports.test.ts)
✅ Move to workspace:* protocol for all internal deps (already partially done)
```

---

## 2. Renderer Contract Pattern (Zero-Dependency Types)

### What SpaceGraphJS Does

- `@spacegraphjs/renderer` = **pure types only**, zero runtime deps
- Host builds `RenderModel`, renderer adapter renders it
- **No shared library objects** between host and renderer
- Theme bridge: host maps semantic tokens → CSS variables → renderer reads them
- WCAG contrast checking built into theme resolution

### SeNARS Gap

- SeNARS UI and core share types via `@senars/core` but renderer (Cytoscape/SpaceGraph) coupling is implicit
- No explicit renderer contract package
- Theme handling is ad-hoc (CSS variables scattered)

### Action

```
✅ Extract renderer contract types to a dedicated package (e.g., `@senars/renderer-contract`)
✅ Implement theme bridge: host tokens → CSS vars → renderer reads
✅ Add WCAG contrast validation for theme tokens
```

---

## 3. Design Token System

### What SpaceGraphJS Does

```typescript
// packages/shared/src/tokens.ts
export interface DesignTokens {
  colors: { primary, primaryForeground, secondary, muted, accent, destructive, ... }
  spacing: { none, xs, sm, md, lg, xl, '2xl', '3xl' }
  radii: { none, sm, md, lg, xl, full }
  shadows: { none, sm, md, lg, xl }
  transitions: { fast, normal, slow }
  typography: { fontFamily, fontSize, fontWeight, lineHeight }
}
```

- Maps to CSS custom properties (`--sg-color-primary`, etc.)
- Resolved via `resolveTheme(tokens, read, defaults)` — host wins, defaults fill gaps

### SeNARS Gap

- Tokens scattered across `ui/src/client/utils/theme.ts`, `ui/src/client/utils/graph-scaling.ts`, etc.
- No single source of truth for design tokens

### Action

```
✅ Consolidate all design tokens into `@senars/ui-tokens` package
✅ Map tokens to CSS custom properties with consistent prefix (`--sn-*`)
✅ Use `resolveTheme` pattern for host overrides
```

---

## 4. Vitest Configuration Patterns

### SpaceGraphJS Highlights

| Feature                                                 | SeNARS Status                     |
| ------------------------------------------------------- | --------------------------------- |
| `pool: 'vmThreads'` for jsdom (reuses jsdom per worker) | Uses `threads`/`forks`            |
| `isolate: false` for unit tests (shared module cache)   | Uses `isolate: true` for E2E only |
| `fsModuleCache: true` (disk cache for transforms)       | Not used                          |
| `setupFiles` with canvas shims for jsdom                | Minimal setup                     |
| Solid-js browser build resolution for tests             | Not applicable (Lit)              |

### Action

```
✅ Add `vmThreads` pool for UI tests with jsdom
✅ Enable `fsModuleCache: true`
✅ Add canvas/OffscreenCanvas shims in test setup
✅ Filter noisy jsdom warnings in stderr
```

---

## 5. Library Build Config (vite.lib.config.ts)

### SpaceGraphJS Pattern

```typescript
// One bundle per export subpath
entry: Object.fromEntries(
  LIBRARY_ENTRIES.map(e => [e.name, resolve(entry.source)])
),
formats: ['es'],
external: ['three', 'gsap', 'mitt', 'onnxruntime-web', 'three-mesh-bvh', 'chart.js', 'katex', '@monaco-editor/loader'],
```

### SeNARS Gap

- UI build uses manual chunks but no explicit library entry points
- `lit`, `cytoscape`, `three`, `ort` bundled instead of externalized

### Action

```
✅ Externalize heavy deps: lit, cytoscape, three, ort, chart.js, katex
✅ Define explicit library entries for `@senars/ui` subpaths
✅ Generate proper .d.ts with vite-plugin-dts
```

---

## 6. Modular Plugin Architecture

### SpaceGraphJS Plugins (all in `src/plugins/`)

| Plugin                             | Purpose                                      | Relevance to SeNARS              |
| ---------------------------------- | -------------------------------------------- | -------------------------------- |
| `MermaidPlugin`                    | Diagram rendering (mermaid/dot/graphml/json) | ✅ Already used in BundleViz     |
| `MinimapPlugin`                    | Thumbnail overview                           | ✅ Added to SpaceGraphViewport   |
| `LODPlugin`                        | Level-of-detail (fades distant nodes)        | ✅ Added to SpaceGraphViewport   |
| `PhysicsPlugin`                    | Force-directed layout                        | Alternative to cytoscape layouts |
| `HistoryPlugin`                    | Undo/redo stack                              | Could replace custom history     |
| `AutoLayoutPlugin`                 | Vision-based overlap fixing                  | Novel — auto-fix graph overlaps  |
| `HUDPlugin`                        | Telemetry overlay                            | Already have cognitive-metrics   |
| `MinimapPlugin`                    | Overview navigation                          | ✅ Added                         |
| `ZoomBandsPlugin` / `ZoomUIPlugin` | Zoom indicator                               | Missing in SeNARS                |

### Action

```
✅ MinimapPlugin — DONE
✅ LODPlugin — DONE
✅ Consider PhysicsPlugin as cytoscape alternative for 3D
✅ Add Zoom indicator (ZoomBandsPlugin pattern)
✅ Evaluate AutoLayoutPlugin for graph overlap fixing
```

---

## 7. Shared Package Utilities

### SpaceGraphJS `@spacegraphjs/shared` exports

| Subpath                | Description                                         | SeNARS Equivalent           |
| ---------------------- | --------------------------------------------------- | --------------------------- |
| `./tokens`             | Design tokens + CSS var mapping                     | **Missing** — consolidate   |
| `./types`              | Generic graph types (Node, Edge, ViewData)          | Scattered in `@senars/core` |
| `./domain`             | Domain-specific types (agent, workflow, filesystem) | `@senars/nar` types         |
| `./facets`             | Graph filtering facets                              | `@senars/ui` lens filters   |
| `./icons`              | SVG icon components                                 | Inline in components        |
| `./popover` / `./menu` | Floating UI primitives                              | Ad-hoc in components        |
| `./animations`         | Animation utilities                                 | GSAP usage scattered        |
| `./keyboard`           | Keyboard shortcut handling                          | `@senars/util/cli` partial  |
| `./hooks`              | Solid-js hooks (not directly applicable)            | Lit lifecycle               |
| `./css`                | CSS-in-JS utilities                                 | Lit styles                  |

### Action

```
✅ Create `@senars/ui-tokens` from `tokens.ts` + CSS var mapping
✅ Extract generic graph types to `@senars/graph-types`
✅ Evaluate popover/menu for reuse in overlays
✅ Consider keyboard.ts for shortcut handling
```

---

## 8. Adapter Package Pattern

### SpaceGraphJS `@spacegraphjs/adapter`

- **Single responsibility**: Convert domain model → `RenderModel`
- Zero runtime deps (only `@spacegraphjs/renderer` + `@spacegraphjs/kernel`)
- Host-agnostic — works with any backend

### SeNARS Gap

- Adapter logic scattered in `ui/src/client/spacegraph/adapter-3d.ts`, `ui/src/client/utils/adapter-2d.ts`

### Action

```
✅ Extract to `@senars/renderer-adapter` package
✅ Define clear contract: `DomainGraph` → `RenderModel`
✅ Support multiple renderers (SpaceGraphJS 3D, Cytoscape 2D, future SVG)
```

---

## 9. Fractal Workspace Model

### SpaceGraphJS `@spacegraphjs/fractal-workspace`

- Shared zoomable fractal workspace model
- WebGL surface adapter
- Exports CSS (`./fractal.css`) alongside JS

### SeNARS Relevance

- SeNARS has "workspace" concept in `ui/src/client/core/workspace-graph.ts`
- Could benefit from fractal zoom model for infinite canvas

### Action

```
✅ Study fractal workspace model for infinite canvas / zoomable workspace
✅ Consider CSS export pattern for component-scoped styles
```

---

## 10. Configuration & Capability Manifest

### SpaceGraphJS `@spacegraphjs/config`

- Configuration space, negotiation, capability manifest
- Exports `./library` subpath for capability definitions

### SeNARS Gap

- Config scattered in `@senars/config`, `@senars/schemas`, `config-generate.ts`

### Action

```
✅ Consolidate capability manifest into single source
✅ Use explicit exports for capability definitions
```

---

## 11. Test Infrastructure Patterns

### SpaceGraphJS Test Setup (`test/setupTests.ts`)

- Canvas shims for jsdom (tries native `canvas`, falls back to stub)
- OffscreenCanvas polyfill
- HTMLMediaElement play/pause stubs
- Console.error/stderr filtering for noisy jsdom warnings

### SeNARS Gap

- Minimal `tests/setup/vitest-setup.ts`
- No canvas shims (tests may fail in CI without native canvas)
- Noisy console output in CI

### Action

```
✅ Add canvas/OffscreenCanvas shims
✅ Add stderr filtering for known warnings
✅ Add HTMLMediaElement stubs
```

---

## Summary: Priority Implementation Order

| Priority | Item                                                            | Effort | Impact                                     |
| -------- | --------------------------------------------------------------- | ------ | ------------------------------------------ |
| **1**    | Design token system (`@senars/ui-tokens`)                       | 2 days | High — consistent theming, CSS var mapping |
| **2**    | Externalize heavy deps in UI build (lit, cytoscape, three, ort) | 1 day  | High — bundle size reduction               |
| **3**    | Vitest improvements (vmThreads, fsModuleCache, canvas shims)    | 1 day  | Medium — faster CI, reliable tests         |
| **4**    | Renderer contract package (`@senars/renderer-contract`)         | 2 days | High — decouple UI from renderers          |
| **5**    | Adapter package (`@senars/renderer-adapter`)                    | 2 days | Medium — cleaner 2D/3D sync                |
| **6**    | Library entry points + exports test                             | 1 day  | Medium — proper packaging                  |
| **7**    | Popover/menu from shared for overlays                           | 1 day  | Low — UI polish                            |
| **8**    | Fractal workspace model study                                   | 1 day  | Low — future enhancement                   |
| **9**    | Zoom indicator (ZoomBandsPlugin)                                | 1 day  | Medium — UX improvement                    |

---

## Files to Create/Modify in SeNARS

### New Packages

```
packages/
├── ui-tokens/           # Design tokens + CSS var mapping (from shared/tokens.ts)
├── renderer-contract/   # Zero-dep types: RenderModel, RenderTheme, etc.
├── renderer-adapter/    # DomainGraph → RenderModel conversion
├── graph-types/         # Generic GraphNode, GraphEdge, GraphViewData
```

### Existing Package Updates

```
ui/
├── vite.config.ts       # Externalize heavy deps, library entries
├── vitest.config.ts     # vmThreads, fsModuleCache, canvas shims
├── tests/setup/vitest-setup.ts  # Canvas shims, stderr filtering
ui/src/client/
├── utils/theme.ts       # Import from @senars/ui-tokens
├── spacegraph/adapter-3d.ts     # Use @senars/renderer-adapter
├── utils/adapter-2d.ts          # Use @senars/renderer-adapter
```

### Tests

```
test/package-exports.test.ts  # Assert exports map matches build output
```

---

## References

- SpaceGraphJS repo: https://github.com/autonull/spacegraphjs7
- Key files:
  - `script/library-entries.ts` — explicit export subpaths
  - `vite.lib.config.ts` — library build config
  - `vitest.config.ts` — test config patterns
  - `packages/shared/src/tokens.ts` — design token system
  - `packages/renderer/src/theme.ts` — theme bridge + WCAG
  - `packages/adapter/` — host-agnostic adapter pattern
  - `packages/config/` — capability manifest
  - `test/setupTests.ts` — canvas shims, stderr filtering
