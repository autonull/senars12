# TODO37.md — SeNARS UI: encoding depth, view configuration completeness, and consistency hardening

**Goal:** Finish the residual UI follow-ups left after TODO36: deepen graph
encoding and legends, complete view-options persistence and parity, add CSS-token
hygiene gates, and close the remaining TODO35 instrumentation/polish items.

Read with `AGENTS.md`, `AGENTS.ui.md`, and `TODO36.md` (§6–§9 handoff state).
**Do not run visual pixel baseline update/compare as routine work** — it is
opt-in only when explicitly requested (`AGENTS.ui.md §12`).

---

## 1. Handoff state (TODO36 complete)

- TODO36 P0–P6 core work committed:
  - `07b0388bf` Knowledge tab indicators/counts/unread markers, studio empty states.
  - `34e7ac29e` varied graph layouts, visual matrix pruning (95 → 72 cells), claim stripe confidence opacity.
  - `86cbf0ba9` graph metric encodings, view options, CSS token cleanup, icons.
  - `1166c50df` visual compare made opt-in only in TODO36/AGENTS.ui.
- Green verification at handoff:
  - `pnpm typecheck`
  - `pnpm test:unit` — 161 files / 1183 tests
  - `pnpm test:design` — 15 tests
  - `pnpm test:a11y` — 4 tests
  - `pnpm test:craft` — 312 tests
  - `pnpm build` — bundle budget 498.2 / 500.0 KiB (very little headroom)
  - golden E2E (`@golden`) — 17 passed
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
- [ ] Add focused tests for network adapter style application/updates (existing
      node/edge metric changes, 2D + 3D shape/size/color, focus/selection
      precedence, edge color/width updates).
- [ ] Decide and implement workspace-edge encoding (color/width by type or
      metric) without breaking workspace cards.
- [ ] Add a network encoding legend or compact toolbar summary explaining current
      node size/color and edge color/width encodings; keep it truthful for kind,
      confidence, frequency and unknown states.
- [ ] Extend flat legend text for categorical/kind color and opacity metric;
      include `◌` unknown key where relevant.
- [ ] Add separate edge opacity encoding widget/metric (or remove coupling and
      document node opacity as shared).
- [ ] Verify default graph encodings across presets settle cleanly with seeded
      deterministic layouts (no single-row default).

### P1 — View configuration completeness
- [ ] Mirror view options into workspace/URL state (or a dedicated shareable
      parameter) and restore on reload; keep localStorage fallback.
- [ ] Add a one-click reset per shape / all view options in the settings menu.
- [ ] Ensure embedded adapters ignore unsupported options safely and host chrome
      only shows applicable controls.
- [ ] Add `aria-sort` to sortable table headers and keyboard tests for sorting.
- [ ] Add tests for table density/wrap, series grid/fill/legend, code line
      numbers/wrap, diff wrap, text wrap, tree density.

### P2 — CSS/token hygiene gate
- [ ] Add a unit/design test that scans client CSS/TS for `var(--…)` names and
      fails on unknown tokens, with an explicit allowlist for dynamic custom
      properties (`--chat-*`, `--events-*`, `--nodes-*`, `--config-log-*`,
      `--toc-*`, `--depth`, `--truth-color`).
- [ ] Remove remaining hardcoded colors in components where a semantic token
      exists; keep data encodings token-driven.
- [ ] Verify light/dark/high-contrast token parity remains green via craft tests.
- [ ] Check bundle budget after changes; lazily load any new heavy UI.

### P3 — Residual TODO35 instrumentation and exploration
- [ ] Gate inbox beyond refusals (pending/near-miss/all decisions with reason).
- [ ] Drives/calibration atoms + Inspect/Debug surface (honest uncalibrated state).
- [ ] Counterfactual ablation panel/action using existing gates/budgets.
- [ ] Evidence braid visualization/layout with provenance distinction.
- [ ] Minimap heat mode (confidence/priority/recency) with legend.
- [ ] Hierarchical derivation layout with readable labels and keyboard/a11y path.
- [ ] Phone legend pass (treemap/bubble/network legends at 390 px; collapsible).

### P4 — Consistency, alignment, and unnecessary UI
- [ ] Header/chrome: quiet grouping, consistent icon sizes/alignment, remove
      redundant borders; keep one primary action per region.
- [ ] Knowledge: remove duplicate claim count in heading when tab count shows it
      (or make roles explicit); keep neutral stripe with confidence opacity.
- [ ] Graph toolbar: align encoding/settings controls, verify no dead controls
      for non-network visualizations.
- [ ] Studio/instrument: verify token-fixed panels in dark/light/compact; fix
      remaining unaligned controls and empty states.
- [ ] Audit all 72 visual matrix cells for stale/duplicate cells; prune only when
      clearly redundant. Baseline updates remain opt-in.
- [ ] Update `AGENTS.ui.md` registration points for any new registries/components.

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

- **Graph legend placement**: toolbar popover vs overlay legend; must not cover
  data or add permanent chrome noise.
- **View options persistence**: URL parameter vs `WorkspaceState` profile; keep
  defaults sane and resettable.
- **Workspace edge encoding**: should card/document links obey edge encodings or
  stay neutral structural connectors?
- **Edge opacity**: shared node opacity metric or separate edge opacity control?
- **Residual TODO35 priority**: gate inbox and minimap heat mode are likely
  highest-value; drives/calibration need atoms first.
- **Bundle headroom**: current 498.2/500 KiB — raise deliberately with
  justification or prune before adding eager modules.
