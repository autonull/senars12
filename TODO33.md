# TODO33.md — SeNARS UI: Multi-View Graph Compartmentalization

**Goal:** Finish compartmentalizing the graph UI so every graph view owns all of its controls
(zoom, layout, lens, layer, filter, shape, mode, aspect, selection). No global toolbar state
leaks between panes. Multiple independent graph views can coexist in one Workspace, each with
its own viewport state.

**Status:** In progress. S0–S6 of TODO32.md are complete. The per-view scope mechanism exists
and typechecks; all 1059 unit tests and 11 E2E golden tests pass. But the graph still rendered
empty in screenshots — the `.viewport` wrapper div broke the flex stretch chain (`#sg-container`
height was `0`). Fixed by removing the wrapper. Baselines regenerated at
`gallery/baselines/chromium/` (89 PNGs, all dated Dec 30 2026).

## 1. What's done

| Item | Status | Location |
|------|--------|----------|
| `view-scope.ts` — per-view reactive state (viewport, lens, layer, filter, capabilityFilter, aspect, shape, mode, layout, selectedNodeIds, selectedNodeId, selectedEdgeId, focus) | Done | `ui/src/client/core/view-scope.ts` |
| `graph-toolbar.ts` — ALL controls operate on scoped state when `view-id` is set | Done | `ui/src/client/apps/shared/graph-toolbar.ts` |
| `graph-surface.ts` (renderer) — toolbar inside graph surface, no `.viewport` wrapper, `view-id` prop | Done | `ui/src/client/components/renderers/graph-surface.ts` |
| `graph-view-model.ts` — `buildGraphViewSpec(dimension, id, scope?)` reads scoped lens/layer/filter/layout/selection | Done | `ui/src/client/spacegraph/graph-view-model.ts` |
| `store.ts` — `evaluateLens(lensId?)` / `getActiveLensModulation(lensId?)` accept optional lens override | Done | `ui/src/client/core/store.ts` |
| `lazy-graph-viewport.ts` / `lazy-spacegraph-viewport.ts` — `view-id` plumbing to viewport | Done | `ui/src/client/components/lazy-graph-viewport.ts`, `ui/src/client/spacegraph/lazy-spacegraph-viewport.ts` |
| `spacegraph/graph-viewport.ts` — registers viewport under `viewId ?? 'default'` key | Done | `ui/src/client/spacegraph/graph-viewport.ts` |
| `spacegraph/graph-surface.ts` — scoped watchers, scoped click handlers (selectNode/selectEdge/clearSelection/toggleMultiSelect/setFocus), scoped camera persistence | Done | `ui/src/client/spacegraph/graph-surface.ts` |
| `graph-minimap.ts` — scoped viewport + selectedNodeId | Done | `ui/src/client/components/graph-minimap.ts` |
| `graph-legend.ts` — scoped lens | Done | `ui/src/client/components/graph-legend.ts` |
| `lens-controller.ts` — scoped lens | Done | `ui/src/client/components/lens-controller.ts` |
| Restored `s-layout-menu` in `app-chrome` (docking is workspace chrome, not graph chrome) | Done | `ui/src/client/apps/shared/app-chrome.ts` |
| Unified screenshot gallery — 89 baselines in `gallery/baselines/chromium/`, no HTML/pipeline/JSON | Done | `gallery/baselines/chromium/` |

## 2. What's NOT done / known gaps

These are honest gaps the next developer must close:

| Gap | Why it matters | Where to fix |
|-----|----------------|--------------|
| Multiple independent graph views not yet composed in a Workspace layout | The scope mechanism exists, but no UI surfaces two `graph-surface` elements with different `view-id`s side by side | Create a preset/composition with two graph cells, each with a distinct `view-id` |
| `graph-surface` (renderer) doesn't accept/pass `view-id` from its parent host | `view-id` is a property on `graph-surface` but nothing sets it yet | Wire `view-id` through `workspace-layout-host` / dock host so each pane gets a unique id |
| Selection/focus scoping implemented in `graph-surface.ts` click handlers but not visually verified | Click handlers write to scope, but no test confirms two views have independent selection | Add an E2E test: open two graph panes, select node A in pane 1, verify pane 2 selection is unchanged |
| `app-chrome` still has global appearance controls (theme, density) — correct, but verify nothing graph-specific leaked back | `s-layout-menu` restored (docking is workspace chrome); confirm no graph controls remain | Audit `app-chrome.ts` for any graph-specific controls |
| `spacegraph-viewport.ts` (3D) doesn't use `view-id` for camera persistence | `onRegistered` calls `setActiveSpaceGraphViewport(this)` but doesn't key by `view-id` | Check `active-viewport.ts` — registry supports keys, but 3D path always uses `'default'` |
| Screenshots in `gallery/baselines/chromium/` show the graph rendering (734+ elements, canvas 379×434), but the user reported it looked empty | Possibly a shadow DOM / caching issue, or the graph loads asynchronously after screenshot capture | Regenerate baselines after confirming the graph canvas has content at capture time |

## 3. Architecture

```
Per-view state (view-scope.ts):
  viewport {x,y,zoom}      — independent pan/zoom per graph view
  lens                     — independent cognitive lens per view
  layer                    — independent layer filter per view
  filter                   — independent graph filter per view
  capabilityFilter         — independent capability filter per view
  aspect                   — independent aspect per view
  shape (graph\|table)     — independent shape per view
  mode (2d\|3d)            — independent renderer mode per view
  layout                   — independent layout algorithm per view
  selectedNodeIds          — independent selection per view
  selectedNodeId           — independent single focus per view
  selectedEdgeId           — independent edge selection per view
  focus                    — independent focus ref per view

Data atoms (shared — never scoped):
  $workspaceGraph, $graphNodes, $graphEdges — all views see the same graph

graph-surface (renderer):
  ├─ graph-toolbar ?view-id={id}   ← per-view controls
  └─ lazy-graph-viewport .viewId={id}   ← per-view viewport (2D)
      └─ graph-viewport .viewId={id}    ← registers under viewId key
  (or lazy-spacegraph-viewport for 3D)

GraphSurfaceViewport:
  - Watches scope atoms when viewId is set, else global atoms
  - selectNode/selectEdge/clearSelection/toggleMultiSelect/setFocus write to scope
  - onCameraChange writes to scope.viewport
  - layoutHandler writes to scope.layout
  - buildGraphViewSpec(dimension, id, scope) reads scoped state
```

## 4. How to generate/regenerate screenshots

From `ui/`:

```bash
# Run the full visual regression suite and regenerate baselines
VISUAL_PIXEL=1 pnpm exec playwright test --config tests/visual/playwright.config.ts --update-snapshots

# Baseline output location:
gallery/baselines/chromium/<cell-id>-linux.png

# 89 cells total. All must pass. The legibility.spec.ts failure is pre-existing
# (Cytoscape-era "cy zoom" reference) and outside §9 acceptance.
```

Baseline cells are defined in `ui/tests/visual/matrix.ts` (`VISUAL_CELLS`). Each cell has:
- `id` — unique name (becomes the PNG filename)
- `group` — verification category (Renderers, Overlays, Layouts, States, etc.)
- `title` — human-readable label
- `surface` — coverage contract key (validated by `visual-coverage.test.ts`)
- `hash` — URL hash to load (e.g. `#panels=none&renderer=graph-2d`)
- `scenario` — optional engine scenario to load first
- `layout` — optional forced layout algorithm
- `prepare` — optional async setup function

**Important:** `--update-snapshots` only writes **missing** baselines. To regenerate all, delete the PNGs first:
```bash
rm gallery/baselines/chromium/*.png
VISUAL_PIXEL=1 pnpm exec playwright test --config tests/visual/playwright.config.ts --update-snapshots
```

## 5. How to instantiate multiple independent graph views

The mechanism exists but isn't wired into a layout yet. Steps:

1. **Choose view-ids** — e.g. `graph-view-1`, `graph-view-2`
2. **Wire `view-id` through the dock host** — `workspace-layout-host.ts` creates one host per layout cell. Each cell that renders a graph surface should pass a unique `view-id`:
   ```ts
   // In workspace-layout-host.ts or dock-host.ts, when creating graph-surface:
   <graph-surface view-id="graph-view-1"></graph-surface>
   <graph-surface view-id="graph-view-2"></graph-surface>
   ```
3. **Each `graph-surface` renders its own `graph-toolbar ?view-id={view-id}`** — the toolbar reads/writes the view's scope, not global atoms.
4. **Each `lazy-graph-viewport .viewId={view-id}`** → `graph-viewport` registers under that key in `active-viewport.ts`.
5. **Verify independence:** Open two graph panes, set different zoom/lens/layout in each, confirm they don't interfere.

## 6. Remaining work (checkboxes for TODO33)

```
### S7 — Multi-view graph compartmentalization (current)
- [ ] Compose a Workspace preset with two graph cells, each with a distinct view-id
- [ ] Wire view-id through workspace-layout-host / dock host to each graph-surface
- [ ] E2E test: two graph panes, independent lens/layout/zoom — change one, verify other unchanged
- [ ] E2E test: select node in pane 1, verify pane 2 selection is independent
- [ ] Verify spacegraph-viewport (3D) uses view-id for camera persistence
- [ ] Audit app-chrome: confirm no graph-specific controls remain in global chrome
- [ ] Regenerate visual baselines for multi-view preset
- [ ] Add multi-view preset cells to visual-coverage matrix

### S8 — Polish
- [ ] Run full §9 verification: typecheck, unit, design, a11y, craft, E2E golden, visual
- [ ] Update AGENTS.ui.md with multi-view registration points
- [ ] Update generated docs via pnpm readme
- [ ] Final review: answer all four AGENTS.ui.md acceptance questions
```

## 7. Verification commands

From `ui/`:

```bash
pnpm typecheck
pnpm test:unit          # 155 files / 1059 tests
pnpm test:design        # 15 tests
pnpm test:a11y          # 4 tests
pnpm test:craft         # 225 tests
pnpm test:e2e:golden    # 11 golden E2E (1 skipped: adaptive-exceedance needs scripted server)
VISUAL_PIXEL=1 pnpm exec playwright test --config tests/visual/playwright.config.ts --update-snapshots
```

**Full verify:** `pnpm verify` (typecheck + unit + design + craft + e2e:golden + ui:gallery)

## 8. File references

| File | Purpose |
|------|---------|
| `ui/src/client/core/view-scope.ts` | Per-view reactive state (13 atoms) |
| `ui/src/client/apps/shared/graph-toolbar.ts` | Per-view graph controls (zoom, layout, lens, layer, shape, mode, filter, aspect) |
| `ui/src/client/components/renderers/graph-surface.ts` | Graph renderer surface; toolbar inside, viewport inline |
| `ui/src/client/spacegraph/graph-surface.ts` | SpaceGraph viewport; scoped watchers + click handlers |
| `ui/src/client/spacegraph/graph-view-model.ts` | `buildGraphViewSpec(dimension, id, scope?)` |
| `ui/src/client/spacegraph/graph-viewport.ts` | 2D viewport; registers under viewId |
| `ui/src/client/spacegraph/spacegraph-viewport.ts` | 3D viewport (trace overlays) |
| `ui/src/client/spacegraph/lazy-spacegraph-viewport.ts` | Lazy 3D viewport; forwards viewId |
| `ui/src/client/components/lazy-graph-viewport.ts` | Lazy 2D viewport; forwards viewId |
| `ui/src/client/components/graph-minimap.ts` | Scoped viewport + selection minimap |
| `ui/src/client/components/graph-legend.ts` | Scoped lens legend |
| `ui/src/client/components/lens-controller.ts` | Scoped lens controller |
| `ui/src/client/core/store.ts` | `evaluateLens(lensId?)`, `getActiveLensModulation(lensId?)` |
| `ui/src/client/apps/shared/app-chrome.ts` | Global chrome (s-layout-menu restored; no graph controls) |
| `gallery/baselines/chromium/*.png` | 89 committed visual baselines |
| `gallery/README.md` | Gallery structure documentation (deleted — image-only per user request) |

## 9. Notes for the next developer

- **Do not add an HTML gallery page.** The user explicitly wants only organized subdirectories of image files (`gallery/baselines/chromium/`).
- **Do not modify `ui/spacegraphjs7/`** — it's a self-contained dependency.
- **Lit shadow DOM:** `graph-toolbar.innerHTML` will read as empty in DOM queries because Lit renders into shadow roots. Don't use `innerHTML` to verify toolbar content; use Playwright locators with `data-action` or accessible names.
- **`--update-snapshots` is additive only.** Delete baselines first to force full regeneration.
- **The legibility.spec.ts failure is pre-existing** (references "cy zoom" from the Cytoscape era). It's outside §9 acceptance and was failing before this session.
- **`s-layout-menu` belongs in `app-chrome`** — it's docking/workspace chrome. Graph-specific controls (layout algorithm, lens, zoom) belong in `graph-toolbar` inside `graph-surface`.

---
**Next session starts here:** Compose a multi-view Workspace preset with two graph panes, wire `view-id` through the dock host, and add E2E tests proving independent view state.