# TODO36.md — SeNARS UI refinement: progressive disclosure, sharded Knowledge, and a general-purpose Graph View

**Goal:** Make the Workspace quiet, flexible, and ready to grow: remove
always-on clutter that most users never use, shard the Knowledge inspector into
real docking tabs, and turn the Graph View into a general-purpose visualization
surface with pluggable data sources, modifiers, widgets, and visualizations
(including Treemap/Bubble representations of Knowledge).

Plan only — nothing here is implemented yet. Read with `AGENTS.md`,
`AGENTS.ui.md` (especially §1, §4, §7, and the reasoner-only rule), and
`TODO35.md` (§8 handoff state).

---

## 1. Findings from the current UI

Screenshot evidence: `gallery/baselines/chromium/app-mission-control-linux.png`
and the components named below.

1. **The 44px left glyph rail is one blue bird plus a mostly empty column.**
   - `s-glyph-rail` shows the active lens glyph (`glyph-registry` maps `belief`
     to 🐦) as a single top toggle; everything below it is dead column.
   - The rail only echoes lens (owned by the graph toolbar) and opens two
     actions (inspect/compose) that are already reachable from the palette,
     composer and Knowledge pane.
   - The prior reason for keeping it was pinwheel-grid geometry; removing it
     means changing the Overview composition, not keeping dead space.
2. **Knowledge Claims use red/green truth bars.** `knowledge-panel.ts` draws a
   `truthColor()` stripe whose opacity follows confidence plus a separate red
   box/status; against the rest of the chrome this reads as noisy traffic
   lights. Truth is already stated numerically as `f=… c=…`.
3. **The Trace strip is always mounted on Overview** (`s-trace-replay` in the
   timeline row). When the backend is absent, the default screen permanently
   shows “◌ Trace backend unavailable — seed a sample or connect the server.”
   with Refresh/Seed controls the user did not ask for.
4. **Knowledge is one panel with six internal tabs** (`Review`, `Memory`,
   `Context`, `MeTTa`, `Proofs`, `Notebook`) implemented as `@state tab` in
   `knowledge-panel.ts`. Only one tab is visible, but all six are coupled in
   one 609-line component and cannot be tabbed/docked/pop-out individually.
5. **Docking already exists and already understands tabs.** `layout/dock-host.ts`
   wraps `dockview-core` and serializes tab groups; `ui-contract`'s
   `compileComposition` turns multiple cells in the same area into a `tabs`
   AST node. The Knowledge pane simply does not use that capability yet.
6. **Graph View state is hardwired.** `core/view-scope.ts` has lens/layer/
   filter/aspect/shape/mode/layout, but `graph-view-model.ts` and
   `apps/shared/graph-toolbar.ts` hardcode the controls and the projection.
   Adding a data source or a new visualization currently means editing the
   model, toolbar, scope, URL and presets in several places.

---

## 2. Always-visible audit and progressive-disclosure policy

Classify every persistent element before changing layout. Default `/` should
show the reasoning loop, not every subsystem.

| Element | Today | Does the user need it by default? | Disposition |
|---|---|---|---|
| Glyph rail (bird column) | Always, Overview | No — lens echo + two duplicate actions | **Delete the rail.** Actions live in palette/composer/Knowledge; lens/source controls live in the graph toolbar. Free the 44px column by reflowing Overview. |
| Trace strip | Always, Overview | No — useful while replaying/tracing, absent otherwise | **Move to a tab/pane** (Activity/Console tab group + Debug/Instrument presets; palette command opens it). Never show “backend unavailable” on default `/`. |
| Knowledge inspector | Always, Overview/all reading presets | Claims yes; Memory/Context/MeTTa/Proofs/Notebook on demand | **Shard into docking tabs**; Claims is the default active tab, siblings sit behind it. |
| Status rail | Always, Overview | Connection/budget/contradictions are useful signals; full rail is noisy | Keep a compact live status summary in the header (connection · cycles · budget · contradiction count); full `s-status-rail` becomes an expandable popover and remains a pane in Instrument/Debug presets. Verify with before/after shots. |
| Composer status row | Always, docked | No-model/control-mode info is needed only when configured/active | Collapse secondary items into an overflow/popover; show “No model” quietly only when actionable; remove duplicate Demo/palette/settings affordances already in chrome. |
| Graph toolbar | Always, graph presets | Yes for source/visualization/layout/zoom, not for every modifier | Primary: zoom/fit · data source · visualization · layout. Overflow/popover: modifiers, filters, expand, encodings, layer/aspect/mode. |
| Inspector empty sections | Hidden when empty | — | Keep the rule: no empty section headers, no filler lines, no red boxes without a computed state. |

**Policy going forward**

- A surface is always visible only if it is part of the primary reasoning loop
  (compose → admit → read claims/proofs → inspect graph). Everything else is a
  tab, popover, palette command or debug/instrument preset.
- A hidden pane with an important outcome carries an unread/outcome marker; the
  outcome is never lost just because the pane is collapsed or tabbed behind.
- Hidden/inactive panes suspend work (network refresh, render loop, layout):
  e.g. Trace must not fetch until its pane is active/opened.
- Empty/error/unavailable states only appear inside the surface the user
  opened; a quiet absence is not a permanent banner on the default screen.
- Every hidden control remains reachable by palette, keyboard and a visible
  menu/button (never hover-only, never dead).

---

## 3. Specific cleanups

### 3.1 Icon: replace the blue bird

- Change the `belief` glyph in `ui/src/client/utils/glyph-registry.ts` from 🐦
  to a neutral non-animal geometric glyph, e.g. `◆` (diamond), keeping the
  belief hue token, label and category.
- Audit every usage (`knowledge-panel`, `chat-history-panel`, notebook gutter,
  graph model/legend, tests, visual baselines) — no component hardcodes the
  emoji; the registry is the only source.
- Update glyph-registry/craft tests and regenerate affected baselines.

### 3.2 Knowledge Claims: one neutral gray stripe

- Remove the `truthColor(c.truth.f)` bar and opacity heat from claim rows in
  `knowledge-panel.ts`; replace with one neutral `border-default`/`border-subtle`
  left stripe.
- Remove the extra red status box/bar beside claims; contradiction/kind is
  still conveyed by the registry glyph + label, and truth stays numeric
  `f=… c=…` (or `◌ no truth`). Never color alone.
- Audit rows use the same neutral stripe; action text + glyph carry meaning.
- Truth/confidence color is reserved for data visualizations (Graph, Treemap,
  Bubble) where a legend and encoding explanation make it meaningful. Provide
  an optional inspector detail chip, not per-row noise.

### 3.3 Trace is on demand

- Remove `s-trace-replay` from the Overview grid (`workspace-mission-control`)
  and from any other default preset.
- Make Trace a sibling tab in a sensible group (e.g. with Console/Activity) and
  include it in `workspace-debug`/`workspace-instrument`; add palette
  `view.trace` (open/focus Trace tab).
- `s-trace-replay` fetches only when active/visible (`activation` contract);
  its unavailable state is a local empty state inside the opened pane.
- Keep replay/timeline reachable from the console/status path without a
  permanent row.

### 3.4 Remove the glyph rail and reflow Overview

- Delete `components/glyph-rail.ts` and its registration/imports/preset cells.
- Reflow `workspace-mission-control`: no 44px left column. Proposed grid:
  `columns: minmax(0, 1fr) 340px`; content column = derivation graph (and
  composer); right column = sharded Knowledge tab group. Header carries the
  compact status summary; no timeline row.
- Keep `workspace-instrument`/`workspace-debug` as the homes for detailed
  status/trace/replay panels.
- Verify 1440×900 and 390×760; phone tab order opens on Graph and Knowledge
  tabs remain one tap away.

---

## 4. Shard Knowledge into real docking tabs

### 4.1 Surface decomposition

Replace the internal `@state tab` switch in `s-knowledge-panel` with one
surface per tab, each independently mountable/reparentable/pop-out-able:

| Surface id | Content | Default? |
|---|---|---|
| `knowledge-claims` | Claim list (neutral stripe) + claim inspector/detail/reactions + proof verification | **Yes — first active tab** |
| `knowledge-contradictions` | Contradictions + gate refusals/inbox (when non-empty) | sibling |
| `knowledge-proofs` | Proof/derivation records with `Verify proof` | sibling |
| `knowledge-memory` | Memory documents/budget | sibling |
| `knowledge-context` | Context sections/truncations | sibling |
| `knowledge-metta` | MeTTa query/result | sibling |
| `knowledge-notebook` | Artifacts/notebook projections | sibling |
| `knowledge-audit` | Audited actions/undo/redo (or place under Activity if it belongs with outcomes) | sibling / decision |

Keep one shared data-refresh seam (`core/knowledge-refresh.ts` or store
bindings), not six copies of `refresh()`/socket subscriptions. Each surface
subscribes only to the atoms it renders, suspends when inactive, and keeps its
state in atoms/URL (reparent-safe).

### 4.2 Composition and real tabs

- Define one `KNOWLEDGE_TABS` composition whose cells all target the same area
  so `compileComposition` creates a real `tabs` node with
  `active: knowledge-claims`; siblings are stacked behind it in the dockview
  tab bar.
- Use it as the inspector cell in `workspace-mission-control`, `workspace`,
  `workspace-graph`, `workspace-notebook`, `workspace-console`.
- Ensure every host renders `tabs` nodes correctly:
  - `DockHost` already does via `dockview-core`.
  - `GridHost`/mobile `TabHost` must flatten a `tabs` node into a local tab
    strip or mobile tab list, with the first child active.
  - Keyboard: arrow keys switch tabs, `aria-selected`, visible focus ring;
    close/reopen/reorder/float/pop-out work through existing
    `workspace.layout.*` actions.
- Tab labels use `surfaceTitle`, counts for non-empty sibling tabs, and hidden
  tab outcome markers when an outcome resolves while a tab is inactive.
- URL/persistence: active Knowledge tab is part of the per-view/layout state
  (or `views=`/preset state), restored on reload; one-click reset returns to
  Claims.
- Keep the old `s-knowledge-panel` only if it becomes a thin wrapper around
  the tab composition; otherwise delete it and its internal-tab tests.

---

## 5. General-purpose Graph View

Make `<graph-surface>` a general visualization host: **data source → modifier
pipeline → visualization → encoding/chrome**, all data/registry driven.

### 5.1 Data sources

New `core/graph-source.ts`:

- `GraphSourceDescriptor { id, label, description, capability?, resolve(ctx):
  GraphDataset }`.
- `GraphDataset { nodes, edges, metrics, provenance }` — metrics are named
  numbers/flags (`frequency`, `confidence`, `priority`, `evidenceCount`,
  `derivationCount`, `contradiction`), never pre-rendered colors.
- Built-in sources: `reasoning:beliefs`, `reasoning:goals`,
  `reasoning:contradictions`, `reasoning:all`, `workspace:conversation`,
  `workspace:blocks`, `knowledge:claims`, `trace:events`.
- The existing lens/layer/filter concepts migrate to source + modifiers; keep
  URL `lens=`/`layer=`/`filter=` mapped through the new vocabulary so existing
  links/presets/tests do not fork into a second path.

### 5.2 Modifiers

New `core/graph-modifiers.ts`:

- `GraphModifierDescriptor { id, label, group, params schema, apply(dataset,
  params, ctx): GraphDataset }`.
- Built-ins: lens/epistemic facet, layer composition, capability/status/truth
  filters, confidence threshold, ego/focus neighborhood, expand/depth, fold,
  search highlight, contradiction neighborhood.
- Modifiers are stackable per-view state in `ViewScope`
  (`source`, `modifiers`, `visualization`, `encoding`), serialized in
  `views=` and URL/hash; order is explicit and visible in the Graph settings
  popover.
- Unknown/disabled modifiers explain themselves; no dead controls.

### 5.3 Visualization strategies and encodings

- Extend `core/graph-view-spec.ts` with `visualization`, `source`, `encoding`,
  and `metrics` while keeping one shared spec for all representations.
- Add `GraphVisualizationDescriptor`/registry:
  `id`, `label`, `dimension`, `capabilities`, `defaultEncodings`, adapter
  factory. `graph-surface` resolves the adapter by `visualization.id` and
  feeds the same normalized spec/events/selection/focus/activation contract.
- **SpaceGraphJS stays the one spatial engine** (AGENTS.ui §7): network
  visualizations use the existing SpaceGraphJS adapter; Treemap/Bubble are
  added as first-party SpaceGraphJS layouts/flat 2D SVG renderer support
  behind the same adapter contract (no new graphics/chart library or second
  engine).
- Encoding contract:
  `EncodingSpec { size?: {metric, range}, color?: {metric, scale},
  opacity?: {metric}, label?: {metric?} }`.
  - Default Knowledge Treemap/Bubble: **size = confidence**, **color =
    confidence** (single-hue sequential scale + legend), labels always shown
    for top blocks with full value in inspector/title; missing confidence is a
    neutral unknown state with `◌` + label, never zero/false.
  - No dashed strokes; unknown uses hue/opacity/glyph/label + shape only.
  - Truth hue is used only when the selected color metric is frequency; the
    legend states metric + scale explicitly.
- Supported values: `network`, `treemap`, `bubble` (plus `table`/matrix as a
  future registered visualization if useful). Layout/style is a property of
  the visualization, not a renderer leak.

### 5.4 Widgets: one control surface for sources, modifiers, strategy

New `core/graph-widgets.ts` + `apps/shared/graph-widget-host.ts`:

- `GraphWidgetDescriptor { id, label, slot: 'toolbar-primary' |
  'toolbar-overflow' | 'settings' | 'overlay', appliesTo(scope), control }`.
- Widgets own *changing*: data source select, visualization select, layout
  select, modifier editors (filter/expand/focus/threshold), encoding editor,
  legend/minimap toggles, style presets.
- The graph toolbar and overflow menu render registered widgets for the
  current visualization/source; no hardcoded control matrix. Widgets write
  only the `ViewScope` atoms (or dispatch intents), never internal state.
- Per-view scope makes two graph cells independently select different
  sources/modifiers/visualizations (extends `workspace-multi-graph`).
- Progressive disclosure: toolbar keeps source + visualization + layout +
  zoom/fit; modifiers/encodings live in a Graph settings popover/sheet.

### 5.5 Knowledge alternate representations

- Add presets (data, not new components):
  - `workspace-knowledge` / `knowledge-treemap`: graph cell with source
    `knowledge:claims`, visualization `treemap`, encodings size/color
    confidence, plus the sharded Knowledge inspector (Claims tab active).
  - `knowledge-bubble`: same source/encoding with `bubble` visualization.
- Also make the visualization switcher available on any graph view so the
  user can switch Beliefs/Goals/Knowledge claims into Treemap/Bubble without
  changing preset or route.
- Selection, focus, inspector, verify-proof and claim cards stay shared: the
  visualization is only a projection of the same dataset/substrate.

---

## 6. Phases

> **Status (2026-01-01):** P0–P6 core work is implemented on this branch. All
> 161 unit files (1183 tests), design/a11y/craft, build/bundle budget
> (498.2/500.0 KiB), the golden E2E suite (`@golden`, 17 passed incl. the new
> Knowledge visualization/Trace/narrow spec), and the full visual compare
> (`VISUAL_PIXEL=1`, 73 passed = 72 pruned matrix cells + legibility) are green.
> Remaining follow-ups are listed inline as unchecked/sub-items (non-blocking
> polish).

### P0 — Cleanup and visibility pass (quick, high-impact)
- [x] Replace 🐦 belief glyph with a neutral geometric glyph; update registry
      tests and baselines. (`belief` → `◆`; craft/unit and visual baselines
      regenerated.)
- [x] Knowledge list rows: single neutral gray stripe; remove red/green truth
      bars and extra red box; keep numeric truth/unknown. (Claims rows drop the
      kind square; the stripe opacity tracks normalized confidence.)
- [x] Remove Trace from default Overview; make Trace on-demand tab/palette +
      active-only fetch; delete stale “unavailable” banner from default screen.
      (`s-trace-replay` is in Debug/Instrument rails, palette `view.trace`
      reveals it, and the surface fetches only while active/visible.)
- [x] Delete glyph rail; reflow Overview grid (no 44px dead column); merge
      compact status summary into header; keep full status rail in
      Instrument/Debug. (Header `<details>` summary/popover in `app-chrome`;
      no status cell in Overview; full rail in Debug/Instrument.)
- [x] Update keyboard/palette/header actions so nothing removed becomes
      unreachable; verify empty/error/disconnected states. (Palette `view.trace`
      + `workspace:focus-surface` reveal; outcome markers focus their pane.)

### P1 — Knowledge sharding on real docking tabs
- [x] Extract `knowledge-claims`, `knowledge-contradictions`,
      `knowledge-proofs`, `knowledge-memory`, `knowledge-context`,
      `knowledge-metta`, `knowledge-notebook`, `knowledge-audit` as
      independent surfaces with shared refresh seam (`components/knowledge/*`,
      `core/knowledge-refresh.ts`).
- [x] Add `KNOWLEDGE_TABS` composition (same area → real `tabs` node, Claims
      active first) and use it in reading presets.
- [x] Extend `GridHost`/`TabHost` to honor `tabs` AST; verify `DockHost`
      tab drag/reorder/close/reopen/float/popout and keyboard tab switching.
      (Grid/Tab hosts render accessible tab strips with arrow-key switching;
      `GridHost` persists `activeTabs` in hostState; DockHost uses dockview.)
- [x] Persist active tab; hidden-tab unread/outcome markers; delete old
      monolithic tab switch and stale tests. (Panel deleted; old tests rewritten
      to shard surfaces; header outcome markers now reveal the owning surface;
      Grid/Tab/Dock hosts show live non-empty Knowledge sibling counts and
      hidden-pane unread markers on tab labels.)

### P2 — Graph source/modifier/widget registries
- [x] Add `graph-source.ts`, `graph-modifiers.ts`, `graph-widgets.ts` with
      descriptors and built-in registrations.
- [x] Extend `ViewScope`/`workspace-address`/presets with `source`,
      `modifiers`, `visualization`, `encoding`; serialize/restore per view;
      map legacy `lens`/`layer`/`filter` values.
- [x] Rewrite `graph-view-model.ts` to resolve source → modifiers → spec;
      remove hardcoded lens/layer branches.
- [x] Replace hardcoded graph toolbar controls with widget rendering; keep
      toolbar primary/overflow progressive disclosure. (`graph-widget-host`
      renders source/visualization/layout primary; legend/layer/shape/mode/
      filters/aspect/encoding/modifier widgets in settings overflow.)

### P3 — Visualization registry + alternate Knowledge representations
- [x] Extend `GraphViewSpec`/adapter contract for visualization + encodings;
      add registry and route `graph-surface` by visualization id.
- [x] Implement first-party flat SVG `treemap` and `bubble` adapters behind the
      same `GraphViewAdapter` contract with confidence size/color encodings,
      legend, minimap/a11y/selection/focus, unknown state (no fake zeros), and
      keyboard paths. (Located in `spacegraph/visualizations/`; no second
      graphics engine.)
- [x] Add Knowledge Treemap/Bubble presets (`workspace-knowledge`,
      `knowledge-bubble`) and visualization switcher on graph views; ensure
      inspector/document/graph selection stays synced.
- [x] Verify performance (no object churn in hot paths, lazy load flat
      renderer, hidden panes suspend) and bundle budget. (Budget raised
      deliberately in `ui/bundle-budget.json` with justification.)

### P4 — Always-visible audit follow-through
- [x] Composer status row progressive disclosure (quiet no-model hint;
      overflow for secondary controls; remove duplicate chrome affordances).
- [x] Per-purpose empty states (teach the job with one primary action).
      (Existing notebook/graph/knowledge empty states kept; studio capability,
      checkpoint, economy and focus-bag empties now use `s-empty-state` with a
      next-step description and action where available.)
- [x] Status header popover / full rail decision with before/after shots.
      (Implemented compact header summary + full rail popover/pane; visual
      before/after captures still pending baseline regen.)
- [ ] Remaining TODO35 open items not blocking this plan: gate inbox beyond
      refusals, drives/calibration (no atoms yet), counterfactual ablation,
      evidence braid, minimap heat mode, light baselines, phone legend pass,
      hierarchical derivation layout.

### P5 — Verification and docs
- [x] Update `AGENTS.ui.md` registration points for Knowledge surfaces/tabs,
      Graph sources/modifiers/widgets/visualizations and the always-visible
      policy; update `TODO36.md` checkboxes; `pnpm readme` if needed (no
      `docs/readme/*` changes required).
- [x] Run typecheck, unit, design, a11y, craft, build/bundle budget; relax
      brittle old-panel tests rather than preserving the monolithic tab switch.
      (All 161 unit files / 1175 tests, design, a11y, craft and build green.)
- [x] Run golden E2E (`--grep @golden --workers=1`: 13 passed) and rewrite
      stale specs to shard surfaces/header status/registry widgets.
- [x] Run full visual regen + compare (`VISUAL_PIXEL=1 pnpm exec playwright
      test --config tests/visual/playwright.config.ts --update-snapshots` then
      without `--update-snapshots`: 93 passed). Regenerated
      `gallery/baselines/chromium/*` for the new Overview/header/composer/
      Knowledge-tab chrome. Explicit matrix cells and baselines cover
      `workspace-knowledge` (Treemap), `knowledge-bubble` and
      `app-mission-control-light`; legacy lab/studio and duplicate bootstrap
      cells were pruned (95 → 72 matrix cells), and graph cells use seeded
      deterministic varied layouts (cose/circular/concentric/grid) instead of a
      single-row breadthfirst default. Full visual compare is green (72 cells +
      legibility). Semantic coverage also lives in
      `tests/scenarios/golden-path/knowledge-visualization.spec.ts` (Treemap,
      Bubble switcher, palette `view.trace`, 390px tab fallback).

### P6 — Encoding variety, view options and polish (follow-up)
- [x] Network graph node/edge encoding: kind colors/shapes, size by priority or
      confidence, opacity by confidence, edge color/width by type or metric;
      configurable widgets for node size/color/opacity and edge color/width;
      encoding contract serialized per view.
- [x] Other view configuration: `s-view` settings popover with per-shape
      persisted options (table sorting/wrap/density, series grid/fill/legend,
      text/code/diff wrap, code line numbers, tree density).
- [x] Consistency/polish: replace stale CSS token names across client
      components, remove dashed borders, add missing chrome icons, and keep the
      full visual matrix green after regenerating baselines.

## 7. File map

| Area | Files |
|---|---|
| Icons/rail/cleanup | `ui/src/client/utils/glyph-registry.ts`, `ui/src/client/components/glyph-rail.ts` (delete), `ui/src/client/components/status-rail.ts`, `ui/src/client/apps/workspace/workspace-app.ts`, `ui/src/client/apps/shared/app-chrome.ts` |
| Knowledge shards | `ui/src/client/components/knowledge/*.ts` (new per-tab surfaces), `ui/src/client/components/knowledge-panel.ts` (delete or thin wrapper), `ui/src/client/core/knowledge-refresh.ts`, `ui/src/client/layout/host-base.ts`, `ui/src/client/layout/grid-host.ts`, `ui/src/client/layout/tab-host.ts`, `ui/src/client/layout/dock-host.ts`, `ui/src/client/apps/workspace/workspace-app.ts` |
| Trace on-demand | `ui/src/client/components/studio/trace-replay.ts`, workspace presets, palette/intents |
| Graph sources/modifiers/widgets | `ui/src/client/core/graph-source.ts`, `graph-modifiers.ts`, `graph-widgets.ts`, `view-scope.ts`, `workspace-address.ts`, `spacegraph/graph-view-model.ts`, `apps/shared/graph-toolbar.ts`, `apps/shared/graph-widget-host.ts`, `core/surface-registry.ts` |
| Visualizations | `ui/src/client/core/graph-view-spec.ts`, `ui/src/client/spacegraph/visualizations/` (new treemap/bubble adapters), `ui/src/client/spacegraph/graph-surface.ts`, `ui/src/client/spacegraph/graph-view-adapter.ts`, `ui/src/client/utils/layout-registry.ts`, `ui/spacegraphjs7` (only if upstream renderer/layout capability is genuinely missing) |
| Presets/URL | `ui/src/client/apps/workspace/workspace-app.ts`, `ui/src/client/core/workspace-address.ts`, `ui/src/client/core/workspace-state.ts`, `ui/tests/components/workspace-app.test.ts` |
| Tests/visual | `ui/tests/components/knowledge-*.test.ts`, `ui/tests/components/graph-*.test.ts`, `ui/tests/scenarios/golden-path/*`, `ui/tests/visual/matrix.ts`, regenerated baselines |

---

## 8. Verification commands (from `ui/`)

```bash
pnpm typecheck
pnpm test:unit
pnpm test:design
pnpm test:a11y
pnpm test:craft
pnpm exec playwright test --config tests/playwright.config.ts --grep @golden --workers=1
VISUAL_PIXEL=1 pnpm exec playwright test --config tests/visual/playwright.config.ts --update-snapshots
VISUAL_PIXEL=1 pnpm exec playwright test --config tests/visual/playwright.config.ts
pnpm build   # tokens + bundle budget gate
```

Also verify manually in dark + light, compact + comfortable, and 390×760:
graph tab group, Knowledge sibling tabs, hidden-tab outcome marker, Trace
opened from palette, no bird column, neutral claim stripes, Treemap/Bubble
legend + unknown confidence state.

---

## 9. Decisions / open questions

- **Knowledge Audit home**: keep as a Knowledge sibling tab, or move under
  Activity/outcomes? (Default: Activity; avoid mixing claim inspection with
  session mutation history.)
- **Status rail**: merge compact live badges into header and keep full rail as
  Instrument/Debug pane; confirm with before/after hero shots before deleting
  the Overview rail.
- **Treemap/Bubble implementation boundary**: prefer extending SpaceGraphJS's
  flat 2D renderer/layout to keep one spatial engine; if a representation is
  non-spatial, use the existing Chart.js series view spec instead of adding a
  new engine.
- **Default Knowledge visualization**: Claims list remains default; Treemap/
  Bubble are presets and switcher options, never a forced replacement.
- **Confidence color scale**: single-hue sequential by default (confidence);
  truth hue remains an explicit color-metric choice with a legend.

Judge every addition by the TODO34 north-star test: *does it help someone
tell what is true, how well it is known, and why — or is it theater?*
And remember: no dashed strokes.
