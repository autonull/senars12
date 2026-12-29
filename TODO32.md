# TODO32.md — Workspace UI Overhaul to `AGENTS.ui.md`

**Goal:** Turn the current multi-app, CSS-grid, Cytoscape/Three UI into the
single modeless **Workspace at `/`** described by `AGENTS.ui.md`: one shell, one
composer, one projected state, one spatial engine (SpaceGraphJS), full docking,
reasoner-only as the default, and honest outcomes for every operation.

**Baseline:** The tree already has registered Workspace compositions
(`ui/src/client/apps/workspace/workspace-app.ts`), shared shell/chrome
(`s-app-shell`, `app-chrome`), token generation, and a reasoner-capable kernel
path. It still has parallel apps and Vite entries (`ask`, `hud`, `explore`,
`notebook`, `goals`, `console`, `lab`, `studio`), a per-app switcher in
`app-chrome`, no docking host, no parser chain or `unparsed` turn, and live
Cytoscape and Three imports (`components/graph-viewport.ts`,
`spacegraph/spacegraph-viewport.ts`). Treat this plan as target work, not a
claim that any item is already done.

**Rules:** No backwards compatibility or dual maintenance. When a legacy path
is replaced, delete its code, entry, dependency and stale tests in the same
slice. Keep only the invariants listed in `AGENTS.ui.md` §12. No time estimates
in this plan; order work by dependency and risk.

---

## 0. Target shape

```
/                         Workspace (the only shell)
  app-chrome              neutral chrome: wordmark, View/preset, status, commands
  workspace-dock-host     dock tree from current composition + saved layout
    notebook-surface      document: claims, questions, goals, unparsed turns
    composer-surface      the one input
    console-surface       event/command log
    graph-surface         SpaceGraphJS 2D/3D adapter
    knowledge-dock        claims, proofs, provenance, gate refusals
    config-hud            every knob
    config-profiles       config/theme/CSS profiles
    lens-designer         lens data
```

- `/` is the Workspace. No second front door. Legacy app capabilities are
  dispositioned into presets/surfaces or deliberately cut.
- State lives in atoms/stores. Surfaces are projections; docking, tabbing,
  floating and pop-outs must not reset them.
- `?preset=<id>` chooses a registered starting arrangement. A serialized dock
  tree is the user's live arrangement and can be restored to the preset default.
- The critical path works with no LM, no `.models/`, no embeddings and no
  network. Narsese always reasons.

---

## 1. P0 — Establish one front door and the surface contract

### 1.1 Cut over to Workspace at `/`

- [ ] Make `/` serve the Workspace entry. Keep `/apps/workspace/` only if the
      dev server needs an explicit Vite path; it must render the exact same
      shell, not a second app.
- [ ] Remove the other MPA inputs from `ui/vite.config.ts` (`ask`, `hud`,
      `explore`, `notebook`, `goals`, `console`, `lab`, `studio`) once their
      capabilities are dispositioned below.
- [ ] Remove the `APPS` switcher and per-app links from
      `ui/src/client/apps/shared/app-chrome.ts`. Chrome switches **View/preset**,
      not products.
- [ ] Update server route tests (`tests/unit/server/routes/studio.test.ts` and
      siblings) to the Workspace contract; delete route tests for removed apps.

**Disposition matrix (complete before deleting any entry):**

| Legacy entry | Disposition in Workspace | Action |
| --- | --- | --- |
| `workspace` | Default composition | Keep as the only shell; move to `/` |
| `notebook` | `workspace-notebook` / Notebook surface | Ensure feature parity, then delete app entry |
| `console` | `workspace-console` / Console surface | Ensure feature parity, then delete app entry |
| `studio` | Workspace presets + `workspace-customize` | Move any missing capability into a cell/preset; delete `studio-app` and `presets` module registration |
| `lab` | Presets and composition testing | Keep only reusable composition logic/tests; delete Lab entry and any Lab-only query DSL if superseded |
| `explore` | Graph/Knowledge presets | Move unique filtering/inspection controls into `graph-toolbar` / `knowledge-dock`; delete entry |
| `goals` | Goal lens + Notebook/Knowledge filter | Move goal views into the shared projection/lens; delete entry |
| `ask` | Composer + Notebook | Delete `ask-app-v2` and transcript duplicate; no second composer |
| `hud` | `config-hud` in `workspace-customize` | Keep the surface, delete the standalone entry |
| `notebook`, `console`, `studio`, `lab` shared modules | Shared surfaces | Delete only app-specific shells; preserve surfaces used by Workspace |

- [ ] Delete obsolete app directories, imports, tests and docs in the same
      change as each disposition. Do not leave a redirect farm or a
      compatibility shell.
- [ ] Confirm every capability cut is recorded in `AGENTS.ui.md` (or a linked
      disposition note) with a reason.

**Acceptance:** Running the dev server exposes one UI at `/`; the repository has
one Vite HTML entry and no `APPS` array. A full-text search finds no imports of
deleted app modules.

### 1.2 Make surfaces registration-driven and self-contained

- [ ] Define the surface contract in `ui-contract`: id, tag, placement,
      capabilities, config schema. Register surfaces as data; the dock host
      resolves ids to tags through the registry.
- [ ] Use wrappers for dock cells (`composer-surface`, `knowledge-dock`,
      `graph-surface`, `notebook-surface`, `console-surface`) and never raw
      tags in compositions.
- [ ] Remove page headers/close buttons from surfaces. Chrome belongs to the
      shell.
- [ ] Audit every surface for component-local state that would die on
      reparenting. Move durable fields (selection, filters, scroll anchor,
      draft text, expanded nodes, query) into atoms/stores. Keep only ephemeral
      DOM state local.
- [ ] Centralize custom-element registration in each surface module so an
      unupgraded tag cannot render as a 0×0 blank (`lazy-graph-viewport` rule).

**Acceptance:** Every composition cell resolves through the registry; moving a
surface between two hosts preserves its state. No surface renders its own
page-level header.

### 1.3 Close split-brain shell paths

- [ ] Identify every legacy shell/drawer/dock component used only by the old
      apps (`workspace-host`, `panel-dock`, `unified-drawer`, `app-layout`,
      legacy overlay shells) and either fold its capability into the Workspace
      shell or delete it.
- [ ] Ensure overlays are limited to the allowed cases (destructive confirm,
      command palette, file/picker, true transient focus). Remove panes that
      hide the thing being inspected behind a modal/drawer.
- [ ] Update `AGENTS.ui.md` §4 paths and commands if the shell module names or
      dev entry change.

**Acceptance:** One shell module owns chrome, composition mounting, docking and
overlay slots. No component outside it renders an app header.

---

## 2. P1 — Make the reasoner loop work end-to-end before adding layout breadth

The first acceptance question in `AGENTS.ui.md` is the priority: type a belief
and see it admitted, drawn and proved on one screen. Docking and themes do not
compensate for a missing or dishonest loop.

### 2.1 One projection and one live event path

- [ ] Confirm `$workspaceGraph` (and its projections) is the single model for
      Notebook, Graph, Table, 3D and Console. Remove any second graph/transcript
      store.
- [ ] Route every submission through commands/gates, then update projections
      once. A submission must appear in Notebook, Graph, Console and Knowledge
      without a manual refresh and without duplicate entries.
- [ ] Make connection/stream subscriptions resync on connect/reconnect and
      debounce derived refreshes (Knowledge ≥ 900 ms). Hidden panes receive the
      state but do not render.
- [ ] Add an activity/outcome record per mutating operation so a hidden pane's
      completion is marked unread and remains visible in the Activity/Console
      history. Do not use toasts.
- [ ] Verify gate refusals persist inline in the owning pane and in the
      inspector with cause and remedy.

**Acceptance:** One typed Narsese belief appears once in each live projection,
with a derivation/proof where the engine provides one and a recorded gate
outcome. Killing and restoring the backend leaves no stale spinner.

### 2.2 Decompose the composer and offer one input route

Current `components/composer.ts` is over 1,000 lines and mixes input, modes,
decomposition, slash commands and LM status. Split it by responsibility before
adding parser behavior:

- [ ] Extract an input/editor element (text, selections, submit key handling).
- [ ] Extract suggestion/palette behavior and slash commands.
- [ ] Extract capability/mode controls derived from `$capabilities`.
- [ ] Extract parser-chain status/provenance and the pending/unparsed outcome.
- [ ] Keep the public `senars-composer` surface thin; it composes the pieces.
- [ ] Remove any route where the selected mode/pill changes what Narsese does.
      Narsese syntax always routes to the engine; punctuation selects
      belief/question/goal.

**Acceptance:** The composer module is under the component size target, no mode
branch bypasses Narsese, and no LM probe blocks first paint or submit.

### 2.3 Add the modular parser chain

Define a small registry contract (in-tree registry; no external plugin API):

```ts
interface ParserProposal {
  formal: string;            // Narsese task text
  parserId: string;
  capabilities: string[];
  confidence: number;        // 0..1
  provenance: string;        // human-readable source/rationale
}
interface Parser {
  id: string;
  capabilities: string[];
  parse(input: string): Promise<ParserProposal | null>; // must be abortable
}
```

- [ ] Narsese is detected first and never goes through the chain.
- [ ] Register parsers as data: include LM translators now, alongside a
      deterministic non-LM heuristic/grammar parser where feasible.
- [ ] Register at least one LM-backed translator behind the same contract. It
      must be optional, lazy, abortable and invisible when no model/provider is
      configured; never let it block Narsese or first paint.
- [ ] Show the winning parser and provenance inline, including which LM parser
      proposed the formal form. Admit automatically only above the configured
      confidence threshold and only through the gates.
- [ ] Below threshold or with no parser, emit the `unparsed` turn (§2.4); never
      spin indefinitely. Allow inline confirmation with one-click edit/send.
- [ ] Keep chain execution abortable and independent from startup. An absent
      LM parser is not an error state for Narsese.
- [ ] Add tests with fake/local parsers as real objects (no mocks): accept,
      reject, low-confidence, LM-on, LM-off and timeout/abort paths.
- [ ] Verify the same input through the LM translator and through the no-LM
      fallback: both produce the same document outcome shape and show their
      different provenance.

**Acceptance:** Typing `<bird --> animal>.` works with LM unset. With an LM
configured, a plain-language input can be translated, shows its parser
provenance, and still requires gate admission/confirmation. With LM unset,
plain language produces a visible, retryable `unparsed` turn quickly, with a
Narsese template the user can send.

### 2.4 Model and render the `unparsed` turn

- [ ] Add an explicit turn/entry type for unparsed input in the document model:
      original text, failure reason, parser attempts, suggested formal template.
- [ ] Render it distinctly from claims/questions/goals; it must not enter the
      reasoning projection or appear as a belief.
- [ ] Provide one-click edit and send; preserve the original attempt for audit.
- [ ] Cover persistence/reload and history replay without turning it into a
      pending task.

**Acceptance:** An unparsed input survives reload as a visible turn, is not in
the belief graph, and can be corrected and resent.

### 2.5 Make reasoner-only truthful and visible

- [ ] Derive all modes/controls from `$capabilities`; remove hardcoded LM
      assumptions from startup and surfaces.
- [ ] Audit the critical path (startup, graph layout, search, history, config,
      symbolic inference) for awaited LM/embedding/provider calls and remove
      them.
- [ ] Put LM-dependent affordances behind a quiet capability gate with a
      one-line reason and a symbolic escape hatch. Do not show a blocking
      onboarding modal or dominant "no model" banner.
- [ ] Add a guided offline demo (assert belief → question → proof → gate →
      inspect → replay) reachable in one click when no model is configured.
- [ ] Verify all Workspace presets with `LM_*` unset and `.models/` empty.

**Acceptance:** The §6 acceptance scenario passes with no stalled or hidden
required control. System One absence changes only what it proposes.

### 2.6 Keep epistemic authority at the gates

- [ ] Confirm every UI proposal (assert, revise, retract, delete, weaken)
      goes through a command/gate with provenance; inspection controls must not
      edit committed truth values.
- [ ] Show refusals with gate name, reason and remedy in the inspector and
      owning pane.
- [ ] Restrict "Undo" to UI operations (layout, drafts, selection, config,
      theme). Do not offer undo for committed cognitive writes; expose
      retract/revise proposals and checkpoint/temporal navigation instead.

**Acceptance:** A direct inspection edit cannot mutate committed truth. Undo
never reverses an admitted belief.

---

## 3. P1 — Replace Cytoscape and Three with SpaceGraphJS

`components/graph-viewport.ts` imports Cytoscape and
`spacegraph/spacegraph-viewport.ts` imports Three. `AGENTS.ui.md` requires one
spatial engine for 2D and 3D.

- [ ] Define the graph-view spec (nodes, edges, lens/layer/filter, labels,
      selection, focus, LOD, interaction callbacks, a11y fallback) in the UI
      contract. Surfaces must depend on this spec, not renderer APIs.
- [ ] Build one SpaceGraphJS adapter that implements the spec for 2D and 3D,
      including layouts, minimap, turn-map, labels, HTML overlays, keyboard and
      touch, and label budgets.
- [ ] Upstream genuinely missing capabilities into `ui/spacegraphjs7`; do not
      add a second wrapper/renderer in a surface.
- [ ] Migrate all current graph views (default, graph studio, 3D, minimap,
      popovers, toolbars, legend, selection, node detail) to the adapter.
- [ ] Make the 2D entry import only the 2D/lazy path; load 3D/WebGL chunks only
      when a 3D view renders.
- [ ] Remove Cytoscape imports from `graph-viewport`, `store-bindings`,
      `adapter-2d`, `html-labels`, `graph-layout`, `layout-registry`; remove
      Three from the old viewport path.
- [ ] Delete `cytoscape`, `three` and their types from `ui/package.json` and
      the lockfile after the last import is gone. Remove obsolete renderer
      tests.
- [ ] Ensure canvas lifecycle: create once, diff updates, dispose on
      disconnect, and suspend selection/layout loops for hidden panes.

**Acceptance:** No `cytoscape`/`three` import or dependency remains. 2D and 3D
views render the same projection through SpaceGraphJS. No 3D chunk loads in a
2D-only session. Hidden graph panes do not run render loops.

---

## 4. P1 — Full docking host with reparenting-safe surfaces

Decision recorded: use `dockview-core`, wrapped in a Lit host, behind a
data-driven surface tree. Implement after the core reasoning loop (§2) and
spatial unification (§3).

- [ ] Wrap the chosen docking library in one Lit host (`workspace-dock-host`);
      keep the surface tree as data so the engine can be swapped.
- [ ] Model layout as data: dock tree, splits, tabs, floats, sizes. Serialize
      per named workspace and restore on reload. The URL preset addresses the
      starting arrangement; "Restore default" returns to it.
- [ ] Build every cell from registered surface descriptors; closing/reopening a
      pane re-mounts a fresh shell over the same atom state.
- [ ] Hide docking chrome by default; reveal on hover/focus/drag. Provide
      always-visible menu and keyboard paths for split, move, close, focus
      next/previous, maximize/restore, float and pop-out. Hover is never the
      only route.
- [ ] Keep state alive across tab/reorder/float/pop-out: audit every surface
      owner for component-local durable state and move it to atoms/stores.
- [ ] Floating panes and pop-outs share one session (same state, live updates,
      single WebSocket owner via BroadcastChannel/localStorage sync, shared
      tokens/CSS). Never admit twice or open a second independent session.
- [ ] Suspend heavy work in inactive tabs, collapsed panes and background
      pop-outs; resume on reveal. At most one active heavy canvas per focused
      pane.
- [ ] Graceful degradation on phones/coarse pointers: use tab/preset switching;
      hide drag-resize, floating and pop-out; keep all actions in a visible
      menu. Never expose a half-working drag target.
- [ ] Add unit tests for dock-tree serialization, restore-default and hidden
      state; add E2E for split/move/close/focus keyboard paths and one
      pop-out/shared-state flow.

**Acceptance:** A pane survives tabbing, reordering, floating and reload with
its draft/filter/selection intact. Keyboard-only users can perform every dock
action. At 390×760, docking degrades to tabs/presets with no dead targets.

---

## 5. P2 — Chrome, design system, theming and customization

### 5.1 Neutral chrome and semantic color

- [ ] Audit all component CSS for hardcoded hex colors, unknown `var(--…)`
      tokens and decorative hue. Replace with the real token paths in
      `AGENTS.ui.md` §2.1.
- [ ] Make all status badges/dots use the shared primitive and
      `colors.semantic.status-*`; add any missing status variant centrally.
- [ ] Replace ad hoc icons with `s-icon`; decorative icons muted, interactive
      icons brighter on hover; icon-only controls need title + aria-label.
- [ ] Enforce emphasis: one primary action per region; destructive actions
      quiet until confirmation; data/number text uses the data font and
      tabular numerals.
- [ ] When a token changes: update `ui/design-tokens.json`, run
      `pnpm build:tokens` from `ui/`, add light/high-contrast overrides and a
      contrast pair in `ui/tests/craft/contrast.test.ts`.

**Acceptance:** No hardcoded component hex or stale token reference remains.
Dark, light, auto and high-contrast render with meaningful color only.

### 5.2 Typography, spacing, density and motion

- [ ] Remove magic pixel values from new/edited component CSS; use type,
      spacing and radius tokens. Keep composition track sizing in presets.
- [ ] Apply density through `[data-density]` and tokens; no component logic
      branches on density.
- [ ] Enforce minimum text sizes, line heights, ellipsis + title/inspector for
      long terms, and `min-width: 0` on flex/grid children.
- [ ] Honor `prefers-reduced-motion` and `data-motion="reduced"`; state changes
      120–200 ms, no animation for data layout.

**Acceptance:** Design contract tests (`pnpm test:design`) and a manual
dark/light/compact pass show no clipped text or density-driven layout branches.

### 5.3 Customization is data with sane defaults

- [ ] Ensure every user-changeable knob has a default, a visible control and
      URL/persistence: theme, density, motion, renderer, lens, layer, filter,
      preset, dock tree, config profiles, lens design.
- [ ] Make theme tokens editable through the curated token editor with contrast
      hints, and support arbitrary opt-in CSS profiles persisted per profile and
      shareable via config URL.
- [ ] Provide a one-click "Disable custom CSS" safe mode and state honestly
      that custom CSS is outside the AA guarantee.
- [ ] Ensure the default experience never depends on custom CSS.
- [ ] Keep `workspace-customize` as the "every knob" preset and verify each
      control is live and persisted.

**Acceptance:** A fresh profile is usable with no custom CSS. Changing a knob
survives reload and appears in the URL/config. Invalid CSS can be disabled in
one action.

---

## 6. P2 — Responsive, accessible, battle-ready

### 6.1 Accessibility and responsive behavior

- [ ] Add semantic landmarks, `role="dialog"` + label for true overlays,
      `aria-selected` on tabs, `aria-pressed` on toggles and labels on
      icon-only controls.
- [ ] Verify focus order follows visual order; overlays move focus in and
      restore it on close; visible `:focus-visible` everywhere; no traps.
- [ ] Implement keyboard paths: composer send/newline, Esc, suggestion arrows,
      ⌘K palette, Alt+1..4 sections, full dock controls.
- [ ] Do not encode meaning by color alone: pair with label/shape/line style.
- [ ] Test at 390×760 and 200% zoom: content and flow remain operable (composer,
      inspector, graph, presets), controls wrap/scroll, never clip.
- [ ] Verify touch targets ≥ 28/32 px and that coarse-pointer layout never
      offers unavailable drag/float/pop-out controls.

**Acceptance:** `pnpm test:a11y` and `pnpm test:craft` pass; keyboard-only and
narrow-screen passes complete the primary reasoning loop.

### 6.2 Honest states and persistence

- [ ] Use shared primitives for empty, loading, error and disconnected states.
      Empty states name the pane, say what will appear and give the next
      action; errors name cause + remedy with one-click retry.
- [ ] Show connection/reconnecting truthfully via the shared status primitive;
      fail actions with an explanation; resync live panels on reconnect.
- [ ] Ensure no dead controls: compute/disable/hide; disabled controls explain
      themselves. Drop controls made inert by custom layout templates.
- [ ] Add per-surface error boundaries; a failing pane must not take down the
      Workspace; no empty `catch`.
- [ ] Avoid untrusted `innerHTML`; escape text by construction; sanitize only at
      explicit Markdown/HTML boundaries.
- [ ] Keep deterministic rendering (no random ids in content, seeded demos,
      stable `data-action`/role selectors).
- [ ] Persist theme/density/config and panel state; mirror layout choice in the
      URL and restore on reload.

**Acceptance:** Backend absent, slow, empty and erroring all produce explicit
states with remedies; no operation ends in a silent spinner or disappearing
toast.

---

## 7. P2 — Performance, hidden-pane cost and measurement

Decision recorded: do not treat size/performance budgets (including
`ui/bundle-budget.json` and component-size targets) as hard gates while the UI
is under active, agile development. Measure and record the numbers, keep the
structural rules that prevent accidental coupling, and reinstate the budget
gates before stabilization. Do not delete the measurement scripts.

- [ ] Record measured bundle/chunk sizes and render costs in each relevant
      change, but do not block the overhaul on the current budget ceilings.
- [ ] Keep lazy boundaries where they preserve correctness and startup
      behavior, not merely to satisfy a number: never import 3D into a 2D-only
      entry, and do not load WebLLM/charts/editors until their mode renders.
- [ ] Virtualize long Knowledge claims, event logs and tables with a fixed row
      height.
- [ ] Narrow atom subscriptions so high-frequency updates do not re-render
      full surfaces; debounce derived refreshes; avoid object churn in graph
      sync/LOD paths.
- [ ] Debounce resize observers; remove layout thrash in scroll/resize
      handlers; dispose renderers and observers on disconnect.
- [ ] Measure before/after with Playwright/PerfMonitor/perf marks and record
      the result in the change summary.

**Acceptance:** `pnpm build` completes and its measured sizes are recorded;
inactive panes run no render loops; long lists do not mount every row. Budget
ceilings are reported, not enforced, until the stabilization pass.

---

## 8. P2 — Tests, docs and legacy removal

- [ ] Replace legacy app E2E specs (`tests/scenarios/apps/lab.spec.ts`,
      `studio.spec.ts`, others) with Workspace behavior specs targeting `/` and
      `?preset=`.
- [ ] Rewrite tests that assert the old app switcher, route farm or panel
      layout to assert user-visible Workspace outcomes instead.
- [ ] Treat `ui/tests/visual/baselines` as stale, not an oracle; do not wire a
      visual gate unless the design stabilizes.
- [ ] Add focused tests for: preset registry/order, dock-tree persistence,
      parser chain/unparsed turn, reasoner-only flows, gate refusal display,
      reparent state preservation and hidden-pane suspension.
- [ ] Keep invariant coverage: reasoning/gates/provenance, reasoner-only,
      state atoms, tokens/contrast and accessibility contract.
- [ ] In every change summary list tests relaxed, skipped with reason, or
      deleted, and name what still covers the behavior.
- [ ] Update `AGENTS.ui.md` for any changed registration point, shell path,
      command or token. Update `docs/readme/*` and run `pnpm readme` if generated
      docs change.
- [ ] Remove now-unused dependencies from `ui/package.json` when their last
      import disappears (`cytoscape`, `three`, old editor/renderer packages).

**Acceptance:** `pnpm verify` passes (or every skipped/failing item has an
explicit, linked reason). No test exists only to keep a deleted shell alive.

---

## 9. Definition of done

A change is done only when all four `AGENTS.ui.md` acceptance questions are
answered yes, and:

- [ ] `/` is the Workspace; no legacy app entry, shell or redirect farm remains.
- [ ] The core loop works reasoner-only: belief → admitted → graphed → proved
      → gate outcome visible in inspector and console.
- [ ] Plain-language input is parsed through the chain or becomes an honest,
      retryable `unparsed` turn; never a spinner or silent drop.
- [ ] One spatial engine (SpaceGraphJS); no Cytoscape or Three import remains.
- [ ] Docking works with keyboard and menu, serializes, restores, and degrades
      cleanly on touch widths; surfaces survive reparenting.
- [ ] Chrome is neutral, color is semantic, tokens regenerate cleanly; dark,
      light, auto and high-contrast pass contrast checks.
- [ ] Custom CSS is opt-in and revocable; defaults never depend on it.
- [ ] Empty/loading/error/disconnected states are honest and actionable.
- [ ] Hidden panes cost no render loop; measured size/performance numbers are
      recorded for the stabilization pass (budget gates not enforced during
      active development).
- [ ] Stale tests were relaxed, skipped with reason, or deleted; real
      invariants remain green.

**Required verification (from `ui/` unless noted):**

```bash
pnpm typecheck
pnpm test:unit
pnpm test:design
pnpm test:a11y
pnpm test:craft          # mandatory for any token/color change
pnpm build               # token generation + build; record sizes, budget gate deferred
pnpm exec playwright test --config tests/playwright.config.ts <workspace-spec>
pnpm verify              # full gate when practical
```

---

## 10. Recorded decisions

All decisions below are settled. Keep this table updated if a later decision
overrides one; do not silently drift from it.

| # | Decision | Owner's call |
| --- | --- | --- |
| D1 | Legacy app cutover | **Hard cutover.** Move Workspace to `/`, disposition every legacy app into a preset/surface or cut it, and delete each app as its capability moves. No redirect farm or temporary routes. |
| D2 | Docking engine | **`dockview-core`, wrapped in Lit.** Build the data-driven `workspace-dock-host` after the core reasoning loop and spatial unification. |
| D3 | Cytoscape/Three → SpaceGraphJS | **Adapter-first, then delete.** Define the graph-view spec, migrate views one by one through SpaceGraphJS, and remove old engines in the same slice as the last migrated view. |
| D4 | Plain-language parsing scope | **Include LM translators now.** Implement the parser chain contract with LM-backed translators in this overhaul, plus the honest `unparsed` path and LM-off fallback. LM translators stay optional/lazy and never block Narsese or first paint. |
| D5 | Custom CSS timing | **After tokens + core loop.** Stabilize tokens, themes and the reasoning loop first; then ship arbitrary CSS profiles with one-click disable safe mode. |
| D6 | Legacy URLs | **Delete outright.** Old routes return 404 after disposition; no redirects. |
| D7 | Budgets during overhaul | **Do not obey budgets during active, agile development.** Measure and record sizes/performance instead of enforcing budget ceilings; reinstate gates before stabilization. |
| D8 | Priority when conflict | **Reasoning depth first.** Make the single-screen belief → admission → graph → proof → gate loop trustworthy before investing in docking breadth. |

## 11. Suggested slice order

1. **Slice A — Contract + audit:** surface contract, capability disposition
   matrix, shell/split-brain audit, test inventory. No UI deletion until the
   matrix is approved.
2. **Slice B — Front door:** move Workspace to `/`, remove app switcher/MPA
   entries, delete disposed apps and stale route tests; update docs.
3. **Slice C — Core loop:** projection/event path, composer decomposition,
   parser chain + `unparsed`, capability gating, gate/refusal UI, UI-only undo.
4. **Slice D — Spatial engine:** graph-view spec + SpaceGraphJS adapter +
   migrate all graph views + remove Cytoscape/Three.
5. **Slice E — Docking:** dock host, serialization, keyboard/menu, pop-outs,
   hidden-pane suspension, mobile degradation.
6. **Slice F — Design/customization:** token audit, chrome/status primitives,
   density/motion, themes, custom CSS profiles, `workspace-customize`.
7. **Slice G — Hardening:** responsive/a11y pass, honest states, error
   boundaries, performance/virtualization and recorded size measurements.
8. **Slice H — Final test/docs cleanup and full gate.**
