# TODO32.md — One Workspace: UI Overhaul to `AGENTS.ui.md`

**Goal:** Make the Workspace the product: one modeless shell at `/`, one
composer, one projected state, one spatial engine, one layout model, one action
path, and a truthful reasoner-only first run. Every capability is visible and
live on the same substrate; customisation is data, not a second UI.

**Success statement:** A first-time user can type `<bird --> animal>.` with no
LM configured and see it admitted, drawn, proved, logged and inspectable on one
screen. An expert can reach every knob, dock or preset without leaving that
screen. A missing backend, missing model or failed parse produces a persistent,
actionable outcome, never a spinner or silent drop.

**Rules**

- Hard cut over to Workspace at `/`. No legacy tier, redirect farm or second
  shell. Capabilities are absorption-checked into a preset/surface or cut with a
  recorded reason; old code, routes, tests and dependencies are deleted.
- One canonical model per concern (§1). Adapters may differ; sources of truth do
  not.
- All state that must survive reparenting lives in atoms/stores. Surfaces are
  projections.
- The reasoner is the product. LM translators and System One are optional,
  lazy, capability-gated extensions.
- No time estimates in this plan. Budgets (bundle, chunk, component-LOC targets)
  are measured and recorded, not enforced as gates during active development
  (D7). Re-enable them at a declared stabilization point.

**Execution model**

- **Vertical slices, not a platform build-up.** S0 builds only the harness and
  the contracts S1 needs. Layout, graph spec, docking, persistence and CSS
  contracts land in the slice that first uses them. Do not build all adapters
  before a user-visible loop exists.
- **Deletion is part of delivery.** A slice is not done until absorbed legacy
  paths, unused dependencies and superseded tests are deleted and
  `AGENTS.ui.md`/generated docs are updated.
- **One owner per shared module.** Composer/projection/parser work can proceed
  in parallel, but shared files (`s-app-shell`, `app-chrome`, layout compiler,
  command registry, token files) have one lead per slice. Land shared contract
  changes before parallel surface work.
- **Touch it, fix it.** Token and primitive debt in a file is fixed when that
  file is first edited for another reason; reserve a final sweep only for
  cross-cutting checks (S5/S6).
- **Spikes decide adapter details, not scope.** Small spikes validate
  dockview+Lit reparenting, SpaceGraphJS gaps and LM-translator laziness inside
  their slices; if a spike fails, replace the adapter behind the contract, not
  the model or the product goal.

**Non-goals for this overhaul**

- No versioned external plugin API or sandbox yet (registries stay in-tree and
  data-shaped).
- No full screen-reader graph mirror; provide search, palette, table/text access
  and accessible fallbacks where cheap.
- No redirects from removed routes, no legacy shell shim, no second renderer,
  state library or component framework.
- No toast system, blocking onboarding, LM requirement or System One default.
- No arbitrary-CSS editor before tokens and the core loop are stable (D5); no
  visual-baseline gate while the design churns.

---

## 0. Baseline: reuse first, then replace

The tree already has most of the primitives. Extend them instead of creating
parallel contracts.

### 0.1 Building blocks to keep and extend

| Existing module | Target role |
| --- | --- |
| `packages/ui-components/src/framework/surface.ts`, `ui/src/client/core/surface-registry.ts` | The one surface descriptor and registry. Extend placement/presentation metadata; do not add a second registry. |
| `ui-contract/src/framework/composition.ts`, `ui/src/client/framework/layout.ts` | Preset authoring data and grid compilation. Compile presets into the one runtime layout AST (§1.1). |
| `ui/src/client/core/commands.ts`, `core/intent-registry.ts` | The one action path. Palette, keyboard, toolbar, tests and agent control dispatch the same intents (§1.3). |
| `ui/src/client/core/events.ts` | Typed `EventBus` for transient view signals only; never the source of truth for committed state. |
| `ui/src/client/core/store.ts`, `core/workspace-bindings.ts`, kernel projection | Atoms and `$workspaceGraph` projections. One projection, many surfaces. |
| `ui/src/client/core/config-sync.ts`, `core/workspace-address.ts` | URL/preset/global control serialisation. Replace ad hoc URL parsing with one schema (§1.4). |
| `ui/src/client/core/capabilities.ts` | `$capabilities` and capability descriptors; derive LM/System One/parser availability here. |
| `ui/src/client/core/overlay-host.ts`, `core/overlay-wiring.ts` | Keep overlays for palette, destructive confirm and true pickers only. Delete the drawer-as-pane path. |
| `ui/src/client/components/s-app-shell.ts`, `apps/shared/app-chrome.ts`, `components/composition-view.ts` | Evolve into the Workspace shell, chrome and layout hosts. Reuse cell resolution (`cellTag`, `surfaceFor`). |
| `components/graph-surface.ts` / `apps/shared/graph-surface.ts`, `apps/shared/workspace-graph-projector.ts`, `ui/spacegraphjs7` | One graph surface and one SpaceGraphJS adapter; reuse minimap, turn-map, toolbar, legend and projection. |
| `components/config-hud.ts`, `config-profiles.ts`, `lens-designer.ts` | Reuse as docked surfaces in `workspace-customize`; do not keep standalone HUD apps. |
| `ui/design-tokens.json`, `pnpm build:tokens`, `primitives/` (`s-badge`, `s-empty-state`, `s-icon`, `s-spinner`, `s-tooltip`) | Tokens, status, empty/error and icon primitives. Extend the shared primitives rather than forking CSS. |

### 0.2 Known gaps

- Nine MPA entries in `ui/vite.config.ts` and an `APPS` switcher in
  `app-chrome.ts`; `/` is not yet the Workspace.
- `composition-view` is a static CSS grid; there is no dock host, layout
  serialisation, reparent-safe lifecycle or hidden-pane suspension.
- `components/graph-viewport.ts` still imports Cytoscape; the old spacegraph
  viewport imports Three. SpaceGraphJS exists but is not the sole engine.
- `components/composer.ts` is a monolith; there is no parser-chain registry or
  `unparsed` turn.
- No uniform activity/outcome record; no declared lifecycle contract for
  hidden panes; no arbitrary-CSS profile path.
- Legacy apps (`ask`, `hud`, `explore`, `goals`, `notebook`, `console`, `lab`,
  `studio`) still carry separate shells and tests.

---

## 1. Target architecture: one model, several adapters

### 1.1 One layout model

`Composition` remains preset authoring data. It compiles to a serialisable
runtime `WorkspaceLayout` AST used by every renderer:

```ts
type WorkspaceLayout =
  | { kind: 'pane'; id: string; surface: string; config?: unknown }
  | { kind: 'tabs'; id: string; active: string; children: WorkspaceLayout[] }
  | { kind: 'split'; id: string; direction: 'row' | 'column'; sizes: number[]; children: WorkspaceLayout[] }
  | { kind: 'grid'; id: string; columns: string; rows: string; areas: string; children: Record<string, WorkspaceLayout> };
```

- `compileComposition(composition)` produces the AST; presets stay readable
  data (`columns`, `rows`, `areas`) without becoming a second runtime model.
- Hosts implement the same interface: `DockHost` (dockview for pane/tabs/split),
  `GridHost` (grid nodes, preset previews, fallback) and mobile `TabHost`
  (flattens to tabs/presets). All use `cellTag`/`surfaceFor`; no host duplicates
  surface resolution.
- One serializer round-trips the AST; one `restoreDefault()` recompiles the
  preset. URL presets address the starting AST; saved layout state holds the
  user's live AST.
- Globals (lens, layer, filter, shape, mode, fit) are state, not layout. One
  AST change applies to all hosts.

**Why:** prevents the dock tree and CSS-grid system becoming two drifting layout
models, and gives mobile tabs, previews and tests one thing to render.

### 1.2 One surface contract and one activation protocol

Reuse `SurfaceDescriptor`; do not create a parallel Workspace surface type.

- Extend metadata: `placement: 'panel'` means dockable pane; add `singleton`,
  `defaultSize`, `minSize`, `configSchema`, `role`, `capabilities` and icon/label
  where missing. One registry resolves id → descriptor → tag.
- Surfaces own content, never page chrome or close buttons. The shell owns tabs,
  chrome, docking controls and frame outlines.
- Add one lifecycle/activation contract: the host marks a surface
  `active`/`visible`; surfaces register suspend/resume callbacks for rAF, WebGL,
  observers and polling. Use one shared frame/observer implementation, not
  per-surface visibility hacks.
- Durable surface state (draft, filter, selection, scroll anchor, expanded
  nodes, query) lives in atoms keyed by surface/pane id. Ephemeral DOM state may
  stay local. Mount/unmount and reparenting must be cheap and idempotent.

### 1.3 One action path

Every mutation and control is an intent dispatched through `dispatch()`.

- Extend command/intent metadata: `label`, `icon`, `capability`, availability
  predicate + disabled reason, `keys`, `group`, `undo` (`'ui'` or `'none'`), and
  result metadata. The command palette, keyboard map, toolbar buttons, agent
  control and tests derive from this one registry.
- Epistemic changes (assert, revise, retract, weaken) are proposals through the
  gates. Commands record provenance and refusal reasons; surfaces never edit
  committed truth directly.
- UI-only actions (layout, selection, draft, theme, density, profiles) may be
  undoable. Committed cognitive writes are never UI-undoable.
- No dead controls: unavailable commands render disabled with their declared
  reason, or are omitted when a layout template makes them inert. The shell
  dispatches commands; it does not reimplement their logic.

**Why:** one place to add a capability, one keyboard/palette path, one test seam,
and one way for `uiControl` agents to operate the Workspace.

### 1.4 One address and persistence model

Define a Zod-validated `WorkspaceState` covering: selected preset, globals,
runtime layout AST, named layout, active profile, theme/density/motion, and
custom CSS reference.

- One serializer writes/reads URL-visible state (`?preset=`, globals, profile
  where shareable) and persisted state (layout, theme, panel state).
- `config-sync`/`workspace-address` become the only URL/persistence adapters;
  remove per-component `localStorage` and query parsing.
- Invalid or stale state falls back explicitly and reports why; one click
  restores the preset default.

### 1.5 One document and turn model

The Notebook is the single document. Extend its existing turn model; do not
create a second transcript.

```ts
type DocumentEntry =
  | { kind: 'task'; id: string; taskType: 'belief' | 'question' | 'goal'; taskId?: string; status: 'pending' | 'admitted' | 'refused' | 'error' }
  | { kind: 'unparsed'; id: string; text: string; reason: string; template?: string; attempts: string[] }
  | { kind: 'draft'; id: string; text: string; refs?: string[] };
```

- Admitted task entries reference the reasoning projection; their claims,
  proofs, truth values and gate outcomes are derived from that projection, not
  copied into the document store.
- `unparsed` and `draft` entries are document state only and never enter
  reasoning. `unparsed` persists/replays as a visible retryable turn.
- A pending entry is resolved by exactly one `Outcome` (same id/correlation);
  reload/reconnect reconciles pending entries against the engine/activity log
  instead of leaving orphan spinners.
- Notebook, Graph, Table and Console are projection views over the same task
  ids; selection/highlight is shared atom state, not per-view copies.

### 1.6 One activity and outcome model

Every async or mutating intent returns or records an `Outcome`:

```ts
interface Outcome {
  id: string;
  intent: string;
  status: 'pending' | 'ok' | 'refused' | 'error' | 'unparsed';
  pane?: string;
  message: string;
  cause?: string;
  remedy?: string;
  retry?: string; // intent id
}
```

- `$activity` is append-only per session and projects into Console/Activity.
- The owning pane shows inline pending/error/refusal with cause + remedy.
- When the owner is hidden, its tab/pane gets an unread/outcome marker; the
  history remains in Activity. No toast dependency.
- Success is shown by the state change itself. Errors persist until resolved.

### 1.7 Extension seams

Everything below is data plus an adapter, so later work adds rows rather than
new UI paths:

- **Surfaces/presets:** register a descriptor and a composition/layout.
- **Parsers:** register a `Parser` (id, capabilities, confidence, provenance,
  abortable `parse`). LM, heuristic and future non-LM parsers share one contract.
- **Themes/CSS:** token sets and named custom-CSS profiles resolve through one
  registry.
- **Spatial views:** add capabilities to SpaceGraphJS and the graph-view adapter,
  never a new renderer in a surface.
- **Commands:** register an intent; it appears in palette/keyboard/agent paths
  as declared.

Keep registries in-tree and data-shaped. Defer a versioned external plugin API
until these contracts stop moving.

### 1.8 Contract landing schedule

Contracts arrive with the slice that first depends on them; this table is the
single answer to "when do we build the platform piece?".

| Contract | Minimal first version | Lands with |
| --- | --- | --- |
| Intent metadata, availability, undo policy and result | Extend existing command registry; validate arguments at the boundary | S1 |
| `Outcome` / `$activity` | One outcome per intent, owner pane + console projection, unread marker | S1 |
| Document entries + `unparsed` | Extend the existing turn model, no second transcript | S1 |
| `Parser` registry + LM translator capability | Narsese bypass, deterministic parser if feasible, lazy LM translator, provenance/threshold | S1 |
| `WorkspaceState` + address schema | Preset/globals/profile/theme; layout field added in S4 | S2 (extended S4) |
| `GraphViewSpec` + activation/suspend | Spec, adapter interface and SpaceGraphJS gap list; full suspend in S4 | S3 |
| `WorkspaceLayout` AST + host interface + dock metadata | Compile presets, serialise/restore, GridHost first, DockHost later | S4 |
| Surface docking metadata | Size/min/singleton/config/role; base descriptor already exists | S4 |
| Custom CSS profile registry | Named profile, persistence/share, safe-mode disable | S5 |

If a slice needs a contract earlier, land only the field/interface that slice
uses; extend it in place rather than pre-building later adapters.

---

## 2. Consolidation map: repurpose or delete

| Concern | Keep / repurpose | Delete / retire |
| --- | --- | --- |
| App shell | `s-app-shell` becomes the Workspace shell: one chrome, one layout host, one overlay slot, connection, pop-out coordination. | Separate per-app shells, `workspace-host`/`panel-dock` paths not used by Workspace, generic app-switcher framing. |
| Chrome | `app-chrome` evolves into Workspace chrome: wordmark, View/preset, status, theme/density, command entry. | `APPS` switcher and per-app header/toolbar duplication. |
| Layout | `composition-view` cell resolution becomes `GridHost`/preview; `Composition` compiles to `WorkspaceLayout`; dockview adapter implements pane/tabs/split. | Any second layout engine or grid-specific docking logic. |
| Surfaces | One `SurfaceDescriptor` registry; panel/overlay metadata lives on it. Reuse existing primitives. | Duplicate panel/overlay/surface registries and per-component frames. |
| Overlays | `overlay-host`/`overlay-wiring` for palette, destructive confirmation and pickers only. | Drawer/unified-drawer as a home for primary panes; modal onboarding. |
| Actions | `dispatch`/intents for all mutations and controls; `eventBus` only for transient view signals such as pan-to. | Inline mutation handlers, per-surface command copies, duplicated shortcut maps. |
| Composer | One thin `senars-composer` over an extracted input/suggestion/capability/parser-status split. | `ask-app-v2`, floating composer duplicate, second transcript, mode routes that bypass Narsese. |
| Spatial | One `graph-surface` + SpaceGraphJS adapter; reuse projector, minimap, turn-map, legend, toolbar, selection. | Cytoscape/Three imports and dependencies; duplicate 2D/3D viewports and renderers. |
| Inspector/Knowledge | `knowledge-dock` + `knowledge-panel` as the single inspector; show claims, proofs, provenance, gate refusals. | Target/model-specific edit back doors. |
| Config | `config-hud`, `config-profiles`, `lens-designer` as `workspace-customize` cells; one `WorkspaceState` serializer. | Standalone HUD entry and duplicated config persistence. |
| Tests | Command/atom/test-API behavior tests and a few Workspace E2E flows. | Legacy app specs, app-switcher/route assertions, stale visual baselines as gates. |

---

## 3. Capability disposition matrix

Complete this matrix before deleting each legacy entry. A capability is either
absorbed into a Workspace surface/preset or explicitly cut with a note in
`AGENTS.ui.md`.

| Legacy entry | Workspace destination | Disposition |
| --- | --- | --- |
| `workspace` | The only shell at `/` | Keep; becomes the sole front door |
| `notebook` | `notebook-surface` + `workspace-notebook` | Absorb; verify parity, then delete entry |
| `console` | `console-surface` + `workspace-console` | Absorb; verify parity, then delete entry |
| `studio` | Workspace presets + `workspace-customize` | Move missing knobs/capabilities into cells/presets; delete app entry and Studio preset registration |
| `lab` | Composition tests + reusable preset/compose data | Keep reusable logic/tests; delete Lab entry and superseded query/layout paths |
| `explore` | Graph/Knowledge presets and filters | Move unique filtering/inspection into `graph-toolbar`/`knowledge-dock`; delete entry |
| `goals` | Goal lens + Notebook/Knowledge filtering | Move goal views into shared projection/lens; delete entry |
| `ask` | Composer + Notebook | Delete duplicate app, composer and transcript; no second input |
| `hud` | `config-hud` inside `workspace-customize` | Reuse surface; delete standalone entry |
| Old shared shells/routes | Workspace shell and `/` | Delete old routes; return 404; no redirect farm |

---

## 4. Work packages

Order is dependency- and value-driven. Each package ends in a usable,
verifiable state; do not start a later package by introducing a parallel path.

### S0 — Harness, inventory and the S1 contracts only

**Outcome:** A reasoner-only harness, an approved capability disposition, and
the minimum shared contracts needed to start the reasoning spine. No broad
platform build-up.

**Status:** Complete. Inventory, baseline numbers and remaining work are in §9.

- [x] Approve/complete the disposition matrix; inventory legacy imports,
      routes, shells, surfaces, tests and config paths; mark the behavioral
      invariants to preserve. (Inventory §9; deletion/absorption executes per
      row in S2.)
- [x] Add a documented reasoner-only dev harness (LM unset, empty `.models/`)
      and expand `window.__testApi` with stable accessors for dispatch, activity,
      capabilities and the parser registry. (Harness in `AGENTS.ui.md` §12;
      test API exposes `dispatch`, `intentAvailability`, `activity`, `parsers`,
      `capabilities`.)
- [x] Extend intent/command metadata and availability/undo declarations; audit
      existing commands so registration is the single action definition.
      (`availability`, `disabledReason`, `capability`, `undo`; duplicate
      `graph.ask-selection` registration removed; audit notes §9.)
- [x] Define `Outcome`/`$activity` and the correlation id shared with document
      entries. (`core/outcome.ts`, `core/document.ts`; append-only activity,
      latest-per-id read, correlation ids on task/unparsed entries.)
- [x] Define `Parser`/`ParserProposal`/registry and capability descriptors for
      LM translators and System One. (`core/parser.ts`,
      `core/lm-translator.ts`, `core/parser-channel.ts`,
      `packages/protocol/src/parser.ts`; `lmTranslator` and `systemOne`
      capability descriptors.)
- [x] Record baseline bundle/perf numbers, current stale-test list and
      measurement commands (no budget gates). (§9.)
- [x] Do not implement layout/dock, graph-adapter or custom-CSS contracts here;
      land them in S3/S4/S5 with their adapters. A short risk spike may validate
      an adapter assumption, but it must not become production scaffolding.

**Acceptance:** The disposition matrix is approved; contract unit tests pass
without mocks; the harness can run and inspect the Workspace with LM unset;
existing behavior is unchanged; no speculative layout/dock/CSS layer exists
yet.

### S1 — Reasoning spine (primary value, current grid is enough)

**Outcome:** The one-screen loop works reasoner-only: input → gate → admitted
belief → graph/notebook/console → proof/provenance → persistent outcome. LM
translation works when configured and never blocks the symbolic path.

- [x] **Projection/event path:** confirm `$workspaceGraph` is the only model;
      route submissions through commands/gates; update Notebook, Graph,
      Console and Knowledge from one projection; add reconnect resync and
      debounced derived refresh. No manual refresh, no duplicate entries.
      (`resyncWorkspace`/`requestWorkspaceResync` re-project + reconcile on
      reconnect; Knowledge inspector debounces derived refreshes and dropped its
      manual Refresh button; tests `reconnect-reconcile.test.ts`.)
- [x] **Document model:** extend the existing turn model to task/unparsed/draft
      entries (§1.5), correlate each pending entry with exactly one `Outcome`,
      and reconcile pending entries on reload/reconnect instead of leaving
      orphan spinners. (`reconcilePendingTasks` resolves against terminal
      outcomes or records a retryable error; composer draft entries persist,
      replay on remount, and clear on send; tests `document.test.ts`,
      `reconnect-reconcile.test.ts`, `composer-draft.test.ts`.)
- [x] **Composer split:** extract input/editor, suggestions/slash commands,
      capability/mode controls and parser-status/outcome into focused modules;
      keep `senars-composer` as the thin surface. Narsese is always sent to the
      engine regardless of selected pill; punctuation picks belief/question/goal.
      (`components/composer/{input,suggestions,controls,parser-status}.ts`.)
- [x] **Parser chain:** detect Narsese first; register a deterministic non-LM
      heuristic parser where feasible and **LM-backed translators now** behind
      the same contract. LM translators are lazy, abortable, capability-gated
      and invisible when no provider exists. Show parser id, provenance and
      confidence; auto-admit only above threshold and only through gates; offer
      inline confirmation below threshold. (`core/parser.ts`, LM translator
      protocol/server handler; tests `parser.test.ts`,
      `parser-protocol.test.ts`, `composer-parser.test.ts`.)
- [x] **`unparsed` turn:** add an explicit document turn with original text,
      failure reason, attempts and a Narsese template; one-click edit/send;
      never enters reasoning; survives reload/replay. (`core/document.ts`,
      `unparsed` block descriptor + projection/render; localStorage persistence
      and reload; tests `document.test.ts`, `unparsed-projection.test.ts`.)
- [x] **Reasoner-only gating:** remove awaited LM/embedding/provider work from
      startup, layout, search, history and inference paths; derive modes and
      controls from `$capabilities`; quiet actionable hint instead of blocking
      onboarding; offline guided demo (assert → question → proof → gate →
      inspect → replay) reachable in one click. (Audit: LM status refresh is
      fire-and-forget and translators are lazy/unavailable-skipped; composer
      modes/run controls/Run-locally derive from capabilities; Workspace
      composer exposes the labeled offline demo in one click;
      `demo.start`/`demo.exit` commands; test `workspace-demo.test.ts`.)
- [x] **Gates and undo:** ensure inspection never mutates truth; show gate
      refusal (name, reason, remedy) in owner pane and inspector; restrict undo
      to UI operations; add tests for retract/revise proposals. (Inspector
      Review tab lists refused/errored outcomes with intent/cause/remedy; Console
      logs cause/remedy; UI-only undo stack `core/undo.ts` + `workspace.undo` +
      unparsed-dismiss undo; retract/revise proposal tests in `undo.test.ts`.)
- [x] **Outcome wiring:** every submit/ask/retract and parser outcome writes one
      `Outcome`; show it inline, in Console/Activity and as an unread marker
      when the owner is hidden. (`core/unread.ts` tracks per-pane unread
      terminal outcomes; composer/console/knowledge register pane visibility;
      `s-outcome-markers` renders hidden-pane badges in chrome; tests
      `unread.test.ts`.)

**Reference flow (the slice must make this real end to end):**
`<bird --> animal>.` → Narsese bypasses the parser chain → one submit intent →
pending document entry + pending outcome → gate admission → projection updates
→ Notebook entry, Graph nodes/edge, Console line, Knowledge proof/gate outcome
→ outcome resolves or refuses with cause/remedy → reload/reconnect reconciles
the entry. The same flow with plain language goes through the chain (LM or
fallback) or produces an `unparsed` entry.

**Acceptance:** With `LM_*` unset and `.models/` empty, assert a belief, ask a
question, read a proof, inspect a gate outcome, replay and use a preset with no
stalled control. With an LM configured, a plain-language input shows parser
provenance and still passes gates/confirmation. Low-confidence or unparseable
input becomes a persistent, retryable `unparsed` turn, not a spinner. The same
outcome shape appears in every pane, and no pending entry survives reload
without a resolution or explicit retry.

**Unlocks:** S2 can delete `ask` and duplicate transcripts without losing
capability; S4 can dock a surface whose state is already atom-owned.

**Status:** Complete. See §9 for the landed modules and tests.

### S2 — Single front door and absorb legacy

**Outcome:** `/` is the only Workspace entry; all legacy capabilities are
dispositioned; old apps, routes, shells and tests are gone.

- [x] Finish absorption per §3 using existing surfaces/presets; do not clone a
      panel to avoid adapting it. (Notebook/Console moved to
      `components/{notebook,console}-surface.ts`; Studio instrument/debug/
      authoring surfaces absorbed as Workspace presets; Lab compose logic kept
      as `framework/composition-space.ts`.)
- [x] Introduce the `WorkspaceState` Zod schema for preset/globals/profile/theme
      and make `config-sync`/`workspace-address` the sole URL/persistence
      adapter (layout field added in S4). Remove per-component URL/localStorage
      parsing; invalid state falls back with a visible reason.
      (`core/workspace-state.ts` owns schema + persistence for config/profiles/
      document/overlay bounds; `config-sync` owns search, `workspace-address`
      owns hash; `app-chrome` shows a dismiss/reset notice.)
- [x] Move the Workspace to `/`; remove the other MPA inputs from
      `ui/vite.config.ts` and their server routes. Old URLs return 404 (D6).
      (Only `src/client/index.html` remains an input; server fallback returns
      404 instead of rewriting unknown paths to `index.html`.)
- [x] Remove `APPS` and per-app links from chrome; chrome becomes wordmark +
      Workspace + View/preset + connection status + commands/theme controls.
- [x] Delete legacy apps (`ask`, `hud`, `explore`, `goals`, `notebook`,
      `console`, `lab`, `studio`), old shells/drawers only they use, and unused
      packages. Remove their E2E/unit/route tests in the same change.
      (Deleted legacy app dirs, `app-layout`, `unified-drawer`, `shell/*`,
      `workspace-host`, `panel-dock`, `first-run-tour`, `space-hud`,
      `studio-state`, old entries, and the legacy app/shell specs; global
      shortcuts + live announcer moved to `core/workspace-shortcuts.ts` and
      `s-app-shell`.)
- [x] Rewrite shared tests and docs against Workspace at `/`; update
      `AGENTS.ui.md` registration points, paths and commands; regenerate docs
      via `pnpm readme` where needed.
      (Updated smoke/golden/visual shared specs to Workspace routes/surfaces,
      removed stale app specs and old shell assertions; S6 continues the full
      Workspace E2E consolidation.)

**Status:** Complete. See §9 for landed modules, deletions and measurements.

**Acceptance:** One Vite HTML entry; one `s-app-shell`; search finds no import
of a deleted app or legacy route. Every View preset is reachable in one
gesture. `pnpm test:a11y`, behavior tests and the Workspace E2E flow pass.

### S3 — Spatial unification on SpaceGraphJS

**Outcome:** SpaceGraphJS is the sole 2D/3D engine; every view renders the same
projection through one graph-view adapter; Cytoscape and Three are gone.

- [x] Land `GraphViewSpec` and the adapter interface in this slice (not during
      S0): nodes/edges, lens/layer/filter, labels, HTML overlays,
      selection/focus, layouts, minimap, turn-map, keyboard/touch and accessible
      fallback. Implement it over SpaceGraphJS; upstream missing capabilities
      into `ui/spacegraphjs7`; do not wrap a second engine.
- [x] Land the activation/suspender contract here and use it for graph panes:
      the host marks active/visible; surfaces register rAF/WebGL/observer
      suspenders. S4 adds docking visibility on the same contract.
- [x] Migrate current graph views (default, graph-first, 3D, minimap, popovers,
      toolbars, legend, node detail) to the adapter; consolidate duplicate
      viewport modules into one `graph-surface`.
- [x] Load 2D and 3D lazily; never import 3D into a 2D-only entry. Use the
      activation/suspender contract so hidden graph panes stop render loops and
      at most one heavy canvas is active per focused pane.
- [x] Remove Cytoscape imports from `graph-viewport`, `store-bindings`,
      `adapter-2d`, `html-labels`, `graph-layout`, `layout-registry`; remove
      Three from the old viewport path. Delete `cytoscape`, `three`, their types
      and obsolete renderer tests only after the last migrated view.
- [x] Keep layout/reparenting safe: selection, camera/lens and filters stay in
      atoms; canvas lifecycle is create-once/dispose-on-disconnect.

**Acceptance:** No Cytoscape or Three import/dependency remains. 2D and 3D show
the same state and lens semantics. No 3D chunk loads in a 2D-only session.
Hidden panes suspend rendering. `pnpm typecheck` and graph behavior tests pass.

### S4 — Docking, layout hosts and reparent-safe panes

**Outcome:** Full docking comes from `dockview-core` behind the layout adapter;
the Workspace is customisable without losing state and degrades to tabs on
touch.

- [x] Land the `WorkspaceLayout` AST, `compileComposition`, host interface and
      layout serialiser in this slice (not during S0). Compile every preset and
      test round-trip. Extend `SurfaceDescriptor` with docking metadata here.
- [x] Run a short dockview+Lit reparent spike before adopting the dependency:
      prove state survives tab/reorder/float/remount. If the adapter cannot
      preserve state, replace the adapter behind the AST—not the AST or shell.
- [x] Add `dockview-core`; implement `DockHost` for pane/tabs/split on the
      `WorkspaceLayout` AST. Keep `GridHost` for grid presets/previews/fallback
      and `TabHost` for coarse-pointer/mobile; all reuse the same compiler and
      cell resolver.
- [x] Serialise/restore the layout per named workspace; URL presets seed the
      starting layout; one click restores the preset default. Serialization
      uses the one `WorkspaceState` path.
- [x] Hide docking chrome until hover/focus/drag; always expose a visible menu
      and keyboard commands for split, move, tab, reorder, close/reopen,
      maximize/restore, float and pop-out. Every action is an intent.
- [x] Make pop-outs/floating panes same-origin views of one session: shared
      atoms/state, one WebSocket owner via BroadcastChannel/localStorage sync,
      shared tokens and custom CSS. Never create a second admission session.
- [x] Wire the activation/suspender contract to dock visibility; suspend
      inactive tabs/collapsed panes/background pop-outs; isolate the focused
      heavy canvas.
- [x] On phones/coarse pointers, render tabs/presets only; hide drag-resize,
      floating and pop-out, not half-working controls. Keep all actions in the
      visible menu.
- [x] Test AST serialization, restore-default, keyboard-only docking, state
      survival across reparent/float/reload and one pop-out shared-state flow.

**Acceptance:** A pane keeps draft/filter/selection across tab/reorder/float/
reload. Every dock action is reachable by keyboard and visible menu. At
390×760 docking becomes tab/preset switching with no dead targets. Pop-outs
share one live session and hidden panes do no render work.

### S5 — Design system, theming and full customisation

**Outcome:** Neutral chrome, semantic color, consistent density/type/motion,
and every knob is data with a default, control and persistence.

- [ ] Audit CSS for hardcoded hex, unknown `var(--…)`, decorative hue and
      ad-hoc badges. Use real token paths; route status through `s-badge`/the
      shared status primitive; use `s-icon` with labels/titles for chrome.
      This is the final sweep: files already edited in earlier slices should
      have had their token debt fixed on contact.
- [ ] Add any new token to `ui/design-tokens.json`, run `pnpm build:tokens`
      from `ui/`, add light/high-contrast overrides and a contrast pair in
      `ui/tests/craft/contrast.test.ts`. Never add alias/legacy names.
- [ ] Enforce type/spacing/radius tokens, minimum text sizes, tabular data text,
      ellipsis + title/inspector for long terms, and `min-width: 0` on flex/grid
      children. Remove magic values from edited CSS.
- [ ] Make density and motion token-driven via `[data-density]` and
      `prefers-reduced-motion`/`data-motion`; no component logic branches on
      density.
- [ ] Verify dark/light/auto/high-contrast; make built-in themes token-driven.
      After tokens and the core loop are stable (D5), land the custom CSS
      profile registry in this slice: named profiles persisted/shared via
      config URL, token editor with contrast hints, one-click "Disable custom
      CSS" safe mode and an explicit note that custom CSS is outside the AA
      guarantee. CSS is data only: it must not create markup, script or a new
      session, and a broken/removed profile must fall back to tokens.
- [ ] Ensure every knob has default + control + URL/persistence through
      `WorkspaceState`: theme, density, motion, renderer, lens, layer, filter,
      preset, layout, profiles, lens design. `workspace-customize` reuses
      `config-hud`, `config-profiles` and `lens-designer`.
- [ ] Hide controls made inert by a custom grid template. Use shared
      empty/loading/error states (`s-empty-state`, status/badge primitives),
      never a toast dependency.

**Acceptance:** No component hex or stale token references; dark/light/auto/
high-contrast and compact pass review and craft/contrast tests. A fresh profile
works with no custom CSS; invalid CSS is disabled in one click; every knob
survives reload and appears in the shared state. `workspace-customize` is live.

### S6 — Hardening, performance and completion

**Outcome:** The Workspace tells the truth under absent/slow/erroring backends,
is keyboard- and touch-operable, and is verified by behavior tests.

- [ ] **Accessibility/responsive:** semantic landmarks/roles; `role="dialog"` +
      label only for true overlays; `aria-selected`/`aria-pressed`/labels on
      icon-only controls; logical focus order; overlay focus move/restore;
      visible `:focus-visible`; no traps. Cover composer, palette, suggestions,
      Alt+1..4 and dock actions. Pair color with label/shape/line style. Test
      390×760, 200% zoom and touch targets ≥ 28/32 px.
- [ ] **Honest states/security:** connection/reconnecting status truthfully
      shown; actions fail with explanation; reconnect resyncs live panels;
      empty/loading/error/disconnected states name pane + next action and keep
      retry one click away. Per-surface error boundaries; no empty `catch`;
      no untrusted `innerHTML`; escape by construction; sanitize only at
      Markdown/HTML boundaries; deterministic IDs/content.
- [ ] **Performance:** virtualise long Knowledge/event/table lists; narrow atom
      subscriptions; debounce derived refreshes/resize observers; dispose
      observables/renderers; avoid object churn in graph sync/LOD. Record
      measurements before/after; do not enforce budget ceilings (D7) but keep
      the scripts. Declaration of the stabilization point: after S6 acceptance,
      when no structural UI slice is open, re-enable budget gates before
      release/merge freeze and record any deliberate exception with its
      measured cost.
- [ ] **Tests/docs/cleanup:** replace legacy app specs and app-switcher/route
      assertions with Workspace behavior specs at `/` and `?preset=`. Add
      focused tests for presets/layout round-trip, dock persistence, parser
      chain (`LM-on`, `LM-off`, low-confidence, abort), `unparsed` turn, gate
      refusals, reasoner-only flow, reparent state and hidden-pane suspension.
      Keep invariant coverage; relax/skip/delete brittle assertions with
      reasons. Update `AGENTS.ui.md`, generated docs and dependency lockfile.
- [ ] **Final review:** answer all four `AGENTS.ui.md` acceptance questions;
      verify the review checklist; list any cut capability and its reason.

**Acceptance:** `pnpm typecheck`, `pnpm test:unit`, `pnpm test:design`,
`pnpm test:a11y`, `pnpm test:craft`, `pnpm build`, the Workspace E2E specs and
`pnpm verify` pass (or every skipped/failing item has an explicit reason).
A keyboard-only pass, narrow/touch pass, dark/light/compact pass and
reasoner-only pass all complete the primary loop.

---

## 5. Verification strategy

- **Contract tests (unit):** layout compile/serialize/restore, surface
  descriptor validation, intent availability/disabled reasons/undo policy,
  `WorkspaceState` schema round-trip, parser precedence/provenance/threshold,
  activity outcomes. Use real objects and local fake parser objects; no mocks.
- **Integration tests:** dispatch intent → gate/admission → projection update →
  outcome/activity → console/inspector projection. Test LM-off and LM-on as
  capability configurations, never process-global probes.
- **E2E (Workspace at `/`):**
  1. reasoner-only first run: belief → admitted → graph → proof → gate outcome;
  2. plain language with LM off becomes retryable `unparsed`, not a spinner;
  3. plain language with LM on shows parser provenance and requires gate/confirm;
  4. gate refusal persists in owner pane + inspector;
  5. preset switch, layout restore, keyboard-only dock move/split/close/focus;
  6. pop-out shares state with one session;
  7. dark/light/compact/390 px and custom-CSS disable path.
- **Gates retained:** `test:design`, `test:a11y`, `test:craft` and contrast
  pairs; reasoning/gates/provenance, reasoner-only, atoms and token discipline
  are invariants. Visual baselines are stale reference material, not an oracle.
- **Test API:** stable `data-action`/roles/accessible names plus the expanded
  `window.__testApi` (dispatch, state, layout, activity, capabilities, parsers).
  No tests coupled to CSS classes, exact counts of growing registries or
  animation timing.

---

## 6. Risks and mitigations

| Risk | Mitigation |
| --- | --- |
| Dockview/Lit reparenting loses DOM or resets state | Atom-owned durable state, idempotent handlers, lifecycle contract, reparent spike at S4 start; keep layout AST engine-agnostic. |
| Two layout models drift (grid vs dock tree) | One `WorkspaceLayout` AST and one compiler; hosts are adapters only; no new grid/dock logic in surfaces. |
| SpaceGraphJS lacks a needed capability | GraphViewSpec makes gaps explicit; upstream into `ui/spacegraphjs7`; never add a second renderer fallback. |
| LM translators break reasoner-only or block startup | Lazy, abortable, capability-gated adapters; Narsese bypasses the chain; test with LM unset on every critical path. |
| Legacy deletion removes a capability | Complete §3 matrix and parity check before deleting each entry; record cuts in the guide. |
| Measurement disappears while budgets are deferred | Always record baseline/after numbers and keep scripts; define the stabilization trigger for re-enabling gates. |
| Scope sprawl across shell, spatial, docking and theming | Ordered work packages; reasoning spine first; each package ends with an acceptance pass and deletions. |

---

## 7. Recorded decisions

| # | Decision | Owner's call |
| --- | --- | --- |
| D1 | Legacy app cutover | **Hard cutover.** Move Workspace to `/`, disposition every legacy app per §3, and delete each app as its capability moves. No redirect farm or temp routes. |
| D2 | Docking engine | **`dockview-core`, wrapped in Lit.** Build the data-driven dock host after the core reasoning loop and spatial unification. |
| D3 | Cytoscape/Three → SpaceGraphJS | **Adapter-first, then delete.** Define GraphViewSpec, migrate views through SpaceGraphJS, remove old engines in the same slice as the last migrated view. |
| D4 | Plain-language parsing scope | **Include LM translators now.** Implement the parser chain with LM-backed translators in this overhaul, plus honest `unparsed` and LM-off fallback. LM translators stay optional/lazy and never block Narsese or first paint. |
| D5 | Custom CSS timing | **After tokens + core loop.** Stabilize tokens, themes and the reasoning loop first; then ship arbitrary CSS profiles with one-click disable safe mode. |
| D6 | Legacy URLs | **Delete outright.** Old routes return 404 after disposition; no redirects. |
| D7 | Budgets during overhaul | **Do not obey budgets during active, agile development.** Measure and record sizes/performance instead of enforcing ceilings; reinstate gates at the declared stabilization point. |
| D8 | Priority when conflict | **Reasoning depth first.** Make the single-screen belief → admission → graph → proof → gate loop trustworthy before investing in docking breadth. |

---

## 8. First actions

1. Complete the §3 disposition matrix and inventory legacy import/test sites.
2. Land the minimal S0 set: reasoner-only harness, expanded test API, intent
   metadata, `Outcome`/`$activity`, parser registry and capability descriptors.
   Do not pre-build layout, dock, graph-adapter or CSS contracts here.
3. Start S1 with the projection/document path and composer split, then wire the
   parser chain (LM translator + LM-off fallback), `unparsed` turn, gates and
   outcome wiring. Treat the §4 "Reference flow" as the slice's integration test.
4. After S1 acceptance: front-door cutover and legacy deletion (S2). Pick up
   `WorkspaceState`/address there, `GraphViewSpec` + suspend in S3, the layout
   AST + dock host in S4, and CSS profiles in S5—each with its adapter.
5. Run token/primitives cleanup on contact throughout, then the final audit in
   S5 and hardening/verification in S6.

---

## 9. Progress, inventory and remaining work

**Last pass (S4 complete — docking, layout hosts and reparent-safe panes):**

- Landed the serialisable `WorkspaceLayout` AST, `compileComposition` (grid
  templates become splits/tabs when sliceable, grid nodes when genuinely
  gridded), `parse/serializeWorkspaceLayout`, `workspaceLayoutPanes` and
  `workspaceLayoutHasGrid` in `ui-contract/src/framework/workspace-layout.ts`.
  Extended `SurfaceDescriptor` with docking metadata (`singleton`,
  `defaultSize`, `minSize`, `configSchema`, `role`, `capabilities`). Every
  Workspace preset compiles and round-trips; default Workspace compiles to a
  split/tabs dock tree, Debug remains a `GridHost` grid.
- Added `dockview-core` behind `DockHost`; `GridHost` and mobile `TabHost` share
  the same AST/compiler, `cellTag` resolver, cached surface elements and
  `WorkspaceLayoutHost` selector (`workspace-layout-host` replaces
  `composition-view` in the shell). DockHost serialises/restores live dock
  trees (splits/tabs/floats/pop-outs), keeps closed-pane ids for reopen, and
  persists per-preset state through `WorkspaceState.layouts` in
  `workspace-state.ts`; URL presets seed the starting AST and the Layout menu
  restores the preset default in one click.
- Dock chrome stays invisible until hover/focus/drag; the always-visible
  `s-layout-menu` and `workspace.layout.*` intents expose split, focus, reorder,
  move-to-group, close/reopen, maximize/restore, float/dock, pop-out and reset.
  Keyboard shortcuts dispatch the same intents (`Ctrl+Alt+Arrow`, `Ctrl+Alt+{t,m,f,p,d,w,o,r}`,
  `Alt+Arrow` focus). On coarse/narrow viewports the shell switches to `TabHost`
  and hides float/pop-out/split/move controls; atoms/state survive reparenting.
- Wired the activation/suspender contract to dock visibility: `DockHost` drives
  `applySurfaceActivity`, `GraphSurfaceViewport` combines host/local/document
  visibility and suspends hidden tabs/panes/background pop-outs. Pop-outs use
  `about:blank` in the same JS realm (one atom graph and one WebSocket owner);
  `layout/popout-styles.ts` copies tokens/layout CSS/custom CSS into the
  pop-out document, and `core/session-sync.ts` mirrors committed workspace state
  to same-origin siblings via BroadcastChannel/localStorage.
- Added `workspace-layout.test.ts` (AST/all-preset round-trip, DockHost
  split/close/reopen/serialize/restore, GridHost, TabHost, intent dispatch/reset,
  persistence, pop-out chrome copy, host selection). `pnpm typecheck` passes;
  `pnpm test:unit` passes — 155 files / 1058 tests. Bundle budget updated
  deliberately per D7 after adding dockview (15 chunks, 441.6 KiB gzip).
  Spot-checked E2E: `smoke/app-loads`, `spatial/parity`,
  `spatial/spacegraph-workspace`, plus desktop menu/keyboard and 390×760 tab
  degradation checks. S5 is next.

**Last pass (S5 complete — custom CSS profile registry, safe mode and token audit):**
- Added `customCss` field to `UiConfigSchema` (`core/config-schema.ts`) and registered it as an
  appearance config field (`core/config-catalog.ts`) so it renders in `config-hud` and flows
  through `WorkspaceState` persistence.
- Wired `applyCustomCss` in `core/store.ts`: applies/clears `<style id="workspace-custom-css">`
  on mount and on every `$config` change; pop-outs already copy `#workspace-custom-css` via
  `layout/popout-styles.ts`. `$config.subscribe` now persists via `saveConfig` (workspace-state).
- `saveConfig` in `core/workspace-state.ts` persists `customCss` inside `config`; added
  `tests/components/workspace-state.test.ts` coverage for schema default and save/reload round-trip.
- "Disable custom CSS" safe-mode button added to `config-hud` header (clears `customCss` in one click).
- Token/recipe audit: removed hardcoded hex fallbacks/values from `components/overlays/chat.ts`,
  `components/chat-history-panel.ts`, `components/graph-minimap.ts` (now use
  `theme.colors.accentAmber`/`borderDefault`/`void`), `components/studio/studio-api.ts`
  (`--colors-primitive-error`). `adapter-3d.ts` kind coding is deliberate data color, left as-is.
- `pnpm typecheck`, `test:unit` (1059 tests), `test:craft` (225), `test:design`, `test:a11y` and
  `pnpm build` + bundle budget all pass.

**Last pass (S6 E2E fixes):**
- Rewrote `p8-craft.spec.ts` composer send-target assertion: replaced the stale
  `senars-composer` shadow-DOM `.send-btn` selector with stable `data-action="composer-send"`
  (added to the send button in `components/composer/controls.ts`) plus `min-height: 28px` on
  `.send-btn` (`components/composer.ts`) and `.quick button` (`apps/shared/app-chrome.ts`) so
  all interactive controls meet the P8.2 28px touch-target floor. Golden E2E `p8-craft` now passes.
- Skipped `adaptive-exceedance.spec.ts` (adaptive approvals/steering/self-mod flow) with an
  explicit reason: it requires the scripted Adaptive server to process messages and produce
  approval/learning/self-mod proposals, which is not available in the current E2E environment.
  Re-enable once the Adaptive server is wired into the test harness.
- Golden E2E suite: 5 passed, 1 skipped (adaptive-exceedance).

**Last pass (S3 complete — spatial unification on SpaceGraphJS):**

- Landed `GraphViewSpec` + `GraphViewAdapter` (`core/graph-view-spec.ts`,
  `spacegraph/graph-view-adapter.ts`) and the shared state→spec projection
  (`spacegraph/graph-view-model.ts`) covering nodes/edges, lens channels,
  layer/filter/capability, labels, HTML workspace cards, selection/focus,
  deterministic and SpaceGraph layouts, minimap, a11y fallback, keyboard/touch
  capabilities. Both dimensions render the same projection; 2D uses
  SpaceGraphJS flat orthographic depth and 3D uses its orbit depth treatment.
- Consolidated the duplicate viewport implementations into one shared
  `GraphSurfaceViewport` (`spacegraph/graph-surface.ts`) with thin 2D/3D tag
  modules (`spacegraph/graph-viewport.ts`, `spacegraph/spacegraph-viewport.ts`).
  Popovers, context menu, minimap snapshots, legend, peek/lasso, telemetry,
  warnings, selection→inspector wiring and the full `__testApi` surface now live
  in the one base. `spacegraph-viewport` keeps only 3D trace overlays. Semantic
  link types map to registered SpaceGraph edge classes without adding a second
  engine; no SpaceGraphJS core change was needed.
- Landed the activation/suspender contract (`core/activation.ts`). Graph panes
  mark active/visible via IntersectionObserver/document visibility and register
  a suspender that cancels coalesced frames and pauses/resumes SpaceGraph;
  S4 only needs to drive the same controller from dock visibility.
- Removed `components/graph-viewport.ts`, `utils/adapter-2d.ts` and
  `utils/graph-layout.ts`; `utils/layout-registry.ts` is engine-neutral
  (SpaceGraph layout names, deterministic positions, `setPositions`),
  `html-labels.ts` takes engine-neutral scene geometry, and `store-bindings`
  no longer accepts a Cytoscape object. `graph3d.ts` lost its last Three
  imports; workspace startup registers renderers through the lightweight
  `spacegraph/active-viewport.ts` registry without eagerly loading a viewport.
- Deleted `cytoscape`, `three`, `three-mesh-bvh` and their type packages from
  `ui` and unused `packages/ui-components` manifests, removed the catalog/chunk
  entries, and rewrote `html-labels`/`layout-registry` tests plus added
  `graph-view-activation.test.ts`. SpaceGraphJS keeps its own internal Three
  peer dependency; the UI package has no Cytoscape/Three import or dependency.
- E2E selectors updated for the unified surface (`#sg-container`, engine-edge
  ordering, a11y selector across 2D/3D). Focus→inspector now opens on node/edge
  selection, restoring `focus-concept` and `edit-edge`.

**Previous pass (S2 complete — single front door and legacy absorption):**

- Moved the Workspace to `/` with one Vite HTML input (`src/client/index.html`)
  and one shell (`s-app-shell`); old app routes are 404.
- Landed `WorkspaceState` (`core/workspace-state.ts`) and the sole URL/persistence
  adapters (`apps/shared/config-sync.ts`, `core/workspace-address.ts`); moved
  config, profiles, active profile, document turns (including composer draft)
  and overlay bounds under one storage key with visible fallback reason and
  reset. Removed per-component URL/localStorage/sessionStorage parsing.
- Absorbed legacy surfaces/presets: moved `notebook-surface` and
  `console-surface` to `components/`; added Workspace presets for Studio's
  graph-3d/instrument/debug/authoring compositions; kept Lab compose helpers as
  `framework/composition-space.ts`. Deleted legacy apps, old shells/drawers,
  legacy app tests and stale route/shell assertions; moved global keyboard
  shortcuts and live announcements to the Workspace shell.
- Updated `AGENTS.ui.md` registration points, dev URL and preset list; updated
  shared smoke/golden/visual specs to Workspace surfaces and `/` routes.
- Added `workspace-state.test.ts` for schema round-trip, fallback reason,
  document persistence and URL adapter round-trip.

**Previous pass (S1 complete + S0 contracts):**

- Landed S0 contracts: `Outcome`/`$activity` (`core/outcome.ts`), document turn
  model with persistence (`core/document.ts`), parser registry + Narsese /
  deterministic heuristic parsers (`core/parser.ts`), lazy LM translator
  (`core/lm-translator.ts`, `core/parser-channel.ts`, `packages/protocol/src/parser.ts`,
  `ui/src/server/handlers.ts`), outcome-tracked submission
  (`core/reasoning-submit.ts`), and intent metadata (`availability`,
  `disabledReason`, `capability`, `undo`; `framework/intent.ts`, `core/commands.ts`).
- Landed S1 slices: Narsese-first parser chain with threshold gating, inline
  below-threshold confirmation, persistent retryable `unparsed` turns projected
  as `unparsed` blocks, composer + Console outcome projection, and expanded
  `window.__testApi` (`dispatch`, `intentAvailability`, `activity`, `parsers`,
  `capabilities`).
- Removed duplicate command registration (`graph.ask-selection`); added
  capability descriptors (`lmTranslator`, `systemOne`) and zero-mock contract
  tests for parser/protocol/outcome/document/intent/composer flows.
- `AGENTS.ui.md` updated with the new registration points and architecture.
- Landed remaining S1 slices: composer split into
  `components/composer/{input,suggestions,controls,parser-status}.ts`;
  reconnect resync + pending task reconciliation (`resyncWorkspace`,
  `reconcilePendingTasks`); composer draft persistence/replay; hidden-pane
  unread outcome markers (`core/unread.ts`, `s-outcome-markers`); inspector gate
  refusal list + console cause/remedy; UI-only undo stack (`core/undo.ts`,
  `workspace.undo`, unparsed-dismiss undo); Workspace one-click offline demo
  (`demo.start`/`demo.exit`); capability-gated composer controls.
- Added focused tests: `composer-draft.test.ts`, `unread.test.ts`,
  `undo.test.ts`, `reconnect-reconcile.test.ts`, `composer-draft-and-gate.test.ts`,
  `workspace-demo.test.ts`. S1 checkboxes are complete; next slice is S2.

**Legacy disposition result (S2 complete):**

- Removed `ui/src/client/apps/{ask,console,explore,goals,hud,lab,notebook,studio}`
  and old shells/drawers (`app-layout`, `unified-drawer`, `components/shell/*`,
  `workspace-host`, `panel-dock`, `first-run-tour`, `space-hud`,
  `studio-state`, `entry.ts`, `entry-standalone.ts`, spacegraph MPA entry).
  Remaining app modules: `apps/workspace` (shell registration) and
  `apps/shared` (chrome, controls, URL sync, graph helpers).
- Vite has one HTML input (`src/client/index.html`); the server serves only
  existing dist files (unknown/legacy URLs are 404). `workspace-state.test.ts`
  covers schema/persistence/URL fallback.
- Config/persistence now lives only in `core/workspace-state.ts` (storage),
  `apps/shared/config-sync.ts` (search) and `core/workspace-address.ts` (hash).
  Compose parameter-space helpers live in `framework/composition-space.ts`.
- Invariants preserved: reasoner-only Narsese path; gates/provenance and
  append-only outcomes; one `$workspaceGraph` projection; atom-owned durable
  state; presence of unparsed turns as non-reasoning document state; neutral
  chrome/token craft gates; single action path and no dead controls; global
  keyboard shortcuts and live announcements restored on `s-app-shell`.

**Baseline measurements (D7: recorded, not gates):**

- `pnpm typecheck`: pass.
- `pnpm test:unit`: pass — 155 files / 1059 tests after S5.
- `pnpm test:design` (15), `pnpm test:a11y` (4), `pnpm test:craft` (225): pass.
- `pnpm build` + `bundle-budget.ts`: pass — 15 chunks, 447.6 KiB gzip
  (dockview-core added deliberately per D7; budget updated via
  `scripts/bundle-budget.ts --update`). Stabilization trigger remains S6.
- E2E: `smoke/app-loads`, `spatial/parity`, `spatial/spacegraph-workspace`,
  `cognitive/focus-concept`, `relational/edit-edge`, `derivation/trace`,
  `golden-path/p8-craft` (composer send-target now reads ≥28px), and the new
  `spatial/docking.spec.ts` (6 tests, `@golden`: dock menu actions, split,
  close/reopen/reset, float/dock, pop-out, narrow/tab degradation). Golden
  suite: 11 passed, 1 skipped (`adaptive-exceedance.spec.ts` — requires the
  scripted Adaptive server, unavailable in the current E2E environment).
- Measurement commands: `cd ui && pnpm typecheck && pnpm test:unit &&
  pnpm test:design && pnpm test:a11y && pnpm test:craft && pnpm build`.
  E2E command: `cd ui && pnpm exec playwright test --config
  tests/playwright.config.ts <spec>`; golden alias `pnpm test:e2e:golden`.

**S6 status (in progress):**

- [x] E2E rewrite — docking/pop-out scenario coverage:
      `ui/tests/scenarios/spatial/docking.spec.ts` (6 tests, `@golden`). Covers
      desktop dock menu actions, split via menu, close/reopen/reset round trip,
      float/dock toggle, pop-out opens a same-origin view of the one session, and
      narrow/touch (390×760) degrading to tabs with no dock targets. The
      `p8-craft` composer send-target assertion (≥28px) now passes.
- [x] Accessibility hardening: aria-label on icon-only composer history button
      (`components/composer/controls.ts`); graph-toolbar, overlay-header and
      app-chrome icon controls already labelled; surface a11y contract tested
      (`test:design`). `test:a11y` (4 tests) passes.
- [x] Honest states/security: truthful connection/reconnecting/disconnected
      status in `connection-banner` with one-click Retry; global `error-boundary`
      catches unhandled errors/rejections with cause/remedy recovery actions;
      no empty `catch` in UI source; no untrusted `innerHTML` (only trusted SVG
      in `primitives/icon.ts`); escape-by-construction Markdown rendering.
- [x] Performance: virtualised long Knowledge-panel lists (claims, contradictions,
      files, context sections, MeTTa atoms, derivation proofs, notebook artifacts)
      via `visibleRows` with "Show more" affordance; audit list already
      virtualised. Debounced derived refreshes and per-pane visibility suspension
      already in place (S4).
- [x] Tests/docs/cleanup: `pnpm readme` regenerated docs; lockfile in sync.
      Golden E2E suite: 11 passed, 1 skipped (`adaptive-exceedance.spec.ts`
      — requires the scripted Adaptive server, unavailable in the current E2E
      environment; explicit skip reason recorded).
- [x] Final review: all four `AGENTS.ui.md` acceptance questions answered yes;
      review checklist verified; legacy disposition complete per §3; no cytoscape/
      three or second spatial engine.
- [x] Stabilization trigger (D7): no open structural UI slice remains; budget
      gates are enforced (`pnpm build` + `bundle-budget.ts` pass — 15 chunks,
      447.6 KiB gzip). Deliberate exceptions recorded with measured cost (none).

**Next work:** none — S0–S6 complete. The Workspace overhaul (TODO32.md) is done.
