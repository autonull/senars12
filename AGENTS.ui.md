# SeNARS UI/UX Guide

How the SeNARS interface is designed, extended, and judged. Read with `AGENTS.md`
(which links here). `README.md` is generated; this file is hand-written and
authoritative for UI work.

**How to use this guide.** It is the target architecture and the deciding rule,
not an implementation status report: the tree may lag behind it. When code and
guide disagree, the guide wins — move the code toward it, delete the old path
rather than accommodating it. Commands and paths in §12 are verified against the
repo; if a rule is missing, derive it from the North star and add it here.
Where this guide describes a mechanism that does not exist in the tree yet
(Workspace at `/`, the docking host, the modular parser chain/`unparsed` turn,
arbitrary-CSS profiles, SpaceGraphJS replacing Cytoscape/Three), that is target
work to build — not a broken reference. If a concrete path, command or token is
wrong, fix the guide.

> **SeNARS is a reasoning IDE.** The interface makes a bounded, auditable
> cognitive engine legible: beliefs vs goals, derivations and proofs, budgets,
> provenance, and the gates that admit state. Nothing about the engine may be
> hidden behind a mode, a modal, or a separate page.

---

## 1. North star

One **unified, modeless workspace**. Every capability is visible, live, and
connected to the same substrate; every pane is a projection of the same state.
A keystroke in one pane is observable in all others — no navigation to "get to"
the result, no drawer covering the thing you are looking at.

- **Unified over fragmented.** One composer, one document, one graph, one
  inspector, one console. Do not ship two ways to type, two transcripts, or a
  second copy of a panel behind an overlay.
- **Modeless over modal.** Prefer persistent panes, inline editing, and
  progressive disclosure. A modal is only allowed for a destructive
  confirmation or a true transient focus task (palette, file picker).
- **One front door: Workspace at `/`. Merciless unification.** The unified
  workspace is the only shell. There is no "legacy" tier, no parallel app, no
  redirect farm, no second way to do the same thing: every capability of prior
  arrangements is *dispositioned* — consolidated as a Workspace surface/preset
  or deliberately cut with a note — and the old implementation is deleted
  immediately (no dual maintenance). E2E fixtures, docs and demos target `/` as
  the Workspace.
- **Infinitely customizable, sane by default.** Every layout, theme, density,
  lens, render and composition is data (`?preset=`, `$config`, tokens), and the
  workspace is a **full docking shell** (split, resize, tab, reorder, float,
  pop-out — §4). The default must be excellent and uncluttered without any of
  that configuration.
- **Everything reachable, nothing exhaustive.** A capability is one obvious
  gesture away (composer, palette ⌘K, app/view switcher). The surface stays
  quiet; power is discovered, not dumped.
- **Battle-ready.** The UI tells the truth under load, disconnection, empty
  state, and error. It degrades visibly, never silently.
- **Reasonable alone.** The reasoner is the product; an LM is an optional
  accelerant. Everything symbolic works with no model, no network, no
  embeddings (see §6).

### Acceptance question

Before shipping a UI change, answer all four:

1. Can a first-time user reach a meaningful result in **one** screen, without
   documentation? (type a belief → see it admitted, drawn, and proved)
2. Can an expert reach any knob it implies, **without** leaving the workspace?
3. Does it remain readable, operable and honest when the backend is absent,
   slow, empty, or returning errors?
4. Does it reduce duplication — or add a second path that will drift?

If any answer is "no", the work is not done.

---

## 2. Form follows function — color, iconography, emphasis

**Encoding-saturated color** (TODO34; replaces the older neutral-chrome rule).
Backgrounds, panels, borders and generic controls stay gray, but hue is spent
generously wherever it encodes: surface-kind (`colors.surfaceKind.*`), lens,
provenance source (`colors.source.*`), epistemic state
(`colors.epistemic.*`), and quantity in data (truth hue, confidence opacity).
Every pixel either encodes information or stays quiet — expressive color is
allowed *because* it is meaningful, never as decoration. Honesty rules are
hard:

- **No badge without earning it.** ✅ verified means the standalone verifier
  actually re-ran the proof; ⚡ means a live contradiction exists in scope;
  💰 bars are real spend. If it cannot be computed, it is not displayed.
- **Unknown ≠ false.** A hollow ◌ glyph (registry id `unknown`) is the required
  state wherever truth is shown but not known; abstained systems say
  "uncalibrated" instead of dressing up a number.
- **Never color alone.** Hue always pairs with glyph, label, or shape
  (redundant encoding); glyphs carry kind/source only, never magnitude.

### 2.1 Palette contract

Tokens are the single source: `ui/design-tokens.json` → `pnpm build:tokens`
(only works from `ui/`, the script resolves the JSON relative to cwd) →
`ui/src/client/styles/tokens.css` + `tokens.generated.ts`.
CSS custom properties are the dotted token path prefixed with `--`
(`colors.semantic.accent-primary` → `--colors-semantic-accent-primary`).

**Never hardcode a hex in a component.** Never reference a token that does not
exist: an unknown `var(--…)` with no fallback makes the CSS declaration invalid
(the rule is silently dropped); with a fallback it silently paints the fallback
— the classic cyan leak. The tokens below are the real paths; do not invent
`semantic-*` names that are absent from `design-tokens.json`.

| Meaning                        | Token path(s)                                                                   | Use                                             |
| ------------------------------ | ------------------------------------------------------------------------------- | ----------------------------------------------- |
| Surface / chrome               | `colors.semantic.bg-*`, `colors.semantic.border-*`, `colors.primitive.void*`, `colors.primitive.panel*` | gray backgrounds, panels, dividers, inputs      |
| Generic accent / emphasis      | `colors.semantic.accent-primary` (`-dim`, `-subtle`)                            | neutral near-white; focus-adjacent chrome       |
| Surface kind                   | `colors.surfaceKind.{graph,notebook,knowledge,console,config}` (`primary`/`dim`/`subtle`/`bg`) | preset/pane identity in switcher, rails, empty states |
| Provenance source              | `colors.source.{lm,nal,perceived,human,peer}` | claim provenance badges (who/what produced it)  |
| Epistemic state                | `colors.epistemic.{unknown,abstained,verified}` | hollow ◌ unknown/abstain; ✅ verified (earned only) |
| Belief / epistemic / linkage   | `colors.cognitiveLens.belief.*`, `colors.primitive.belief*` | belief nodes, citation links, thread edges      |
| Goal / teleological            | `colors.cognitiveLens.goal.*`, `colors.primitive.accent-magenta*`               | goal nodes, goal lens UI                        |
| Contradiction / caution        | `colors.cognitiveLens.contradiction.*`, `colors.primitive.accent-amber*`        | contradictions, unsaved/dirty indicators        |
| Truth (frequency)              | `colors.truth.*` via `truthColor()`    | concept node fill; amber→green scale            |
| Error / warning / success/info | `colors.primitive.error`, `colors.primitive.warning`, `colors.primitive.success`, `colors.primitive.info`                              | validation, console prefixes, error states      |
| Connection / status            | `colors.semantic.status-*` (mirrored in `colors.status.*`) | connection dots, badges, run state |
| Focus / selection              | `colors.semantic.focus-ring`, `colors.cognitiveLens.belief.primary`            | focus outlines, selected node border            |

Rules:

- **One meaning, one color.** A color that appears in a legend must appear on
  the canvas with the same meaning and nowhere decorative.
- **Color must encode.** Saturation/opacity carry quantity (confidence),
  hue carries identity (kind/source/status), size carries priority. If removing
  a hue loses no information it should be gray — but identity hues on
  surface-kinds, lenses, sources and status are information, not decoration,
  and are expected (TODO34). Headings and dividers stay neutral.
- **Vivid is allowed in data.** Truth-hue nodes, lens colors, contradiction
  badges, status dots, charts — saturated and consistent.
- **Status is one palette, one primitive.** Connection/run status uses
  `colors.semantic.status-*` through the shared status badge/dot primitive
  (`s-badge` / status dot) — do not fork per-component badge CSS or introduce a
  new "green". A new status adds: the `status-*` token in `colors.semantic` +
  mirror in `colors.status`, theme overrides where color changes, a variant in
  the shared primitive (cover `standalone`/`reconnecting` too), and a contrast
  pair in `tests/craft/contrast.test.ts`.
- **Token discipline for new/changed tokens**: add to `ui/design-tokens.json`,
  run `pnpm build:tokens` from `ui/`, add/adjust light and high-contrast
  overrides if the value needs them, and add a contrast pair to
  `ui/tests/craft/contrast.test.ts` (guard: `pnpm test:craft`). Never add legacy
  or alias names; delete stale aliases when you touch their file.
- **Reduced-motion and high-contrast** themes must stay legible. The automated
  gate (`tests/craft/contrast.test.ts`, via `pnpm test:craft`) enforces the
  WCAG 2.2 AA minimums: body text ≥ 4.5:1, muted/large/status ≥ 3:1. New work
  targets stronger: muted/dim text ≥ 8:1 dark and ≥ 6:1 light on surface (design
  target, verify manually; see §8).
- **Light/dark/auto and high-contrast** are first-class: verify every new
  component in both dark and light before merge.
- **Theming power**: built-in themes are token-driven; users may also attach
  **arbitrary CSS** (a named custom stylesheet/profile, persisted and
  shareable via config URL). The semantic token editor with contrast hints is
  the curated path, not a cage: arbitrary CSS is allowed, opt-in, and may
  override any token or primitive variable. The default experience must never
  depend on custom CSS, and custom CSS must never be required to make a theme
  usable. Custom CSS is user-authored and therefore outside the contrast/AA
  guarantee — surface that honestly in the editor and provide a one-click
  "disable custom CSS" safe mode.

### 2.2 Icons and emoji

- Icons are **mnemonics**, not ornament: use `s-icon` from `utils/icon-registry`
  for chrome; decorative icons are muted (`text-muted`), interactive icons take
  `text-secondary` and brighten on hover.
- Icons never stand alone without a label unless the meaning is universal and
  has a `title` + `aria-label` (close, settings, run, search). When in doubt,
  icon + label.
- Mnemonic glyphs (emoji) are chrome *only* through the glyph registry
  (`ui/src/client/utils/glyph-registry.ts`, gated by
  `tests/craft/glyph-registry.test.ts` + the emoji lint): one table of
  kind/source/status/action/purpose glyphs, each with a label and a hue token.
  A glyph not in the registry does not ship; components never hardcode emoji.
  Glyph + label + color always travel together (platform emoji rendering
  varies), and glyphs never carry magnitude — quantities stay numeric.
  Emoji in user/artifact content is, as before, content, not chrome.
- Status uses the one status palette and the shared badge/dot primitive; do not
  introduce a new "green" or fork per-component badge styles.

### 2.3 Emphasis hierarchy

1. **Position and contrast** carry hierarchy (surface → panel → hover → focus).
2. **Weight and size** second; **color** last.
3. One primary action per region (the composer's send, the form's submit).
4. Destructive actions are quiet until confirmed (red only on hover/confirm).
5. Numeric/data text uses the data font (`typography-fontFamilies-data`) and
   tabular numerals (`--typography-numericFeatures`) where alignment matters
   (truth values, counts, tokens); section labels use
   `--typography-letterSpacing-label`.

---

## 3. Typography, spacing, density

- Three scales only: `typography-scale-*` (UI), `spacing-scale-1..9`,
  `borderRadius-*`. No magic pixel values in new component styles; if a value
  is genuinely new, add a token. (Composition track sizes in a preset are
  arrangement data, not component styling — see §4.)
- **Legibility first**: body ≥ 13 px; labels ≥ 11 px; all-caps labels need
  letter-spacing (`0.04–0.06em`) and are reserved for section/type metadata,
  never sentences. Line height 1.5 body / 1.2 headings.
- Mono font only for terms, Narsese, code, IDs, metrics, console output.
- **Density** (`comfortable` | `compact`) is a token concern: change spacing via
  `[data-density]` and tokens, never branch component *logic* on density.
- Touch targets ≥ 28 px high (compact) / 32 px (comfortable); never below 24 px.
- Text wraps; long terms truncate with ellipsis + full value in `title` and in
  the inspector. Never let a long term push layout (min-width: 0 on flex/grid
  children).

---

## 4. Layout: surfaces, compositions, presets

The UI is an arrangement engine, not a set of pages.

- **Surface** — one self-contained custom element (`<x-surface>`) that renders
  content and owns no page header. Chrome belongs to the shell (`app-chrome`).
- **Composition** — data: ordered cells (surface ids or nested compositions) +
  layout + globals, registered via `registerComposition` (registry lives in
  `ui-contract/src/framework/composition.ts`, re-exported from
  `ui/src/client/framework/composition.ts`). The URL addresses it
  (`?preset=<id>`, read by `apps/shared/config-sync.ts`); the View switcher in
  `apps/shared/app-chrome.ts` lists every registered composition. Preset ids are
  globally unique; the menu order is registration order. Adding a workspace
  arrangement is adding a row of data, never a new page component.
- **Workspace anatomy (registration points)**:
  - `ui/src/client/apps/workspace/workspace-app.ts` owns `WORKSPACE_PRESETS`
    (order = View order) and registers them; `?preset=<id>` resolves from it.
    Adding a preset = add the `Composition` here, add it to `WORKSPACE_PRESETS`,
    update this guide and `ui/tests/components/workspace-app.test.ts` (relax or
    update the preset-order assertion rather than freezing it).
  - Surfaces available as cells: `notebook-surface`, `console-surface`,
    `graph-surface`, `composer-surface` (wrapper around the docked
    `<senars-composer>`), and the sharded Knowledge surfaces
    `knowledge-claims`, `knowledge-contradictions`, `knowledge-proofs`,
    `knowledge-memory`, `knowledge-context`, `knowledge-metta`,
    `knowledge-notebook`, `knowledge-audit`. Use these wrapper tags, not raw
    `<s-knowledge-panel>` tags (the monolithic panel is deleted).
  - Composition track sizing: `columns`/`rows` are data. Use `minmax(0, 1fr)`
    for flexible cells and explicit px rails for side panes (current defaults:
    content column flexible, rail 360–440 px, composer ~168 px, console ~190 px);
    keep those values in the preset definition, not in component CSS.
  - Dev recipe: `http://localhost:5173/?preset=workspace-graph` (`/` is the
    single Workspace entry and the only Vite HTML input in `ui/vite.config.ts`;
    legacy `/apps/*` URLs are 404).
  - Parser chain registration points: `ui/src/client/core/parser.ts` owns
    `Parser`/`ParserProposal`/registry and the Narsese + deterministic heuristic
    parsers; `ui/src/client/core/lm-translator.ts` + `core/parser-channel.ts`
    and `packages/protocol/src/parser.ts` carry the lazy, capability-gated LM
    translator behind `parser.translate` → `parser.translate.result`. Admission
    stays on the composer/gate path: only proposals at/above
    `PARSER_CONFIDENCE_THRESHOLD` auto-submit; lower confidence shows an inline
    confirm; no proposal becomes a persistent `unparsed` document turn
    (`ui/src/client/core/document.ts`) projected as an `unparsed` block with
    reason, attempts and a template.
  - Outcome/activity registration points: `ui/src/client/core/outcome.ts` owns
    `Outcome`/`$activity` (append-only per session, latest-per-id read);
    `ui/src/client/core/reasoning-submit.ts` writes one outcome per
    submit/ask/retract/revise/add-goal; composer and Console project outcomes.
    `window.__testApi` exposes `dispatch`, `intentAvailability`, `activity`,
    `parsers` and `capabilities` for behavior tests.
  - Knowledge shards registration points: `ui/src/client/components/knowledge/`
    owns one surface per tab sharing `knowledge/shared.ts` (active-only refresh,
    common panel shell); `core/knowledge-refresh.ts` is the one query seam;
    `apps/workspace/workspace-app.ts` defines `KNOWLEDGE_TABS` (all cells in
    one area → a real `tabs` AST node, `knowledge-claims` active first) and
    uses it in Overview/Workspace/Graph/Notebook/Console. `GridHost` and
    `TabHost` flatten `tabs` nodes into accessible local tab strips (arrow-key
    switching, `aria-selected`); `DockHost` renders real dockview tabs.
    `layout/tab-indicators.ts` is the shared source for tab labels, live
    non-empty Knowledge counts and hidden-pane unread markers across all hosts.
  - Layout/docking registration points: `ui-contract/src/framework/workspace-layout.ts`
    owns the serialisable `WorkspaceLayout` AST + `compileComposition` +
    `parse/serializeWorkspaceLayout`; `ui/src/client/layout/` owns the hosts
    (`DockHost` via `dockview-core`, `GridHost`, mobile `TabHost`) behind
    `workspace-layout-host` in `s-app-shell`, with the shared surface-element
    cache and activation wiring. `core/workspace-layout.ts` owns the one
    `$layoutState` snapshot/controller seam and `LayoutAction` availability;
    layout commands (`workspace.layout.*`) and the visible `s-layout-menu` use
    the same intents as the keyboard shortcuts. Persisted live layouts live in
    `WorkspaceState.layouts[presetId]` (`ast`, `host`, `hostState`, `closed`)
    via `loadPersistedLayout`/`savePersistedLayout`/`clearPersistedLayout`;
    pop-outs stay in the same JS realm/session and copy tokens/custom CSS with
    `layout/popout-styles.ts` (`core/session-sync.ts` carries sibling-window
    state messages via BroadcastChannel/localStorage).
  - State/URL/persistence registration points: `core/workspace-state.ts` owns
    the Zod `WorkspaceState` schema (preset, globals, appearance, profile,
    document, overlay bounds, view options) and the single localStorage adapter;
    `apps/shared/config-sync.ts` owns URL search (`?preset=`, globals, layout)
    and `core/workspace-address.ts` owns the URL hash (including `views=` and
    `viewOptions=`). Invalid URL/stored state falls back with a visible reason
    and a one-click reset in `app-chrome`.
  - Graph/spatial registration points: `core/graph-view-spec.ts` owns the
    `GraphViewSpec`/`GraphViewAdapter` contract plus the visualization registry
    (`registerGraphVisualization`); `core/graph-source.ts` owns named data
    sources (`GraphSourceDescriptor`, built-ins incl. `knowledge:claims`,
    `workspace:conversation`, `reasoning:*`); `core/graph-modifiers.ts` owns the
    ordered modifier pipeline (lens, layer, filter, confidence threshold,
    contradiction neighborhood, fold, ego); `core/graph-widgets.ts` +
    `apps/shared/graph-widget-host.ts` own toolbar/settings widgets over the
    view scope; `spacegraph/graph-view-model.ts` resolves source → modifiers →
    spec; `spacegraph/graph-encoding.ts` maps node/edge kinds and metrics to
    configurable sizes, colors, shapes, opacities, edge colors/widths/opacities;
    `spacegraph/graph-legend.ts` derives the truthful legend summary;
    `spacegraph/graph-view-adapter.ts` implements network over SpaceGraphJS
    (2D flat orthographic, 3D orbit) and honors edge encoding for workspace
    connectors too; `spacegraph/visualizations/` holds the first-party flat SVG
    `treemap`/`bubble` adapters behind the same adapter contract;
    `spacegraph/graph-visualization.ts` hosts them with the collapsible encoding
    legend; `spacegraph/graph-surface.ts` is the one shared viewport base
    (`graph-viewport`/`spacegraph-viewport` are thin tag wrappers);
    `core/activation.ts` is the active/visible suspend/resume contract every
    heavy pane registers with. Add spatial features through the spec/adapter,
    never by importing another engine directly. `core/view-options.ts` owns
    persisted per-shape display options (density/wrap/sort/grid/fill/legend/
    line numbers) mirrored into workspace state + URL and passed to shape
    adapters as `.options`; view adapter registrations declare `optionKeys` so
    embedded adapters ignore unsupported options and the `s-view` settings
    popover shows only applicable controls. Token references are guarded by
    `tests/design/tokens.test.ts` (dynamic overlay variables have an explicit
    allowlist). Minimap heat mode (confidence/priority/recency) lives in
    `spacegraph/minimap-model.ts` + `components/graph-minimap.ts`.
  - Multi-view graph registration points: a composition cell may carry
    `viewId` (`ui-contract` `Cell` → `PaneLayout` → `BaseLayoutHost.paneElement`
    / `CompositionView`); hosts set it as the surface's `viewId` property
    (`view-id` attribute). `core/view-scope.ts` owns the per-view atoms
    (viewport, lens, layer, filter, aspect, shape, mode, layout, selection,
    focus); `graph-surface`/`graph-toolbar`/`graph-minimap`/`graph-legend`/
    `lens-controller` and both viewports (2D + 3D, keyed in
    `spacegraph/active-viewport.ts`) read/write the scope only when `view-id`
    is set, else the global atoms. Data atoms stay shared. Two `graph-surface`
    cells with distinct `viewId`s (preset `workspace-multi-graph`) are fully
    independent views of the same substrate. Per-pane scope state serializes
    into the permalink `views=` record (`core/workspace-address.ts` ↔
    `core/view-scope.ts`) and restores after a late authored seed; the
    composer's parser chain returns ranked `proposals[]` (arrays supported)
    so the admission UI can show candidates/ambiguity plus a gate-verdict chip
    derived from the outcome record. `view.share-card` exports the
    selected/focused claim via `core/share-card.ts`.
  - Instrumentation registration points: drives/calibration atoms live in
    `core/drives.ts` (derived from cognitive events, explicit uncalibrated
    state); counterfactual source ablation lives in `core/counterfactual.ts` +
    `components/instrument/counterfactual-panel.ts` (read-only `GraphViewOverrides`
    on `buildGraphViewSpec`); evidence braid in `core/evidence-braid.ts` +
    `components/instrument/evidence-braid.ts`; hierarchical derivation tree in
    `core/derivation-hierarchy.ts` + `components/instrument/derivation-hierarchy.ts`.
    These surfaces mount in `workspace-instrument`/`workspace-debug`.
  - Visual matrix registration: `tests/visual/matrix.ts` cells cover named
    surfaces via `surface` and extra near-identical coverage via `covers`;
    `tests/components/visual-coverage.test.ts` enforces the contract. Prune a
    redundant cell only together with its baseline and a `covers` transfer.
  - Legacy app modules (`ask`, `hud`, `explore`, `goals`, `notebook`, `console`,
    `lab`, `studio`) and the old app shell/drawer were deleted in S2. Every
    capability lives in a Workspace preset/surface; do not add per-app entries.
- **Presets are first-class starting points**: `workspace` (IDE:
  document+composer, console, inspector), `workspace-graph`,
  `workspace-notebook`, `workspace-console`, `workspace-knowledge` (Treemap
  over `knowledge:claims` + inspector), `knowledge-bubble` (Bubble over the
  same dataset), `workspace-customize` (every knob), `workspace-graph-3d`,
  `workspace-multi-graph` (twin independent graph views),
  `workspace-instrument`, `workspace-debug`, `workspace-authoring`.
  Studio/Lab/Explore/Goals capabilities are absorbed as Workspace
  presets/cells, not parallel products. New capability ⇒ add a cell/preset,
  not a mode.
- **Always-visible policy**: only the primary reasoning loop is persistent by
  default (composer, derivation graph, claims/proofs inspector, compact live
  status summary in `app-chrome`). Trace replay, full status rail and debug
  panels live in Debug/Instrument presets or open via palette (`view.trace`);
  endpoint-only / empty states render inside the surface the user opened, not
  as a permanent banner. Secondary composer actions collapse into an overflow.
- **Default `/` = Overview (`workspace-mission-control`) is graph-centric**:
  derivation graph (`conversation` layer: claim blocks as native labeled
  nodes, `derived-from` links) over the docked composer, with the sharded
  Knowledge tab group (Claims active first) on the rail; compact status
  summary in the header. `workspace` and `workspace-console` pair
  document/console with the graph-over-inspector rail; **Graph Studio**
  (`workspace-graph`) and **Twin Graph** (`workspace-multi-graph`) are the
  concept-map presets (`concepts` layer, `cose`/`grid` layouts, legible node
  labels). Render graph nodes natively — never mix zoomed-out HTML workspace
  cards into graph layers (they clip/overlap). Support derivation graphs via
  the `conversation` layer.
- **Full docking without clutter (best-in-class layout)**. Users can split,
  resize, drag tabs, reorder groups, float a pane, pop out a window,
  maximize/restore and close/reopen panes. Requirements:
  - the default workspace shows **no docking chrome** until hover, focus or
    drag; on touch and for keyboard users the same actions are always reachable
    through a visible menu/button (hover is never the only door), never noisy.
  - a pane moved, tabbed, floated or resized keeps its live state: all
    component state lives in atoms/stores, never component-local fields that
    die on reparenting.
  - layout is serialized (dock tree, splits, float bounds) per named workspace
    and restored on reload; the URL/preset still addresses the starting
    arrangement; one click restores the default.
  - docking has keyboard and menu equivalents (split, move, close, focus
    next/previous) — drag is never the only way.
  - pop-outs and floating panes remain part of the same modeless workspace
    (same state, same live updates), not a separate page.
  - **graceful degradation**: on phones / coarse-pointer viewports, docking
    becomes tab and preset switching — drag-resize, floating and pop-out are
    hidden (not half-working), and all dock actions stay reachable through a
    visible menu. Detect pointer/width; never expose a control that cannot work.
- **Custom grid templates** (`columns/rows/areas`) take precedence over `layout`;
  a control that the template makes inert must not be rendered.
- **Pane boundaries** are one quiet outline (`border-subtle` on cells). No heavy
  cards inside cells; no nested chrome.
- **Empty states are guidance**, not decoration: name the pane, say what will
  appear, and give the exact next action with a one-click affordance where
  possible (`<bird --> animal>.`, "Add a goal below…").
- **Responsive**: below ~820 px, multi-column templates stack full width and
  scroll; controls wrap or scroll horizontally, never clip. Test at 390×760.
  Phone and tablet are fully operable for content and flow (read *and* operate,
  including the composer, inspector, graph and presets) — never a read-only
  fallback. On phones, docking degrades gracefully to tab/preset switching;
  drag-resize, floating and pop-out are not offered on touch-first layouts
  rather than offered broken.
- **Customizable every-default**: color (tokens/themes + arbitrary CSS),
  density, motion, renderer, lens, layer, filter, layout preset, dock tree,
  config profiles, lens designer. Anything a user might want to change needs
  (a) a default, (b) a control, (c) URL/persistence.

---

## 5. Interaction and ergonomics

- **Keyboard is a first-class input**, not a grace note: composer Enter sends /
  Shift+Enter newline; Esc closes/clears suggestions; Arrow keys navigate
  suggestions; ⌘K palette; Alt+1..4 workspace sections; visible
  `:focus-visible` ring everywhere (`focus-ring`); no keyboard traps.
- **One composer.** If the user types Narsese (a relation operator or bracketed
  task), it reasons — punctuation picks belief/question/goal — regardless of the
  selected pill. Plain language goes through the configured parser chain (§6);
  the route never changes what the user sees in the document.
- **Epistemic authority stays at the gates.** The UI may propose assertions,
  revisions and retractions (through commands/gates) and may edit *drafts*, but
  it never mutates committed beliefs, goals or truth values directly. Deleting
  or weakening a claim is a `retract`/`revise` proposal that the gates record
  with provenance; refusals are shown with their reason. Inspection controls
  never turn into back-door truth edits.
- **Undo covers UI operations only.** Layout/docking, dialog and editor
  contents, selection/history search, theme/density/config are undoable. The
  event-sourced cognition (admitted beliefs, derivations) is *not* undone:
  change it with `retract`/`revise` proposals or by traversing checkpoints /
  the temporal cursor. Never present "undo" on a committed cognitive write.
- **No toast dependency — persistent outcomes.** Async outcomes appear where
  the work lives: inline status and errors in the pane, a line in the console/
  log, the shared status dot/badge in chrome (`s-badge`/status dot; never a
  per-component fork), and the inspector for gate refusals.
  Errors state cause + remedy and persist until resolved. Success is shown by
  the state change itself, not a disappearing toast. When the owning pane is
  hidden, collapsed or in another tab, the tab/pane carries an unread/outcome
  marker and the Activity surface keeps the full history, so nothing important
  can finish unseen.
- **Unparsed is a visible turn, not a lost one.** When plain language cannot be
  parsed into a formal task, the document records an explicit `unparsed` turn
  (not a claim; never enters reasoning) that states the parser failure and
  offers the closest Narsese template with one-click edit/send. Rejection is
  visible, explainable and retryable — never a silent drop or an endless
  pending state.
- **Everything that mutates state is observable.** A submission appears in the
  Notebook (document), Graph (space), Console (log) and Knowledge inspector
  (claims/proofs) without a manual refresh. Panels that subscribe to connection
  state or an event stream refresh when the stream connects and keep up while
  live (debounced).
- **Optimistic but honest**: show pending state, then the real outcome; errors
  are persistent inline text with the remedy (see notification rule above).
- **No silent no-ops.** A disabled control explains itself (title/tooltip).
- **Motion**: 120–200 ms for state changes, none for data layout; honor
  `prefers-reduced-motion` and `data-motion="reduced"`.
- **Persistence**: theme/density/config persist (localStorage + URL mirror);
  workspace layout choice lives in the URL; panel state restores on reload.

---

## 6. Reasoner-only (no-LM) is a first-class configuration

No model is a supported deployment, not a failure. NAL inference, MeTTa
computation, truth-value algebra, derivations and proofs, kernel gates, budgets,
replay, the console, the notebook, the graph and the inspector are complete with
**no LM, no `.models/`, no embeddings, no System One and no network**.

Rules:

- **Critical path never touches a model.** Startup, graph layout, search,
  history, selection, config and all symbolic inference must not await LM
  probes, embedding loads or provider status. An unavailable LM must not delay
  first paint or disable reasoning controls.
- **Narsese is always accepted.** The composer routes Narsese to the engine in
  any mode, regardless of LM configuration. Typing `<bird --> animal>.` reasons
  with zero setup.
- **Plain language goes through a modular parser chain.** An input may be
  parsed by any registered translator — an LM provider, a heuristic/grammar
  parser, a local classifier, or a future non-LM parser — each declaring its
  capabilities, confidence and provenance. The UI shows which parser proposed
  the formal form; the candidate is admitted only through the gates and only
  above the confidence threshold, otherwise it is offered inline for one-click
  confirmation. With no LM and no matching parser, **rejection is a valid,
  honest outcome**: the document gets an explicit `unparsed` turn (§5) with
  the symbolic form or template that would work and a one-click send — never a
  spinner. Rejection is the PoC; better non-LM/heuristic parsers register
  behind the same contract and need no UI changes.
- **LM-dependent affordances are optional extensions.** Plain-language ingress,
  translation, embeddings, Judgment Manifold scores, LM reflex modes and
  "Run locally / Choose model" are capability-gated: hidden or disabled with a
  one-line reason (`title`/inline note) and an escape hatch to the symbolic
  equivalent. They never sit in the primary flow of a reasoning task.
- **Never wall the user behind setup.** No modal, full-screen onboarding, or
  spinner that blocks the workspace until a model is found. The
  "No model configured" hint is quiet, dismissible, and positioned where it can
  be acted on — not a banner that dominates the header.
- **Default demos are reasoner-only.** The guided first run (bird → animal
  deductions, proofs, gates) works offline with no credentials and no download.
- **System One is opt-in.** Embedding/manifold initialization is lazy, takes no
  UI space when absent, and its absence changes only what System 1 proposes —
  never what System 2 can derive.
- **Truthful capability gating.** Available modes and controls derive from
  `$capabilities`, never from hardcoded LM assumptions; toggling LM or System
  One off updates the surface live.

Acceptance: with `LM_*` unset and `.models/` empty, a first run can assert
beliefs, ask a question, read the proof, watch gates record, inspect memory,
replay the log, and use every Workspace preset without a single stalled control.

## 7. Architecture and componentization

- **Lit web components** for all surfaces/primitives. Primitives (`ui/src/client/
  components/primitives/`) own their states: default, hover, focus, disabled,
  selected, error. Compose them; do not re-style raw controls ad hoc.
- **State** lives in atoms (`$config`, `$workspaceGraph`, `$chatMessages`,
  `$activeLens`, `$connectionState`, …) via `store`/`kernel`; components
  subscribe with `BaseComponent.watch/watchWith`. Components never reach into
  each other's internals; cross-surface commands go through `eventBus`/commands.
- **One projection, many eyes.** Notebook, Graph, Table, 3D and Console render
  the same workspace graph (`$workspaceGraph`) — a new view is an adapter, not a
  new model. Document-owned turns (`unparsed`/`draft`) live in
  `$documentEntries` and project into that graph; admitted tasks derive their
  claims/proofs from the reasoning projection instead of copying truth.
- **One action/outcome path.** Commands/intents carry `available`/`availability`
  with a disabled reason, `capability` and `undo` (`'ui'` or `'none'`).
  Mutating/async intents record one `Outcome` (`$activity`), correlated by id
  with the owning document entry; owner surfaces render pending/refusal/error
  inline and Console keeps the history. No toast system.
- **DRY**: shared chrome (`app-chrome`), shared graph viewport (`lazy-graph-
  viewport`, `graph-surface`), shared table/mini views, shared empty-state
  primitive, shared token helpers. If two surfaces need the same thing, extract
  it before the second copy merges.
- **Import rule**: a module that renders a custom element must import (or
  lazily import) the module defining it. An unupgraded `<lazy-graph-viewport>`
  is a 0×0 inline element — a blank canvas with no error. Centralize registration
  in the surface/entry module.
- **One spatial engine: SpaceGraphJS for everything spatial, 2D and 3D.**
  Cytoscape and Three.js are gone from the UI source and package dependencies
  (SpaceGraphJS keeps its own internal Three peer); never add another renderer
  or graphics library. SpaceGraphJS is first-party (`ui/spacegraphjs7`) and
  covers 2D graphs, 3D/WebGL, layouts, minimaps, turn-maps and interactions. If a
  capability is missing (label budgets, HTML overlays, keyboard/touch, LOD),
  **add it to SpaceGraphJS** and wire it through the graph view spec — that is
  the one place the engine grows. The UI contract is a graph view spec, not a
  renderer API; renderer swap is an adapter change and must not leak into
  surfaces.
- **Lazy boundaries**: heavy stacks (SpaceGraphJS WebGL/3D, WebLLM) load only
  when their mode renders. Never import 3D into a 2D-only entry.
- **No god components.** Target < 300 lines per component module; split by
  responsibility (chrome, content, adapters, state). Keep functions focused.
- **Test seams**: expose the `window.__testApi` contract; test behaviors with
  real objects (no mocks). Prefer unit tests for data/registry rules and a few
  E2E specs for real flows. Relax/skip/delete brittle or stale assertions
  rather than freezing the design (§12, *Agile UI testing*).
- **In-tree registry; no external plugin API yet.** Surfaces, presets, themes
  and parsers are registered through the in-tree registries. Defer a versioned
  public plugin contract and sandboxing until the surface/renderer contracts
  stop moving; design registrations as data so that boundary can arrive later.
- **Zero legacy on contact.** Touching an old surface/shell/route means moving
  its capability into the Workspace (as surface + preset) and deleting the old
  implementation, its import sites and its outdated tests immediately. Internal
  UI APIs are allowed to break; never keep a translation layer for code that
  only the old UI used. Remove a dependency from `package.json` when its last
  import is gone.
- **Surfaces survive reparenting.** Any surface can be tabbed, floated,
  popped out or moved between docking groups. Keep non-ephemeral state in atoms/
  stores and DOM handlers idempotent; never cache state in component-local
  fields or assume a fixed parent. Mount/unmount must be safe and cheap.
- **Hidden panes cost nothing.** Inactive dock tabs, collapsed panes and
  background pop-outs suspend render loops (rAF/WebGL/LOD/resize observers) and
  resume on reveal; keep at most one active heavy canvas per focused pane.
  A pop-out is a same-origin view of the one workspace: one WebSocket owner
  (BroadcastChannel/localStorage sync), shared tokens and user CSS, never a
  second independent session that can double-admit.

---

## 8. Accessibility

Target: **WCAG 2.2 AA** — mandatory for DOM/visual surfaces; graph canvas
interaction beyond AA is a quality goal, not a release gate.

- Semantic roles and landmark structure; `role="dialog"` + `aria-label` for true
  overlays; `aria-selected` on tabs, `aria-pressed` on toggles, `aria-label` on
  icon-only controls.
- Full keyboard path for every DOM control and docking operation (split, move,
  close, focus). Canvas nodes/edges are best-effort keyboard targets; search,
  palette and table/text views provide accessible access where cheap, but a
  full screen-reader graph mirror is **not** mandatory.
- Focus order follows visual order; overlay open moves focus, close restores it.
- Contrast AA minimum in every theme (see §2.1). Do not encode meaning by color
  alone: pair with label, shape, or line-style (e.g. contradiction halos, goal
  magenta, truth hue).
- Respect reduced motion; no flashing > 3 Hz (seizure safety).
- Fonts: fallback stacks declared; no text below 11 px; no clipped text at 200%
  zoom.

---

## 9. Performance and efficiency

- **Bundle size**: bundle tools, caps and reports were removed in TODO38. Do
  not reinstate size checks or optimize chunks during refinement iterations
  (see `TODO39.md`); revisit only after duplication has meaningfully collapsed.
  Lazy imports remain required (see §11).
- No object/churn in hot paths (`graph-surface` sync, canvas LOD, streaming
  projections). Prefer batched state updates and memoized projections; keep
  hidden graph panes suspended through `core/activation.ts`.
- Virtualize long lists (Knowledge claims, event logs, tables) with a fixed row
  height and windowed render.
- Canvas/WebGL lifecycles: create once, diff updates, dispose on disconnect.
  Resize observers debounced; no layout thrash in scroll/resize handlers.
- Do not re-render full surfaces on high-frequency atoms without narrowing the
  subscription; debounce derived refreshes (e.g. knowledge refresh ≥ 900 ms).
- Measure before optimizing, after changing (Playwright/PerfMonitor/perf marks).

---

## 10. Battle-ready (mission-critical) behavior

- **Connection truthfulness**: disconnected/reconnecting states are visible
  (status dot + message); actions fail with explanation, not silence; on
  reconnect, live panels re-sync.
- **Empty means empty, not broken**: empty states explain and offer the first
  step; loading states say what is loading; error states name the cause and the
  remedy (and keep the retry one click away).
- **Offline demo** must be reachable in one click when no model is configured;
  never dead-end a fresh user.
- **No dead controls**: computed, disabled or hidden — never a click that does
  nothing. A custom layout that overrides a control must drop that control.
- **Fail loud in dev, degrade gracefully in prod**: no empty `catch`; log with
  context; error boundaries per surface; a failing pane must not take the
  workspace down.
- **Security**: no untrusted `innerHTML`; text escapes by construction (Lit
  nodes); DOMPurify only at explicitly sanitized Markdown/HTML boundaries.
- **Determinism**: no random ids in rendered content; seeded demos; stable test
  selectors (`data-action`, roles, accessible names) not CSS class internals.

---

## 11. Dependencies — leverage, don't reinvent

Prefer a small set of well-maintained, standards-aligned libraries already in
the tree; add a dependency only if it removes a meaningful class of bugs or
code and fits the lazy-load budget.

| Need                        | Use                                                      |
| --------------------------- | -------------------------------------------------------- |
| Components, SSR-safe DOM    | **Lit** (existing) — keep primitives thin, no framework churn |
| Reactive state              | atoms in `store` (`@preact/signals` / `@tanstack/store`) |
| Spatial 2D and 3D           | **SpaceGraphJS** (`ui/spacegraphjs7`, `spacegraphjs/*`, `@spacegraphjs/*`) — the sole graph/spatial engine for 2D **and** 3D; first-party maintained here, so missing features are upstreamed into it. Use its layouts, LOD/zoom plugins, SVG inline renderer, turn-map and a11y layer. Load lazily. **No direct Cytoscape or Three.js dependency** in UI packages — use SpaceGraphJS, do not wrap another engine. |
| Charts / sparklines         | **Chart.js** (lazy) — series view spec                  |
| Markdown / math / sanitize  | **marked**, **KaTeX**, **DOMPurify**, **isomorphic-dompurify** |
| Validation at boundaries    | **Zod** (existing)                                       |
| Animations                  | **GSAP** only for deliberate choreography; CSS for state |
| Docking / workspace layout  | **dockview-core** (framework-agnostic: split, tabs, float, pop-outs, serialization; wrap in a Lit host) — evaluate first for the full docking shell; keep the surface tree as data so it can be swapped. |
| Code editing (next)         | **CodeMirror 6** (modular, small, a11y) over Monaco       |
| Anchored popovers (next)    | **@floating-ui/dom** for menus/tooltips/popovers         |
| Virtual lists (next)        | **@tanstack/virtual-core** (framework-free)              |
| Command palette (pattern)   | built-in palette; borrow `cmdk`-style fuzzy matching only if needed |

Avoid: a second component framework, a second state library, icon fonts,
CSS-in-JS runtime, jQuery-era plugins, anything that ships a monolithic editor
or chart bundle unconditionally, **direct `cytoscape` or `three` imports/dependencies
in UI packages** and any second spatial renderer, and any dependency
that needs a model or network to be useful. Verify license,
maintenance and gzip cost before adding.

---

## 12. Workflow for UI changes

1. **Read** `AGENTS.md` and this guide, then start the reasoner-only dev harness
   from the repo root (two terminals):
   - backend: `pnpm senars serve http --port 3000 --host 127.0.0.1 --profile device`
     (no LM; `--host 127.0.0.1` matches the dev proxy in `ui/vite.config.ts`,
     which targets IPv4 `127.0.0.1:3000`).
   - UI: `cd ui && pnpm dev` → `http://localhost:5173/`
     (production: `cd ui && pnpm build`; `senars serve http` serves the built
     client on `:3000`; `/` is the only Workspace entry).
2. **Sketch the default state and the full-state** before coding. Decide which
   surface/preset it belongs to and what it replaces (no new path unless proven).
3. **Tokens first**: if you need a new visual value, add it to
   `ui/design-tokens.json` and run `pnpm build:tokens` (from `ui/`).
4. **Implement** with existing primitives/surfaces; register, don't fork.
5. **Verify visually only when requested** in dark + light + compact + 390 px
   width + empty/error state; take a keyboard-only pass. On touch widths, confirm
   docking degrades to tabs/presets with no dead drag targets. **Never run
   automated pixel baseline updates or comparisons during active UI iteration**
   (`VISUAL_PIXEL=1`, `tests/visual/visual.spec.ts` is opt-in only and must not
   be part of routine verification). Automated visual baselines predate the
   current design — do not treat them as an oracle.
6. **Test** (from `ui/` unless noted):
   - focused: `pnpm exec vitest run tests/<path>.test.ts`
   - `pnpm typecheck`
   - `pnpm test:unit` (full unit suite; currently ~153 files / ~1040 tests)
   - `pnpm test:design` (design scale / focus / legibility contract,
     `tests/design/design.test.ts`) and `pnpm test:a11y` (surface labels/roles,
     `tests/design/a11y.test.ts`)
   - `pnpm test:craft` (contrast + theme parity + visual contract, `tests/craft/*`)
     — **required whenever a token or color changes**; this is the token gate,
     not `test:design`
   - `pnpm build` (tokens + production build; no bundle-size gate — see §9)
   - E2E: `pnpm exec playwright test --config tests/playwright.config.ts <spec-or-grep>`
     (spawns its own deterministic agent server on `:3456`); golden alias
     `pnpm test:e2e:golden`. Do not use bare `pnpm test:e2e` (no root
     `playwright.config` in `ui/`).
   - full gate: `pnpm verify` (typecheck + unit + design + craft + golden E2E +
     gallery). Root `pnpm ui:gate` is only the CI subset
     (`typecheck + test:unit + test:e2e:golden`), not equivalent; root
     `pnpm ui:golden` runs just the golden E2E specs.
   Some E2E specs still assert the removed legacy shell: when a change replaces
   a surface, rewrite or delete those specs in the same change. Never keep a
   stale assertion green at the cost of the design (see below).
7. **Record** new architecture/presets in this guide; generated docs live in
   `docs/readme/*` → run `pnpm readme` from the repo root.

### Agile UI testing — tests serve the design

The UI is under active, agile development; tests are scaffolding, not a contract
that freezes the design. A failing UI test is a prompt to check **which** broke
— the behavior or the assertion. Never add a production shim, hidden test hook,
or stale layout just to keep a presentation-coupled test green.

- **Test behavior, not presentation.** Assert user-visible outcomes and state
  transitions (belief admitted, derivation shown, preset applied, pane
  populated, no-LM turn rejected). Prefer role/accessible name/`data-action`/
  data attributes over CSS class names, DOM nesting, element counts, pixel
  geometry, animation timing or exact prose.
- **No brittle assertions in new tests.** No exact counts over growing
  registries/surfaces/panes (`toHaveLength(N)`), no full-text equality on
  labels/tooltips, no pixel/story snapshots as gates while the design churns,
  no arbitrary `waitForTimeout` — use conditions, `expect.poll`, role queries.
- **Triage existing tests — do not enshrine them:**
  - **Relax** implementation-coupled assertions when the behavior still
    matters (semantic selector, role/contains, drop superseded counts).
  - **Skip** flaky or temporarily invalid specs with an explicit skip reason and
    a follow-up marker; a parked test must not block unrelated work.
  - **Delete** tests for removed/legacy UI, duplicated coverage, or assertions
    that merely freeze old layout or copy. Rewrite golden/E2E specs against the
    Workspace in the same change that replaces the surface.
- **Keep the real invariants.** Do not remove tests guarding reasoning/gates/
  provenance, reasoner-only behavior (no LM/network/embeddings), state atoms,
  tokens/contrast, or the accessibility contract — those are behavior, not
  presentation.
- **Say so.** In the change summary, list which tests were relaxed, skipped or
  removed, and why; note what still covers the behavior if a test was dropped.

### Review checklist

- [ ] Neutral chrome, semantic color only (no decorative hue)
- [ ] One obvious path to the primary outcome; no modal detour
- [ ] Present in a composition/preset, URL-addressable, live across panes
- [ ] Empty / loading / error / disconnected states handled and honest
- [ ] Works reasoner-only: no LM, no network, no embeddings (no stalled control)
- [ ] Plain language no-LM path: parser chain or honest inline rejection (never a spinner)
- [ ] Epistemic changes are proposals through gates (no direct truth mutation)
- [ ] No toasts; outcomes persist inline / log / status + unread marker when hidden; undo covers UI ops only
- [ ] Unparsed input becomes a visible, retryable `unparsed` turn (not a claim, not a spinner)
- [ ] No legacy shell/app/route/shim retained; old capability dispositioned into Workspace or cut; obsolete tests rewritten or deleted
- [x] No `cytoscape` / `three` import or second spatial engine; missing spatial feature added to SpaceGraphJS
- [ ] Inactive/hidden panes suspend heavy rendering; pop-outs share one session
- [ ] Dockable/reparenting-safe: state in atoms, layout serialized, keyboard path
- [ ] Theming respects tokens by default; arbitrary CSS allowed, default never depends on it
- [ ] Keyboard, focus ring, contrast, reduced motion, ARIA
- [ ] No magic numbers; tokens regenerated; no stale `var(--…)`
- [ ] Shared code extracted; no duplicate surface/composer/panel
- [ ] Lazy imports correct; no bundle-size gates re-added during refinement
- [ ] Verified dark + light + compact + narrow; relevant tests green
- [ ] Brittle/stale tests relaxed, skipped with reason, or removed (not worked around); real invariants kept

----

# High-level IDE Development Methodology
These notes are to be developed further.

History
1. Began implementing the design following a minimal typical programming IDE (integrated development environment) based on a docking framework
2. Expanded to include more SeNARS Core functionality

Refinement Iteration
1. Cleanup: Code refactoring/cleanup
2. Componentize: abstract, modularize, parameterize, compartmentalize, etc...
3. Functional Redundancies: unify/collapse/consolidate, retaining (or growing) functionality in some usable form
4. Bounce the UI refactorings into suggestions for Core refactorings
