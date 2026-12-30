# TODO33.md — SeNARS UI: Multi-View Graph Compartmentalization

**Goal:** Finish compartmentalizing the graph UI so every graph view owns all of its controls
(zoom, layout, lens, layer, filter, shape, mode, aspect, selection). No global toolbar state
leaks between panes. Multiple independent graph views can coexist in one Workspace, each with
its own viewport state.

**Status:** Complete (S7 + S8). The `workspace-multi-graph` preset composes two scoped graph
views side by side; `view-id` is wired authoring-data → layout AST → every host. Two plumbing
bugs found and fixed on the way (see §9): Lit `?view-id=` boolean bindings never set the
`viewId` property, and the scoped toolbar's global `graph:layout` emit re-laid-out every pane.
Verification: typecheck clean; 1066 unit tests; design 15; a11y 4; craft 225; E2E golden
12 passed + 1 skipped (pre-existing); 90 visual baselines in `gallery/baselines/chromium/`
(all regenerated from current code after the toolbar wrap/select-sync changes and verified
deterministic by a full compare pass: 90 passed, 1 pre-existing legibility failure).
Baselines were visually inspected (full-page + 2× toolbar crops) — see §9 lessons.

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
| `viewId` on composition cells → `PaneLayout` → hosts (`BaseLayoutHost.paneElement`, dock `PaneMeta`/params, `CompositionView`) | Done | `ui-contract/src/framework/composition.ts`, `ui-contract/src/framework/workspace-layout.ts`, `ui/src/client/layout/host-base.ts`, `ui/src/client/layout/dock-host.ts`, `ui/src/client/components/composition-view.ts` |
| `workspace-multi-graph` preset — two `graph-surface` cells (`graph-view-1`/`graph-view-2`) at `?preset=workspace-multi-graph` | Done | `ui/src/client/apps/workspace/workspace-app.ts` |
| `view-id` attribute actually mapped: every `viewId` property declares `attribute: 'view-id'`; templates use `.viewId=` property binding (was `?view-id=` boolean attr — property stayed `undefined`) | Done | all `viewId` declarations + `graph-surface.ts` (renderer + spacegraph) templates |
| Renderer `graph-surface` reads scoped `shape`/`mode` (toolbar wrote scope, surface read globals) | Done | `ui/src/client/components/renderers/graph-surface.ts` |
| Scoped toolbar layout change no longer emits global `graph:layout` (leaked into every pane) | Done | `ui/src/client/apps/shared/graph-toolbar.ts` |
| 3D `spacegraph-viewport` registers keyed by `viewId` like 2D; base viewport restores scoped camera on mount | Done | `ui/src/client/spacegraph/spacegraph-viewport.ts`, `ui/src/client/spacegraph/graph-surface.ts` |
| E2E twin-pane independence (lens, layout, zoom, selection) + unit scope/compile/attribute tests | Done | `ui/tests/scenarios/golden-path/multi-graph.spec.ts`, `ui/tests/components/view-scope.test.ts` |
| `AGENTS.ui.md` multi-view registration points | Done | `AGENTS.ui.md` |
| Per-cell `view` seed (initial lens/layer/layout/… applied once at scope creation); twin preset seeds pane 1 `both/breadthfirst`, pane 2 `concepts/grid` | Done | `ui-contract` `ViewSeed`, `core/view-scope.ts`, hosts + dock carry `view` like `viewId` |
| Graph toolbar wraps in narrow panes instead of clipping controls behind horizontal scroll; layout select re-syncs after options mount (was stuck showing first option) | Done | `ui/src/client/apps/shared/graph-toolbar.ts` |
| Adapter `fit(policy, ids?)` — optional visible-id framing (used by the twin visual cell for pane 2; default framing unchanged) | Done | `ui/src/client/spacegraph/graph-view-adapter.ts` |

## 2. Gaps — all closed in S7

| Gap | Resolution |
|-----|------------|
| Multiple independent graph views not composed in a Workspace layout | `workspace-multi-graph` preset: two `graph-surface` cells, `viewId: 'graph-view-1'` / `'graph-view-2'` |
| `view-id` not passed from parent host | `Cell.viewId` (ui-contract) → `compileCell` → `PaneLayout.viewId` → `BaseLayoutHost.paneElement` sets property + `dataset.viewId`; dock host carries it via `PaneMeta` + panel params (reopen/split/fallback included); `CompositionView` applies it too |
| Selection scoping not verified | E2E `multi-graph.spec.ts` (golden): select in pane 1 via its viewport click path, pane 2 scope stays `null`; lens/layout/zoom independence asserted in the same test |
| `app-chrome` graph-control audit | Audited: only `s-layout-menu` (docking), preset switcher, Commands/theme/density, outcome/status — no graph controls remain |
| 3D viewport camera persistence not keyed by `view-id` | `SpaceGraphViewport` now `registerViewportInstance(this, viewId ?? 'default')` (active-singleton only for unscoped); shared base restores `scope.viewport` on mount instead of always `$viewport`; `onCameraChange` already wrote scope |
| Screenshots possibly empty at capture | New baseline visually inspected: both panes render graph + own toolbar; cell re-run without `--update-snapshots` passes (deterministic) |

Bugs found while closing these (all fixed):

1. **`?view-id=${…}` boolean bindings never worked.** Lit `?attr=` sets a boolean attribute
   (`view-id=""`); the property is `viewId` with default attribute name `viewid`. Toolbar/
   minimap/legend scoping via templates was silently off. Fix: `attribute: 'view-id'` on every
   `viewId` property + `.viewId=` property bindings in templates.
2. **Renderer surface ignored scoped shape/mode.** Toolbar wrote `scope.shape/mode`; the surface
   rendered from global `$graphShape`/`$viewportMode`. Now watches/reads the scope when set.
3. **Scoped layout leaked globally.** `handleLayoutChange` emitted `graph:layout` on the bus;
   every saved viewport subscribed, so pane 2 re-laid-out (and its scope changed). Scoped branch
   now only sets its scope — its own viewport watches that atom.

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

Done in S7 — reference implementation is the `workspace-multi-graph` preset. General recipe:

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
### S7 — Multi-view graph compartmentalization (done)
- [x] Compose a Workspace preset with two graph cells, each with a distinct view-id
      → `workspace-multi-graph` (`graph-view-1`, `graph-view-2`)
- [x] Wire view-id through workspace-layout-host / dock host to each graph-surface
      → Cell.viewId → PaneLayout → BaseLayoutHost.paneElement (+ dock PaneMeta/params, CompositionView)
- [x] E2E test: two graph panes, independent lens/layout/zoom — change one, verify other unchanged
      → `ui/tests/scenarios/golden-path/multi-graph.spec.ts` (@golden; drives real toolbar handlers)
- [x] E2E test: select node in pane 1, verify pane 2 selection is independent (same spec)
- [x] Verify spacegraph-viewport (3D) uses view-id for camera persistence
      → keyed registration + scoped restore in shared base
- [x] Audit app-chrome: confirm no graph-specific controls remain in global chrome (clean)
- [x] Regenerate visual baselines for multi-view preset → 90th PNG, deterministic on re-run
- [x] Add multi-view preset cells to visual-coverage matrix → `workspace-multi-graph` appPage cell

### S8 — Polish (done)
- [x] Run full §9 verification: typecheck ✓, unit 156 files / 1066 ✓, design 15 ✓, a11y 4 ✓,
      craft 225 ✓, E2E golden 12 passed + 1 skipped (pre-existing) ✓, visual 90 passed +
      1 failed (pre-existing legibility.spec.ts "cy zoom" reference, outside acceptance) ✓
- [x] Update AGENTS.ui.md with multi-view registration points
- [x] Update generated docs via pnpm readme (regenerated; no section changes needed)
- [x] Final review: answer all four AGENTS.ui.md acceptance questions (below)

Acceptance answers (AGENTS.ui.md §1 acceptance questions):
1. First-time user, one screen, no docs? Yes — `?preset=workspace-multi-graph` opens on the
   Twin Graph preset switcher entry; each pane keeps the standard empty state guidance.
2. Expert reaches every knob without leaving the workspace? Yes — each pane's own toolbar
   carries zoom/layout/lens/layer/shape/mode/filter/aspect, now truly independent per pane.
3. Honest when backend absent/slow/empty/errors? Unchanged — scoped surfaces render the same
   shared atoms and empty states; scoping only forks view state, never data.
4. Reduces duplication, no second path? Yes — one parameterized cell field (`viewId`) through
   the existing contract/hosts; no new surface, renderer, or gallery machinery.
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
- **Lit attribute bindings:** `?foo=${value}` is a *boolean* binding. For string-valued
  properties use `.prop=${value}` in templates, and declare `attribute: 'kebab-name'` on the
  property if the kebab attribute should also work. The old `?view-id=` bindings silently
  left `viewId` undefined — scoping was off while looking wired.
- **Scoped controls must not emit global events.** `graph:layout` has subscribers in every
  viewport; a scoped toolbar setting its scope atom is sufficient (its viewport watches it).
  Same rule applies to zoom/fit (already scoped-only) and any future global bus events.
- **E2E zoom assertions need settle time:** both panes fit/write their scoped cameras on
  mount, so snapshot baseline state only after the zoom pair is stable — otherwise mount-time
  camera writes look like cross-pane interference.
- **Verify baseline PNGs by absolute path + mtime/md5, not by eye alone:**
  `--update-snapshots` only writes *missing* files, and a relative `rm` from the wrong cwd
  silently no-ops — you can end up comparing/reading a stale PNG for several runs while the
  code changed underneath. Delete with absolute paths and confirm mtime after regen.
- **Id-based `fitView(ids)` framing excludes HTML-body (workspace card) bounds** — it frames
  sphere nodes beautifully but pushed breadthfirst cards off-camera. Use it only where the
  rendered nodes are engine spheres (twin pane 2), never as the default fit.
- **Screenshot claims need a crop-level check:** downscaled full-page PNGs hide select text
  and clipping. Crop toolbar regions at 2× (PIL) before declaring a baseline good.

---
**Next session starts here:** TODO33 is complete — S7/S8 shipped, including per-cell `view` seeds and the wrapping toolbar. Remaining optional polish: split-pane (`dock-host` split action) shares the source pane's `viewId` (linked views) by design; pane 1's breadthfirst framing keeps the engine-standard fit (id-based fit excludes HTML-body bounds).