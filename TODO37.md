# TODO37.md — SeNARS UI: encoding depth, view configuration completeness, and consistency hardening

**Goal:** Finish the residual UI follow-ups left after TODO36: deepen graph
encoding and legends, complete view-options persistence and parity, add CSS-token
hygiene gates, and close the remaining TODO35 instrumentation/polish items.

Read with `AGENTS.md`, `AGENTS.ui.md`, and `TODO36.md` (§6–§9 handoff state).
**Do not run visual pixel baseline update/compare as routine work** — it is
opt-in only when explicitly requested (`AGENTS.ui.md §12`).

---

## 1. Handoff state (TODO37 P0–P4 complete; light baseline refresh opt-in)

- TODO36 P0–P6 core work committed:
  - `07b0388bf` Knowledge tab indicators/counts/unread markers, studio empty states.
  - `34e7ac29e` varied graph layouts, visual matrix pruning (95 → 72 cells), claim stripe confidence opacity.
  - `86cbf0ba9` graph metric encodings, view options, CSS token cleanup, icons.
  - `1166c50df` visual compare made opt-in only in TODO36/AGENTS.ui.
- TODO37 progress:
  - P0 encoding depth/legend complete: adapter style update tests, workspace-edge
    encoding, separate `edgeOpacity` metric/widget, deeper truthful legend
    (`spacegraph/graph-legend.ts`), flat legend parity.
  - P1 view configuration complete: `viewOptions=` URL/workspace mirror with
    localStorage fallback, per-shape/all reset, adapter `optionKeys` filtering
    for embedded views, `aria-sort` + keyboard sorting, option tests.
  - P2 token hygiene complete: `tests/design/tokens.test.ts` gate, hardcoded
    component colors replaced with semantic tokens/`color-mix`, theme parity
    green.
  - P3 complete: gate inbox filters, minimap heat mode, collapsible phone legend,
    drives/calibration atoms + honest uncalibrated inspector, read-only
    counterfactual source-ablation panel, evidence-independence braid, and
    hierarchical derivation tree with roving-tabindex keyboard path.
  - P4 complete: quiet header grouping + consistent icon sizing, duplicate
    claim count removed, studio/instrument token + unit checks green, visual
    matrix pruned and coverage preserved via `covers`.
  - Visual matrix pruned from 72 to 54 cells / 53 baselines (18 redundant
    baselines removed, covered by `covers`): duplicate default panels/overlays/
    states, near-identical conversation/reasoning layout captures, duplicate
    renderer cells, and the obsolete contradiction-badge/scenario captures.
    `app-mission-control-light` now uses `#theme=light`; its stale duplicate
    baseline was removed and awaits the next opt-in pixel update.
- Green verification at TODO37 handoff:
  - `pnpm typecheck`
  - `pnpm test:unit` — 165 files passed
  - `pnpm test:design` — 17 tests
  - `pnpm test:a11y` — 4 tests
  - `pnpm test:craft` — 314 tests
  - `pnpm generate:visual-cells:check` — 18 generated cells fresh
  - `pnpm build` — bundle budget 512.1 / 520.0 KiB gzip
  - Golden E2E not rerun in this pass; visual pixel compare intentionally not run.
- Visual matrix/baselines exist, but **pixel compare is intentionally not part
  of routine verification**. Do not run it during active UI work.

---

## 2. Findings and targets

1. **Graph encodings are implemented in the model/adapter but need depth proof.**
   - `spacegraph/graph-encoding.ts` resolves node kind/shape, size, opacity,
     edge color/width.
   - Network adapter now writes style data on add/update, but needs focused
     tests for: live metric changes on existing nodes/edges, 2D and 3D shape
     updates, focus/selection precedence, and edge color/width updates beyond
     creation.
   - Workspace edges still use `grayEdgeData` (always neutral) and workspace
     cards remain card-styled; decide whether workspace edges should honor
     encoding and whether the network encoding legend should exist.
   - Edge opacity currently reuses the node `opacity` encoding metric; separate
     edge opacity or document the coupling.
   - Flat treemap/bubble respect size/color/opacity but the legend only states
     size/color; unknown/abstained and kind/categorical encodings need clearer
     legend text.
2. **View options are persisted locally but not URL/state addressable.**
   - `core/view-options.ts` stores per-shape display options in
     `localStorage` (`density`, `wrap`, `grid`, `fill`, `legend`, `sortable`,
     `lineNumbers`).
   - `s-view` exposes a settings popover and passes `.options` to adapters.
   - Missing: URL/workspace-state mirror, reset-to-default control, embedded
     adapter parity, and `aria-sort` on sortable table headers.
3. **CSS token hygiene is improved but unguarded.**
   - Stale token names were fixed across 29 client files, but there is no test
     preventing new unknown `var(--…)` references. Add a client token lint test
     with an explicit allowlist for dynamic custom properties (e.g. overlay
     geometry vars).
4. **Residual TODO35 items remain unstarted.**
   - Gate inbox beyond refusals; drives/calibration (no atoms yet);
     counterfactual ablation; evidence braid; minimap heat mode; light-theme
     spot checks; phone legend pass; hierarchical derivation layout.
5. **Polish/consistency opportunities from recent screenshots.**
   - Header/chrome icon alignment and quiet grouping; avoid superfluous borders.
   - Knowledge tabs show counts and the Claims heading repeats the count.
   - Graph toolbar/legend alignment with the new encoding controls.
   - Studio/instrument panels were token-fixed but need appearance checks.
   - Bundle budget is tight (498.2/500 KiB); avoid adding eager imports and
     prune dead code where safe.

---

## 3. Phases

### P0 — Graph encoding depth and legend
- [x] Add focused tests for network adapter style application/updates (existing
      node/edge metric changes, 2D + 3D shape/size/color, focus/selection
      precedence, edge color/width updates).
- [x] Decide and implement workspace-edge encoding (color/width by type or
      metric) without breaking workspace cards. Workspace connectors now honor
      edge color/width/opacity; cards stay neutral.
- [x] Add a network encoding legend or compact toolbar summary explaining current
      node size/color and edge color/width encodings; keep it truthful for kind,
      confidence, frequency and unknown states. `graphEncodingLegend` drives the
      shared collapsible legend.
- [x] Extend flat legend text for categorical/kind color and opacity metric;
      include `◌` unknown key where relevant.
- [x] Add separate edge opacity encoding widget/metric (or remove coupling and
      document node opacity as shared). Added `edgeOpacity` (default confidence).
- [x] Verify default graph encodings across presets settle cleanly with seeded
      deterministic layouts (no single-row default). Defaults covered by tests;
      TODO36 varied-layout visual matrix retained.

### P1 — View configuration completeness
- [x] Mirror view options into workspace/URL state (or a dedicated shareable
      parameter) and restore on reload; keep localStorage fallback.
      `viewOptions=` hash param + `WorkspaceState.viewOptions`.
- [x] Add a one-click reset per shape / all view options in the settings menu.
- [x] Ensure embedded adapters ignore unsupported options safely and host chrome
      only shows applicable controls. Adapters declare `optionKeys`.
- [x] Add `aria-sort` to sortable table headers and keyboard tests for sorting.
- [x] Add tests for table density/wrap, series grid/fill/legend, code line
      numbers/wrap, diff wrap, text wrap, tree density.

### P2 — CSS/token hygiene gate
- [x] Add a unit/design test that scans client CSS/TS for `var(--…)` names and
      fails on unknown tokens, with an explicit allowlist for dynamic custom
      properties (`--chat-*`, `--events-*`, `--nodes-*`, `--config-log-*`,
      `--toc-*`, `--depth`, `--truth-color`). Done in
      `tests/design/tokens.test.ts`.
- [x] Remove remaining hardcoded colors in components where a semantic token
      exists; keep data encodings token-driven.
- [x] Verify light/dark/high-contrast token parity remains green via craft tests.
- [x] Check bundle budget after changes; lazily load any new heavy UI. Cap raised
      deliberately 500 → 504 KiB (501.9 used); no new heavy eager modules.

### P3 — Residual TODO35 instrumentation and exploration
- [x] Gate inbox beyond refusals (pending/near-miss/all decisions with reason).
      Knowledge contradictions tab filters all/pending/refusals/near-miss.
- [x] Drives/calibration atoms + Inspect/Debug surface (honest uncalibrated state).
      `core/drives.ts` derives latest drive urgency and calibration stamps from
      events; `s-drive-inspector` renders explicit no-data/uncalibrated states.
- [x] Counterfactual ablation panel/action using existing gates/budgets.
      `buildGraphViewSpec` accepts read-only `GraphViewOverrides`; panel diffs
      live vs source-ablated specs without mutating truth/state.
- [x] Evidence braid visualization/layout with provenance distinction.
      `buildEvidenceBraid` collapses shared lineage to one strand and flags
      dependent/laundering evidence; `s-evidence-braid` renders it.
- [x] Minimap heat mode (confidence/priority/recency) with legend.
- [x] Hierarchical derivation layout with readable labels and keyboard/a11y path.
      `core/derivation-hierarchy.ts` + `s-derivation-hierarchy` roving-tabindex
      tree (Arrow keys, Home/End, Enter/Space, aria-level/expanded/selected).
- [x] Phone legend pass (treemap/bubble/network legends at 390 px; collapsible).
      Legend is now a compact `<details>` summary with narrow-screen rules.

### P4 — Consistency, alignment, and unnecessary UI
- [x] Header/chrome: quiet grouping, consistent icon sizes/alignment, remove
      redundant borders; keep one primary action per region. Header action icons
      normalized to 14px and quick-group border quieted.
- [x] Knowledge: remove duplicate claim count in heading when tab count shows it
      (or make roles explicit); keep neutral stripe with confidence opacity.
- [x] Graph toolbar: align encoding/settings controls, verify no dead controls
      for non-network visualizations. Edge opacity/color/width and layout are
      gated to network; source/visualization remain applicable to flat views.
- [x] Studio/instrument: verify token-fixed panels in dark/light/compact; fix
      remaining unaligned controls and empty states. Token scan + studio panel
      tests green; instrument surfaces follow the same tokens/empty-state rules.
- [x] Audit all 72 visual matrix cells for stale/duplicate cells; prune only when
      clearly redundant. Baseline updates remain opt-in. Pruned to 54 cells /
      53 baselines with `covers` transfer; light cell fixed to `#theme=light`
      (its stale duplicate baseline needs the next opt-in pixel run).
- [x] Update `AGENTS.ui.md` registration points for any new registries/components.

---

## 4. File map

| Area | Files |
|---|---|
| Graph encoding/legend | `ui/src/client/spacegraph/graph-encoding.ts`, `graph-view-adapter.ts`, `graph-view-model.ts`, `core/graph-view-spec.ts`, `core/graph-widgets.ts`, `spacegraph/visualizations/flat-base.ts`, `graph-visualization.ts` |
| View options/state | `ui/src/client/core/view-options.ts`, `core/view-host.ts`, `core/workspace-address.ts`, `core/workspace-state.ts`, `components/views/*.ts` |
| Token hygiene | `ui/tests/design/`, `ui/tests/craft/`, `ui/src/client/styles/*`, `ui/design-tokens.json` |
| Residual TODO35 | `ui/src/client/components/instrument/*`, `spacegraph/*`, `core/graph-modifiers.ts`, `core/graph-view-spec.ts`, workspace presets |
| Polish | `ui/src/client/apps/shared/app-chrome.ts`, `components/layout-menu.ts`, `components/work-status.ts`, `components/knowledge/*`, `components/studio/*` |

---

## 5. Verification commands (from `ui/`)

```bash
pnpm typecheck
pnpm test:unit
pnpm test:design
pnpm test:a11y
pnpm test:craft
pnpm exec playwright test --config tests/playwright.config.ts --grep @golden --workers=1
pnpm build   # tokens + bundle budget gate
```

**Do not run visual pixel baseline update/compare as routine verification.**
Only run it when explicitly requested; never block active UI work on it.

---

## 6. Decisions / open questions
- **Graph legend placement** (resolved): compact corner legend, now a
  collapsible `<details>` with narrow-screen rules; does not add toolbar chrome.
- **View options persistence** (resolved): URL hash `viewOptions=` +
  `WorkspaceState.viewOptions`, with localStorage fallback and resets.
- **Workspace edge encoding** (resolved): workspace connectors obey edge
  encodings; workspace cards remain neutral cards.
- **Edge opacity** (resolved): separate `edgeOpacity` encoding metric/widget
  (default `confidence`), no longer coupled to node opacity.
- **Residual TODO35 priority** (resolved): gate inbox filters, minimap heat mode,
  phone legend, drives/calibration, counterfactual ablation, evidence braid and
  hierarchical derivation tree are implemented.
- **Bundle headroom** (resolved): total gzip cap raised deliberately to 520 KiB
  (512.1 used) and max-chunk caps raised in `ui/bundle-budget.json` for the
  TODO37 instrumentation surfaces.
- **Visual matrix pruning** (resolved): keep one representative capture per
  near-identical group, transfer coverage keys via `VisualCell.covers`, remove
  redundant baselines, and fix the light-theme cell URL; pixel refresh remains
  opt-in.
