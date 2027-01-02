# TODO39.md — SeNARS UI refinement iterations and remaining work

> Active remaining work is tracked in `TODO40.md`.

**Goal:** Take the now-complete capability surface (TODO38) and run deliberate,
reversible refinement iterations before further feature expansion: cleanup,
componentize, collapse functional redundancies, then bounce UI findings back into
Core refactoring suggestions. Keep the Workspace working generally and loosely;
bundle-size optimization stays deferred until several refinement iterations land.

Read with `AGENTS.md`, `AGENTS.ui.md` (especially §7 Architecture, §12 Workflow,
Agile UI testing, and the High-level IDE Development Methodology), and
`TODO38.md` for the completed capability handoff.

> **Bundle-size policy:** bundle tools/caps/reports were removed in TODO38
> Session 18. Do **not** reinstate checks, caps, or chunk optimization during
> TODO39. Revisit only after multiple refinement iterations collapse redundancy.

> **Visual policy:** visual pixel capture is explicit and milestone-driven, not
> a routine development gate. Use semantic tests during iteration; refresh and
> review screenshots when requested or at the end of a meaningful iteration.

> **Post-bundle direction (current):** bundle-size work is frozen. Focus on
> establishing missing functionality, compartmentalizing modules, and
> consolidating duplicate paths through refactoring.

---

## 1. Handoff state (TODO38 complete)

- TODO38 closed capability coverage P0–P17 plus R1:
  - Logic workbench, oracle gateway/health, capability map, command parity.
  - Read-only autonomy/self/learning/RLFP/loop/analysis/RL/focus/faculty/NL/
    premise/schema/transport inspectors.
  - Browser-safe arcade including `conversation` and `metagame`.
  - MeTTa runtime definitions/rewrite traces; `ReductionPipeline` unified.
  - Capability summary: **154 UI-wired / 0 protocol-ready / 1 CLI-only /
    0 missing probe** (`analyzer.constants`).
- Visual verification:
  - 60 visual cells passed in an explicit capture pass.
  - Grid-area naming fixed past nine cells (`a`–`z`, `aa`, …); the 13-panel
    `workspace-systems` overlap is resolved.
  - Representative screenshots regenerated; `workspace-systems` and
    `adaptive-knowledge-curation` refreshed.
- Semantic verification at handoff:
  - UI `pnpm typecheck`, `pnpm test:unit` (176 files / 1293 tests),
    `pnpm test:design` (17), `pnpm test:a11y` (4), `pnpm test:craft` (314),
    `pnpm generate:visual-cells:check`, `pnpm build`.
  - Root `pnpm typecheck`, capability map/inventory checks, capability gate,
    metta suites, game registry/property suites.
- Known unrelated test debt at handoff: root `tests/nar/todo17b-bounded.test.ts`
  D17 (`Memory.recordRevision` missing). Resolved after handoff; the file passes
  (9 tests, verified 2027-01-02).

---

## 2. Findings and targets

### 2.1 Concrete defects / stale cleanup items

- `packages/oracles/src/engines/metta.ts` hand-maps MeTTa atom kinds in
  `atomToJson`; the numeric cases are misaligned with `AtomKind` (String=3,
  Expression=4, Grounded=5). Replace hand-coded case numbers with `AtomKind` /
  shared MeTTa atom JSON conversion.
- `rollup-plugin-visualizer` remains in `ui/package.json` devDependencies even
  though TODO38 removed its only import; remove when touching package cleanup.
- `AGENTS.ui.md` has stale bundle-budget wording/checklist references after
  TODO38 deleted the tooling; reconcile the guide with the deferred policy.
- Root D17 failure (`Memory.recordRevision`) remains; fix if low-risk or
  quarantine with an explicit skip reason/follow-up marker.
- `ui-contract` exports compiled `dist` while UI aliases resolve `src`; keep the
  package build/typecheck path coherent when touching contracts.

### 2.2 Remaining capability / product work (deferred, not expansion blockers)

- `analyzer.constants` remains `CLI-only` as a shared helper. Keep it honest;
  only wire a UI consumer if a real report/decision needs it.
- Detached transports (`transport.cli/irc/mcp/stdio`) are listed by the transport
  inspector but unavailable in the UI-server process. Live probing needs a real
  bridge/service contract, not a UI-only mock.
- MeTTa definitions persist only per server-session browse runtime; no rule-list
  or reset protocol/UI exists yet. Add only with a real workflow.
- `workspace-systems` is correct but dense at 13 panels in a 4×4 grid; consider
  grouped/tabbed presentation after extraction, with dark/light/narrow review.
- Visual matrix may need focused cells for refactored/high-value surfaces
  (including dark/light/narrow/phone states) without duplicating coverage.

### 2.3 Duplication / componentization hotspots

| Hotspot | Current shape | Target |
|---|---|---|
| `ui/src/client/components/instrument/systems-panels.ts` | ~1125 lines, 13 panels, repeated `renderHead`/pending/unavailable/empty blocks; manual `watchStatus` despite `SurfaceComponent` descriptor bindings | split by subsystem groups; reuse descriptor bindings/snapshot/test API; shared availability/empty helpers |
| `ui/src/server/systems-service.ts` | ~1116 lines, repeated availability/reason + live `*Like` adapters | split by domain modules; shared availability/normalize helpers; keep `createSystemsService()` API |
| Protocol/status plumbing | 13 `*.status`/`*.statusListed` frames, client defs, atoms, store-binding cases, server handlers | evaluate one typed status-registration seam that keeps explicit zod schemas and auditable handler coverage |
| Knowledge/MeTTa engines | `ReductionPipeline` is unified, but `PatternMatcher`, EGraph rewrite, oracle Atom JSON, and runtime parsing still overlap | reuse one MeTTa atom serialization/conversion seam and prune or repurpose unused helpers |
| UI contract/renderer | pure layout/registry helpers shared across UI | keep pure/tested; reuse existing `composition-view`, registry factory, and `SurfaceComponent` contracts rather than new frameworks |

### 2.4 Efficiency and resourcefulness rules

- **Reuse before invent:** `SurfaceComponent` descriptors/bindings, shared
  primitives (`s-empty-state`, panel/toolbar/badge), `defineSurface`,
  `createRegistry`, `composition-view`/layout templates, protocol single-source
  specs, capability map, and the visual matrix already exist; extend those.
- **Smallest useful seam:** extract when at least two real call sites exist;
  never add a generic framework for one/two uses or hide wire shapes behind
  opaque generation.
- **One iteration = one shippable, revertible change set.** Do not mix broad Core
  refactors with UI cleanup. Keep semantic gates green at each commit.
- **No behavior regression:** preserve all current inspector fields/actions,
  explicit unavailable reasons, URL presets, reasoner-only paths, accessibility,
  and capability-map honesty. Small fixes may expand correctness (e.g. oracle
  expression serialization).
- **Tests serve design:** relax/remove brittle presentation assertions; keep
  behavior, gates, provenance, and a11y invariants.

---

## 3. Iteration plan (ordered, independently shippable)

### Iteration 1 — Recon + low-risk cleanup and defect fixes
**Why first:** improves correctness and removes known noise without risky moves.
- [x] Build a duplication/stale-change inventory from the hotspots above; verify
  each candidate with file references before editing.
  - Confirmed: oracle `atomToJson` had stale numeric cases; `ui/package.json`
    visualizer unused while `packages/ui-components` still uses it; `AGENTS.ui.md`
    referenced removed `ui/scripts/bundle-budget.ts`; D17 test called removed
    `Memory.recordRevision`; grid-area regression test already present in
    `ui/tests/components/composition.test.ts`.
- [x] Fix `MettaOracle.atomToJson` using `AtomKind`/shared conversion; add tests
  for symbol, number, string, expression, variable, grounded results.
  - Added `atomToJson` + `MeTTaAtomJson` in `packages/metta/src/types/ast.ts`;
    oracle now reuses it. Tests: `tests/unit/oracles/metta-atom-json.test.ts`.
- [x] Remove unused visualizer devDependency if `pnpm install` lockfile churn is
  acceptable; otherwise note why deferred.
  - Removed from `ui/package.json`; lockfile trimmed only that importer entry
    (dependency retained for `packages/ui-components`).
- [x] Reconcile `AGENTS.ui.md` bundle wording/checklist and any stale TODO38
  references; keep `TODO39.md` as the live plan.
- [x] Fix or skip/quarantine root D17 test with explicit reason.
  - Rewrote D17 Memory test to exercise public `addTask` revisions +
    `getRevisionHistory` cap; no skip needed.
- [x] Add/keep regression tests for the grid-area naming fix and `>9` layouts.
  - Existing test in `ui/tests/components/composition.test.ts` verified.
- **Exit:** focused tests + root/UI typecheck green; no UI layout behavior change
  beyond defect fixes; update notes. (Done: oracle/revision/grid tests + root/UI
  typecheck green.)

**Progress:** Iteration 1 complete.

### Iteration 2 — Systems cluster componentization
**Why next:** biggest concentration of repeated UI/server code with existing
tests and a visual cell already covering it.
- [x] Split `systems-panels.ts` into focused modules (e.g. autonomy/self/learning,
  loop/analysis/RL, focus/faculty/NL, premise/schema/transport) or a small
  directory with an index that preserves surface registrations.
  - `ui/src/client/components/instrument/systems-panels.ts` is now the
    registration/re-export index; panels live in `instrument/systems/` grouped
    as autonomy-self-learning, loop-analysis-rl, focus-faculty-nl, and
    premise-schema-transport, plus shared `base.ts`.
- [x] Replace per-panel manual status watching with existing `SurfaceComponent`
  descriptor `bindings` where it reduces code and exposes snapshot/test state;
  preserve `connectedCallback` request-on-mount behavior.
  - Removed per-panel `watchStatus`; descriptors declare `bindings`; added
    snapshot API test in `systems-panels.test.ts`.
- [x] Extract a tiny shared panel shell/helper for head/detail + refresh +
  loading/unavailable body; do not hide panel-specific content.
  - `SystemsPanelBase.renderUnavailable` reuses shared `availabilityEmpty`;
    `renderHead`/`renderPending` remain in `base.ts`.
- [x] Split `systems-service.ts` into domain modules + shared availability/reason
  helpers; keep exported `createSystemsService`/`systemsService` surface stable.
  - `ui/src/server/systems/`: `types.ts`, `helpers.ts`, `autonomy-self.ts`,
    `learning.ts`, `loop-analysis.ts`, `rl-focus.ts`, `faculty-nl-premise.ts`,
    `schema-transport.ts`; `systems-service.ts` keeps API + re-exports.
- [x] Preserve all `data-action`/accessibility/tests; update tests only for
  moved seams or relaxed presentation coupling.
- **Exit:** modules under responsibility target where practical; UI unit/design/
  a11y/craft green; targeted systems/arcade/capability screenshots reviewed
  explicitly at milestone.
  - UI unit/design/a11y/craft, generate:visual-cells:check, UI build, root/UI
    typecheck green. Screenshot milestone review remains for Iteration 5.

**Progress:** Iterations 1–2 complete.

### Iteration 3 — Collapse status/protocol wiring redundancies
**Why next:** after panel/service boundaries are clear, the repeated per-subsystem
registration is easy to see and collapse safely.
- [x] Prototype one typed status-channel descriptor/registry covering protocol
  spec, client atom, store binding, server handler mapping, and surface request
  type; keep zod schemas explicit and type inference intact.
  - Added `ui/src/shared/systems-status.ts` (channel descriptors with explicit
    protocol msg schemas + label/id-derived request/listed types) and
    `ui/src/client/core/systems-status.ts` (atom bindings + listed-type lookup).
- [x] Migrate a small pair of status frames first; verify parity tests and real WS
  round-trips before migrating the rest.
  - Migrated through the descriptor table across all 13 systems channels;
    direction/parity/handler tests and the real WS round-trip test pass.
- [x] Remove redundant manual switch/import boilerplate only where the seam
  improves clarity; retain a single failure mode for handler coverage.
  - Removed 26 manual protocol-def entries/imports, 13 store-binding switch
    cases/imports, 13 server mapping lines, and manual panel request-type
    strings; `STATUS_HANDLERS satisfies Record<SystemsStatusId, ...>`.
- [x] Reuse the same availability/normalization helpers from Iteration 2.
- [x] Re-evaluate whether generation is worthwhile; if not, record the decision
  and keep the smaller helpers.
  - No code generation: the shared descriptor table + typed derived keys is
    smaller, explicit and auditable.
- **Exit:** fewer duplicated bindings with identical wire behavior; protocol
  direction/handler/WS tests green; no generated-file drift. (Done.)

**Progress:** Iterations 1–3 complete. One full UI unit run hit a flaky
`oracle-gateway` timeout; the test passes in isolation and on rerun.

### Iteration 4 — Resourceful unification across MeTTa, knowledge and contracts
**Why next:** removes remaining engine/UI duplication identified during work,
without starting a broad Core rewrite.
- [x] Unify MeTTa atom formatting/JSON conversion shared between oracle, runtime
  and UI server; replace `atomToJson` hand-cases with `AtomKind` handling.
  - `packages/metta/src/types/ast.ts` now exports `atomToJson`/`MeTTaAtomJson`
    and `atomToString`; oracle and `MettaEngine` reuse them. Parser, JIT and
    stdlib use `AtomKind`/type guards instead of numeric kind literals. UI
    server knowledge artifacts operate on NAR belief strings, not AST atoms, so
    no duplicate converter remained there.
- [x] Audit `PatternMatcher`/`ReductionPipeline`/`EGraph` seam: reuse where
  possible; delete or explicitly mark unused helpers if no consumer exists.
  - `PatternMatcher` had no consumers/tests and was removed with its export.
    `ReductionPipeline` stays the single reduction path; `EGraph` stays for the
    bounded D17 test and its exported rule seam.
- [x] Check knowledge surfaces (`knowledge/shared.ts`, `metta.ts`, tabs/refresh)
  for repeated query/watch/render scaffolding and extract only real shared pieces.
  - Audited: all knowledge panels already extend `KnowledgeSurfaceBase`, which
    owns refresh coalescing, active-only work and the panel shell; no new seam
    was justified.
- [x] Keep `ui-contract` layout/registry helpers pure; add boundary/overflow tests
  (grid >9, rootless/custom areas) and verify `pnpm --dir ui-contract build`
  / typecheck coherence.
  - Added `cellAreaNames` collision avoidance; tests cover mixed explicit/auto
    areas, explicit custom templates, rootless compositions and >26 grid cells.
    `ui-contract` build/typecheck pass.
- **Exit:** one implementation per serialization/reduction concept; focused and
  full UI suites green; capability inventory/map fresh after export changes.
  - Focused metta/oracle/UI suites pass; `capability:map:check`,
    `capability:inventory:check` (regenerated inventory) and `capability:gate`
    pass. Full UI unit remains burdened by the flaky parallel oracle test noted
    above.

**Progress:** Iterations 1–4 complete.

### Iteration 5 — Bounce findings into Core suggestions + milestone review
**Why last in the loop:** collect evidence from executed refactors and decide
whether another iteration or larger Core plan is warranted.
- [x] Write concrete Core refactoring suggestions (not vague wishes): availability
  contracts, backend snapshot getters, MeTTa engine seams, protocol status
  origins, with file references and risk notes.
  - **Availability contracts:** `ui/src/server/systems/types.ts` and
    `systems/helpers.ts` repeatedly coerce optional runtime/backend methods into
    availability + reason shapes. Core should expose a small readonly
    inspection-snapshot/availability interface (or typed getters) so UI modules
    stop encoding fallback reasons against `*Like` casts. Risk: changing fallback
    wording breaks honesty assertions; keep additive getters first.
  - **Backend snapshot getters:** `ui/src/server/systems/types.ts` defines
    `AutonomyRuntime`, `ReasoningRuntime`, `RlfpLike`, `FocusBagLike`, etc., and
    domain modules cast to them. Promote the real subset to typed optional
    getters on the NAR/backend contract (`packages/agent`/`packages/nar`).
    Risk: many test stubs implement partial runtimes; migrate in small batches.
  - **MeTTa engine seams:** `packages/metta/src/types/ast.ts` now owns
    `atomToJson`/`atomToString`; `packages/metta/src/ipc/protocol.ts` still
    duplicates the AST shape with valibot numeric literals, and `EGraph` is
    currently consumed only by the bounded D17 test. Share one AST JSON schema
    seam for IPC and either wire `EGraph` into a real rewrite path or keep it
    explicitly test-scoped. Risk: IPC wire compatibility; keep schema parity
    tests before changing the envelope.
  - **Protocol status origins:** `ui/src/shared/systems-status.ts` is the single
    UI descriptor origin, but protocol schemas live in
    `packages/protocol/src/systems.ts`. Move channel ids/request/listed schema
    metadata into protocol exports (keep presentation labels in UI) so
    server/client/CLI share the origin. Risk: protocol package should not absorb
    UI labels or store atoms; keep the seam data-only.
- [x] Implement only low-risk Core helper extractions justified by UI tests; defer
  broad Core changes to a separate plan.
  - Done: shared `MeTTaAtomJson`/`atomToJson`/`atomToString` in
    `packages/metta/src/types/ast.ts` (oracle, runtime, tests); broad Core
    changes above remain a separate plan.
- [x] Run full semantic gates; optionally expand/prune visual cells for
  refactored surfaces.
  - Root/UI typecheck, UI design/a11y/craft, generate:visual-cells:check, UI
    build, focused metta/oracle/server suites, capability map/inventory/gate all
    pass. Full UI unit has a known flaky parallel `oracle-gateway` timeout;
    `tests/server` and isolated oracle runs pass. `workspace-systems` visual
    comparison passes unchanged.
- [ ] Request/perform explicit screenshot refresh for milestone review (dark,
  light, narrow/phone, Systems density) — tracked in `TODO40.md` Workstream D.
  - `workspace-systems` comparison passed against existing baseline; no visual
    delta found. Full dark/light/narrow milestone refresh is deferred until
    explicitly requested (visual policy: milestone-driven, not routine).
- [x] Decide next loop: another refinement iteration, new feature plan, or
  finally bundle-size measurement/optimization.
  - Decision: TODO39 refinement loop complete through Iteration 4; next work is
    the deferred backlog (start with bundle-size measurement/optimization in a
    new plan, without re-adding caps/gates preemptively). Run the full visual
    milestone review when requested.

**Progress:** Iterations 1–4 complete; Iteration 5 suggestions/gates complete.
Iterations 6–8 landed measured bundle-size passes.

### Iteration 6 — Backlog pass: bundle-size measurement and lazy dockview
- [x] Measure production initial load and lazy chunk boundaries without
  reinstating bundle caps/gates.
- [x] Lazy-load `dockview-core` and its inline CSS by deferring `DockHost`
  creation from `workspace-layout-host`; keep `popout-styles` small and pass
  dock CSS only when pop-outs need it.
- [x] Add async-mount/race regression coverage for `WorkspaceLayoutHost`.
- [x] Optional follow-up: lazy-load additional heavy non-default surfaces only
  after a measured win — implemented in Iteration 7; keep bundle policy
  deferred.
- **Measure:** initial preloads dropped from ~317 KiB gzip / index 555.8 kB
  (119.7 KiB gzip) to 265.9 KiB gzip / index 534.2 kB (114.2 KiB gzip);
  `dockview-core` (168.95 kB vendor chunk) + 41.8 kB inline CSS moved to the
  lazy `dock-host` chunk. Visual pixel checks passed for
  `app-mission-control` and `workspace-systems`.
- **Verification:** UI/root typecheck, UI build, layout unit tests,
  `test:design`/`a11y`/`craft`, and `generate:visual-cells:check` pass. Full UI
  unit has the known flaky parallel `oracle-gateway` timeouts (pass isolated).
  Full 60-cell visual run passed 58/60: `boot-default-surface` passes isolated
  but flakes under concurrent test load; `adaptive-knowledge-curation` has
  pre-existing metadata/evidence pixel drift and fails on unmodified HEAD too,
  so no baseline refresh is included.

### Iteration 7 — Preset surface lazy loading
- [x] Add a small `surface-loaders` registry and await surface loaders in
  `WorkspaceLayoutHost` before mounting a composition.
- [x] Move non-default preset surfaces (config, lens, studio, instrument,
  aspect) out of eager `workspace-app` imports; lazy-load `config-hud` from
  settings when opened.
- [x] Add a loader-dedupe regression test.
- **Measure:** index 534.2 kB → 415.6 kB (114.2 → 89.6 KiB gzip); initial
  preloads 265.9 → 243.5 KiB gzip. Non-default surfaces now split into
  independent chunks (config-hud, lens-designer, aspect-panel, studio/instrument
  panels, etc.).
- **Verification:** focused layout/workspace/studio/settings/config tests pass;
  UI typecheck/build pass.

### Iteration 8 — Lazy overlay bodies
- [x] Defer heavy overlay bodies until their overlay mounts: `node-detail-drawer`,
  `telemetry-panel`, and `timeline-scrubber`; keep `overlay-header` explicit.
- [x] Keep overlay descriptors eager for the palette, overlay host and tests.
- **Measure:** index 415.6 kB → 378.4 kB (89.6 → 80.7 KiB gzip); initial
  preloads 243.5 → 234.2 KiB gzip.
- **Verification:** focused inspector/telemetry/timeline tests pass; UI
  typecheck/build pass.

### Iteration 9 — MeTTa session consolidation and rule management
- [x] Move MeTTa browse/status/session logic out of `knowledge-artifacts.ts`
  into `ui/src/server/knowledge-metta.ts`; one shared runtime per backend.
- [x] Add rule listing/clearing to `@senars/metta` (`ReductionPipeline`,
  interpreter, runtime).
- [x] Extend the MeTTa knowledge protocol/UI with definition listing and reset;
  refresh status after define/reset.
- [x] Add tests for runtime rule listing/clearing, shared session behavior, and
  UI definition/reset rendering.
- **Follow-up:** persist definitions across server restarts (done in Iteration
  10). Detached transport probing was addressed in Iteration 11.

### Iteration 10 — Durable MeTTa rules workspace contract
- [x] Add a file-backed MeTTa rule store under a workspace root
  (`metta/rules.json`, versioned JSON, atomic replace, corrupt-file quarantine).
- [x] Load persisted definitions lazily into the shared MeTTa session before
  browse/status reads; persist on define/reset with ordered writes and honest
  persistence-error results.
- [x] Fix NAR backend knowledge wiring to create one knowledge/MeTTa session per
  backend instead of one per `knowledge()` call.
- [x] Thread `workspaceRoot` through `StartUIOptions`/`createNarBackend` and the
  CLI serve/runtime entry points from `appConfig.adaptive.workspaceRoot`.
- [x] Cover session restart persistence, reset clearing, shared backend runtime,
  and workspace wiring in `ui/tests/server/knowledge-artifacts.test.ts`.
- **Verification:** focused UI server/component tests pass; UI and root
  typecheck pass.
- **Follow-up:** detached transport probing was addressed in Iteration 11.

### Iteration 11 — Detached transport probing bridge
- [x] Extract a shared connection bridge contract
  (`ui/src/server/connection-bridge.ts`) for connection inspection and
  configuration.
- [x] Derive detached transport availability (`cli`, `irc`, `mcp`, `stdio`) from
  live attached connection states in `transportStatus`; keep static honest
  fallback reasons when no bridge is attached.
- [x] Thread the existing connection manager through CLI server startup
  (`serve http` and bot `.webui`) into the UI server's `connections` option.
- [x] Cover connected/error/unconfigured bridge states and live WS transport
  status in server tests.
- **Verification:** focused UI server tests pass (17); UI and root typecheck
  pass.

### Iteration 12 — Protocol status origin
- [x] Move data-only systems status channel origins
  (`SYSTEMS_STATUS_PROTOCOLS`, ids, request/listed schemas and derived types)
  into `packages/protocol/src/systems.ts` and its export barrel.
- [x] Keep presentation labels and UI descriptor composition in
  `ui/src/shared/systems-status.ts`; client bindings and server handler mapping
  consume the protocol-origin table unchanged.
- [x] Verify protocol-derived channels, handler coverage, and systems panel
  behavior with focused tests.
- **Verification:** focused UI systems server/component tests pass (32); UI and
  root typecheck pass.

### Iteration 13 — MeTTa IPC AST JSON schema seam
- [x] Add `MeTTaAtomJsonSchema` as the single valibot schema seam and
  `atomFromJson` alongside `atomToJson`, exported from `@senars/metta`.
- [x] Switch IPC serialization/deserialization to the shared JSON atom shape
  with a typed message envelope; add malformed/legacy-numeric rejection tests.
- [x] Keep `EGraph` explicitly test-scoped: document the D17 harness and remove
  it from the package root exports (the D17 test uses the direct module path).
- **Verification:** focused metta IPC/rule/oracle tests pass (7); root typecheck
  passes.

### Iteration 14 — Server startup module consolidation
- [x] Extract shared HTTP helpers into `ui/src/server/http-utils.ts`.
- [x] Extract mermaid package-graph export into
  `ui/src/server/mermaid-export.ts`.
- [x] Extract deterministic `/test/*` endpoints into
  `ui/src/server/test-endpoints.ts`; keep `createServerWithProjection` focused on
  server wiring and behavior unchanged.
- **Verification:** focused UI server/component tests pass (34); root test
  endpoint tests pass (3); UI and root typecheck pass.

### Iteration 15 — Adaptive runtime support extraction
- [x] Extract adaptive backend option/channel types, persistence helpers, tool
  argument validation, and sleep helper into
  `ui/src/server/backends/adaptive-runtime-support.ts`.
- [x] Preserve the existing `adaptive-runtime` export surface through re-exports
  and keep runtime behavior unchanged.
- **Follow-up:** adaptive loop, exceedance, and tool execution remain in the
  runtime class; further extraction can continue incrementally with tests.
- **Verification:** focused adaptive server tests pass (14); UI and root
  typecheck pass.

### Iteration 16 — Adaptive exceedance module extraction
- [x] Extract the exceedance operation surface (learning, delegation, cognition,
  governance, self-mod) into `backends/adaptive-exceedance.ts` with explicit
  dependency wiring from the runtime.
- [x] Preserve behavior and existing runtime public methods.
- **Verification:** focused adaptive server tests pass (16); UI and root
  typecheck pass.

### Iteration 17 — Adaptive tool extraction
- [x] Extract built-in tool definitions and adaptive tool dispatch into
  `backends/adaptive-tools.ts`.
- [x] Reuse built-in definitions for delegated child runs while preserving tool
  descriptions and behavior.
- **Verification:** focused adaptive server tests pass (16); UI and root
  typecheck pass.

### Iteration 18 — Backlog dispositions
- [x] Keep `analyzer.constants` explicitly CLI-only: it is shared analyzer
  constants with no standalone report or real UI consumer; capability-map test
  already asserts the honest `CLI-only` status.
- [x] Close visual-matrix expansion for current surfaces: existing generated and
  curated cells already prove distinct layouts/states, and refactor iterations
  introduced no new layout or state class.
- **Follow-up:** explicit dark/light/narrow screenshot refresh remains
  milestone-driven and pending an explicit request.
- **Verification:** capability-map test asserts `analyzer.constants` remains
  `CLI-only` and honest; no runtime changes.

### Iteration 19 — Adaptive persistence extraction
- [x] Extract adaptive state/experience/activity/run/checkpoint loading and
  persistence helpers, plus bounded-history constants, into
  `backends/adaptive-persistence.ts`.
- [x] Keep runtime init and persistence methods thin while preserving restored
  run states, wake scheduling, and checkpoint bounds.
- **Verification:** focused adaptive server tests pass (21); UI and root
  typecheck pass.

### Iteration 20 — Adaptive checkpoint helper extraction
- [x] Extract checkpoint summary construction, unchanged-state detection,
  summary diffing, and replay timeline filtering into
  `backends/adaptive-checkpoints.ts`.
- [x] Use a single timestamp for checkpoint id/at construction during summary
  generation.
- **Verification:** focused adaptive server tests pass (21); UI and root
  typecheck pass.

### Iteration 21 — Adaptive channel wait extraction
- [x] Extract adaptive channel collection, polling, and deadline waiting into
  `backends/adaptive-channels.ts`.
- [x] Wire runtime wait/scheduling through a small dependency adapter without
  changing wake semantics.
- **Verification:** focused adaptive server tests pass (21); UI and root
  typecheck pass.

### Iteration 22 — Adaptive workspace ops extraction
- [x] Extract component, memory, and context operation adapters into
  `backends/adaptive-workspace-ops.ts`.
- [x] Keep runtime public accessors as thin wiring over the extracted factories.
- **Verification:** focused adaptive server tests pass (21); UI and root
  typecheck pass.

### Iteration 23 — Adaptive approval and run-control extraction
- [x] Extract approval listing/resolution, approval-request handling, and run
  control transitions into `backends/adaptive-control-ops.ts`.
- [x] Keep runtime methods as thin wiring over dependency objects and preserve
  status/notification behavior.
- **Verification:** focused adaptive server tests pass (21); UI and root
  typecheck pass.

### Iteration 24 — Adaptive model call and spend extraction
- [x] Extract model calling, watchdog/backup resilience, spend accounting,
  backup attribution, and retry-instruction selection into
  `backends/adaptive-model.ts`.
- [x] Keep runtime fields and public status/method wiring thin via a model
  caller object; preserve provider/model defaults and status snapshots.
- **Verification:** focused adaptive server tests pass (23); UI and root
  typecheck pass.

---

## 4. Deferred backlog (explicitly out of TODO39 active work)

- [x] Bundle-size measurement/lazy-chunk optimization — started in Iteration 6
  (dockview host lazily loaded), continued in Iteration 7 (preset surfaces
  lazily loaded) and Iteration 8 (overlay bodies lazily loaded; no caps/gates
  re-added). Further measured lazy-chunk wins remain optional follow-up.
- [x] Live detached transport probing (CLI/IRC/MCP/stdio) — Iteration 11 reads
  live attached connection states through the shared connection bridge.
- [x] MeTTa rule persistence across server restarts — Iteration 10 adds a
  workspace-root-backed store wired through UI/CLI startup.
- [x] `analyzer.constants` UI disposition if a real consumer appears — no real
  UI consumer; keep CLI-only and honest (capability-map test locks the status).
- [x] Broad cross-package Core refactors beyond recorded suggestions — tracked
  as optional work in `TODO40.md`.
- [x] Visual matrix expansion beyond needed proof of distinct layouts/states —
  current matrix covers the distinct layouts/states; expand only with new UI
  state classes.

---

## 5. File map

| Area | Files |
|---|---|
| Systems panels | `ui/src/client/components/instrument/systems-panels.ts`, `lazy-systems-panels.ts` |
| Systems service/handlers | `ui/src/server/systems-service.ts`, `systems-handlers.ts`, `connection-bridge.ts`, `packages/protocol/src/systems.ts` |
| Server startup | `ui/src/server/index.ts`, `http-utils.ts`, `test-endpoints.ts`, `mermaid-export.ts` |
| Adaptive backend | `ui/src/server/backends/adaptive.ts`, `adaptive-runtime.ts`, `adaptive-runtime-support.ts`, `adaptive-exceedance.ts`, `adaptive-tools.ts`, `adaptive-persistence.ts`, `adaptive-checkpoints.ts`, `adaptive-channels.ts`, `adaptive-workspace-ops.ts`, `adaptive-model.ts`, `adaptive-control-ops.ts`, `adaptive-stream.ts` |
| Client status wiring | `ui/src/client/core/protocol-defs.ts`, `store-bindings.ts`, `store.ts`, `kernel/state.ts`, `framework/protocol.ts` |
| Surface/lifecycle reuse | `ui/src/client/core/surface.ts`, `ui/src/client/framework/composition.ts`, `ui/src/client/components/composition-view.ts` |
| Layout/contract | `ui-contract/src/framework/layout.ts`, `ui-contract/src/core/registry-factory.ts`, `ui/src/client/framework/composition-space.ts` |
| Knowledge surfaces | `ui/src/client/components/knowledge/*`, `ui/src/server/knowledge-artifacts.ts`, `ui/src/server/knowledge-metta.ts`, `ui/src/server/knowledge-metta-store.ts` |
| MeTTa engine/oracle | `packages/metta/src/engine/*`, `packages/metta/src/agent/*`, `packages/metta/src/types/*`, `packages/metta/src/ipc/*`, `packages/oracles/src/engines/metta.ts` |
| Visual review | `ui/tests/visual/*`, `gallery/baselines/chromium/*` |
| Docs/process | `AGENTS.ui.md`, `TODO38.md`, `TODO39.md` |
| Known test debt | `tests/nar/todo17b-bounded.test.ts` |

---

## 6. Verification commands (from `ui/` unless noted)

During active refactoring (no pixel compare, no bundle check):

```bash
cd ui
pnpm typecheck
pnpm test:unit
pnpm test:design
pnpm test:a11y
pnpm test:craft
pnpm generate:visual-cells:check
pnpm build
```

Root-level checks when touching protocol/Core/contracts:

```bash
pnpm typecheck
pnpm capability:map:check
pnpm capability:inventory:check
pnpm capability:gate
```

Explicit visual review only when requested or at an iteration milestone:

```bash
cd ui
VISUAL_PIXEL=1 pnpm test:visual:update   # intentional baseline refresh
pnpm test:visual                         # comparison after review
```

---

## 7. Decisions / questions to resolve during work

- **Systems presentation:** keep 13 individual panels in grid vs grouped/tabbed
  sub-sections after module extraction; decide with screenshot review.
- **Status registration seam:** decided — protocol owns data-only channel
  origins (`SYSTEMS_STATUS_PROTOCOLS` in `packages/protocol/src/systems.ts`);
  UI layers labels in `ui/src/shared/systems-status.ts`, binds atoms in
  `client/core/systems-status.ts`, and derives request/listed keys. Do not
  generate protocol definitions. Explicit schemas and
  `satisfies Record<SystemsStatusId, ...>` keep coverage auditable.
- **MeTTa unused helpers:** decided — `EGraph` stays test-scoped for D17 budget
  coverage and is not exported from the package root; IPC uses the shared
  `MeTTaAtomJson` string-kind schema seam (no legacy numeric envelope).
- **Transport probing:** decided — read live `ConnectionManager` state through
  `ConnectionReader` when attached; keep static detached fallback reasons when
  no bridge is wired.
- **Analyzer constants / visual matrix:** decided — keep `analyzer.constants`
  CLI-only until a real report consumer exists; keep the visual matrix at
  distinct layout/state proof rather than duplicating coverage.
- **MeTTa rule durability:** decided — explicit workspace root
  (`adaptive.workspaceRoot` → `StartUIOptions.workspaceRoot` → `createNarBackend`
  → `<root>/metta/rules.json`); no implicit global cache writes when unset.
- **Contract package workflow:** ensure `ui-contract` source/dist expectations
  are explicit whenever contract tests/build scripts are touched.
- **When to revisit bundle size:** started in Iteration 6 after the refinement
  loop; defer caps/gates and only keep measured lazy-chunk wins.

---

## 8. Fresh-session start order

> **Status:** Iterations 1–4 complete; Iteration 5 suggestions/gates recorded;
> Iterations 6–8 bundle passes are frozen (do not add more bundle-only work).
> Iterations 9–20 completed shared MeTTa sessions/rules, durable workspace rule
> persistence, live detached transport probing, protocol-owned status origins,
> a shared MeTTa IPC AST JSON schema seam, server startup module consolidation,
> adaptive runtime module extraction, backlog dispositions, adaptive
> persistence/checkpoint helpers, channel/workspace/control ops, and model
> calling/spend extraction. Remaining: availability/backend snapshot Core
> suggestions, further adaptive module consolidation, and explicit visual
> refresh when requested.

1. **Iteration 1**: P0 recon inventory inside TODO39; fix oracle atom mapping and
   stale cleanup items; keep tests green. *(done)*
2. **Iteration 2**: componentize Systems panels/service using existing
   `SurfaceComponent`/primitives seam. *(done)*
3. **Iteration 3**: collapse status/protocol wiring with a small proven seam.
   *(done)*
4. **Iteration 4**: unify MeTTa/knowledge/contract helpers; prune dead paths.
   *(done)*
5. **Iteration 5**: bounce findings into Core suggestions + milestone screenshots.
   *(suggestions and gates done; explicit full-matrix refresh pending request)*
6. **Reassess**: only then decide whether to continue refinement iterations or
   begin deferred bundle-size/performance work. *(decided: move to backlog)*
7. **Iteration 6 (backlog pass)**: measure bundle and lazy-load dockview host.
   *(done; see §3 Iteration 6)*
8. **Iteration 7 (preset surfaces)**: lazy-load non-default composition surfaces
   through `surface-loaders`. *(done; see §3 Iteration 7)*
9. **Iteration 8 (overlay bodies)**: lazy-load heavy overlay bodies while keeping
   descriptors eager. *(done; see §3 Iteration 8)*
10. **Iteration 9 (functional consolidation)**: consolidate MeTTa session/rules
    management and UI reset/list flow. *(done; see §3 Iteration 9)*
11. **Iteration 10 (durable MeTTa rules)**: persist rules under the workspace
    root and thread the workspace contract through UI/CLI startup. *(done; see §3
    Iteration 10)*
12. **Iteration 11 (transport probing bridge)**: derive detached transport
    availability from live connection states through the shared bridge.
    *(done; see §3 Iteration 11)*
13. **Iteration 12 (protocol status origin)**: move status channel origins into
    protocol exports while keeping UI labels local. *(done; see §3 Iteration 12)*
14. **Iteration 13 (MeTTa IPC schema seam)**: share the AST JSON schema for IPC,
    add atom JSON decoding, and scope `EGraph` to tests. *(done; see §3
    Iteration 13)*
15. **Iteration 14 (server startup consolidation)**: extract HTTP helpers,
    mermaid export, and test endpoints from the server entrypoint. *(done; see
    §3 Iteration 14)*
16. **Iteration 15 (adaptive support extraction)**: extract adaptive runtime
    types and support helpers into a support module. *(done; see §3
    Iteration 15)*
17. **Iteration 16 (adaptive exceedance extraction)**: move the exceedance
    operation surface into a dependency-wired module. *(done; see §3
    Iteration 16)*
18. **Iteration 17 (adaptive tool extraction)**: move built-in tool definitions
    and dispatch into a module. *(done; see §3 Iteration 17)*
19. **Iteration 18 (backlog dispositions)**: close analyzer.constants and
    visual-matrix scope decisions. *(done; see §3 Iteration 18)*
20. **Iteration 19 (adaptive persistence extraction)**: move adaptive
    persistence/loading helpers into a module. *(done; see §3 Iteration 19)*
21. **Iteration 20 (adaptive checkpoint helpers)**: extract checkpoint
    summary/diff/timeline helpers. *(done; see §3 Iteration 20)*
22. **Iteration 21 (adaptive channel waits)**: extract channel collection,
    polling, and deadline wait helpers. *(done; see §3 Iteration 21)*
23. **Iteration 22 (adaptive workspace ops)**: extract component, memory, and
    context operation adapters. *(done; see §3 Iteration 22)*
24. **Iteration 23 (adaptive control ops)**: extract approval and run-control
    transitions. *(done; see §3 Iteration 23)*
25. **Iteration 24 (adaptive model caller)**: extract model execution,
    resilience, spend, and retry-instruction logic. *(done; see §3
    Iteration 24)*
