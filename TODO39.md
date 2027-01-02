# TODO39.md — SeNARS UI refinement iterations and remaining work

**Goal:** Take the now-complete capability surface (TODO38) and run deliberate
refinement iterations before any further feature expansion: cleanup, componentize,
collapse functional redundancies, then bounce UI findings back into Core
refactoring suggestions. Keep the Workspace working generally and loosely;
bundle-size optimization is deferred until several refinement iterations land.

Read with `AGENTS.md`, `AGENTS.ui.md` (especially §7 Architecture, §12 Workflow,
Agile UI testing, and the High-level IDE Development Methodology), and
`TODO38.md` for the completed capability handoff.

> **Bundle-size policy:** bundle tools/caps/reports were removed in TODO38
> Session 18. Do **not** reinstate bundle-size checks or optimize chunks during
> TODO39. Revisit only after multiple refactoring iterations collapse redundancy.

> **Visual policy:** visual pixel capture is explicit and milestone-driven, not
> a routine development gate. Use semantic tests during iteration; refresh and
> review screenshots when requested or at the end of a meaningful refinement pass.

---

## 1. Handoff state (TODO38 complete)

- TODO38 closed capability coverage P0–P17 plus R1:
  - Logic workbench, oracle gateway/health, capability map, command parity.
  - Autonomy/self/learning/RLFP/loop/analysis/RL/focus/faculty/NL/premise/schema/
    transport read-only inspectors.
  - Arcade browser-safe workbench (incl. `conversation` and `metagame`).
  - MeTTa runtime definitions + rewrite traces; `ReductionPipeline` unified.
  - Capability map summary: **154 UI-wired / 0 protocol-ready / 1 CLI-only /
    0 missing probe**.
- Remaining `CLI-only` capability: `analyzer.constants` (shared helper module).
- Visual verification:
  - All 60 visual cells passed in a requested capture pass.
  - Fixed grid area naming past nine cells (spreadsheet-style `a`–`z`, `aa`, …);
    `workspace-systems` 13-panel overlap resolved.
  - Refreshed `workspace-systems-linux.png`; representative screenshots
    regenerated and passed (`scenario-metta`, mission control variants,
    workspace knowledge/logic/capabilities/arcade/multi-graph, adaptive
    knowledge curation).
- Semantic verification at handoff:
  - UI `pnpm typecheck`, `pnpm test:unit` (176 files / 1293 tests),
    `pnpm test:design` (17), `pnpm test:a11y` (4), `pnpm test:craft` (314),
    `pnpm generate:visual-cells:check`, `pnpm build`.
  - Root `pnpm typecheck`, capability map/inventory checks, capability gate,
    metta suites, game registry/property suites.
- Known unrelated test debt: root `tests/nar/todo17b-bounded.test.ts` D17
  (`Memory.recordRevision` missing) fails outside TODO38 scope.

---

## 2. Findings and targets

### 2.1 Remaining capability / product debt

- `analyzer.constants` is still `CLI-only` by design (shared constants helper).
  Decide whether it should stay CLI-only or be dispositioned as an
  analysis-inspector footnote; do not fabricate a standalone report.
- Detached transports (`transport.cli/irc/mcp/stdio`) are `UI-wired` through
  the read-only transport inspector but remain unavailable in the UI server
  process. Actual live probing requires an operator-configured bridge/service
  contract; future work, not a UI-only change.
- MeTTa definitions persist only for the server-session browse runtime. There is
  no rule-list/reset protocol or UI yet; add only if real use needs it.
- `workspace-systems` now renders all 13 inspectors in a 4×4 grid; it is honest
  but dense. Consider grouping or tabbed sub-sections after refactoring, with
  visual review in dark/light/narrow.
- Some docs/checklists still mention bundle budget/lazy import gates; reconcile
  with the deferred-bundle policy as part of cleanup.

### 2.2 Duplication and componentization targets

- `ui/src/client/components/instrument/systems-panels.ts` (~1125 lines) holds 13
  panels and repeated status/empty/refresh/proposal rendering patterns; split by
  responsibility and share panel primitives.
- `ui/src/server/systems-service.ts` (~1116 lines) contains many snapshot
  builders with repeated availability/reason and live-subsystem wrappers; extract
  shared availability/probe helpers and per-domain modules.
- Protocol status frames, client protocol defs, atoms, store bindings, server
  handlers and panels repeat a per-subsystem registration pattern; evaluate a
  table/registry-generated seam that keeps frames explicit and typed.
- Knowledge surfaces share base styles/refresh/tab-indicator patterns; check for
  repeated query/watch/render scaffolding before adding more features.
- `ui-contract` pure layout/registry helpers are shared by UI; keep them pure,
  test `>9` grid cells, and ensure package build/dist consistency when touched.

### 2.3 Core-side refactoring candidates discovered via UI

- MeTTa: after R1, review remaining engine seams (`PatternMatcher`, `EGraph`
  rewrite, oracle adapter duplicate parsing/serialization) for unused or
  overlapping paths.
- Availability/health shapes: many subsystems carry similar
  `{ available, reason }` / engine status records; consider one Core contract
  or helper where it reduces adapter boilerplate without eroding domain data.
- Systems inspection currently reads live NAR/backend objects through structural
  `*Like` interfaces; record which Core getters should become first-class
  snapshots and suggest Core refactors in Phase 4 rather than ad-hoc casts.

### 2.4 Process and testing guardrails

- Follow the High-level IDE Development Methodology:
  1. Cleanup.
  2. Componentize.
  3. Collapse functional redundancies (retain/grow usable functionality).
  4. Bounce UI refactorings into Core refactoring suggestions.
- Follow Agile UI testing: relax/skip/delete brittle presentation-coupled tests;
  keep behavior/gates/provenance/a11y invariants; avoid exact growing counts and
  full-text freezing.
- Never introduce a second product path; disposition into Workspace presets/cells.
- Keep lazy boundaries intact for heavy panes even though bundle budget is not
  currently measured.

---

## 3. Phases

### P0 — Reconnaissance and guardrails
- [ ] Inventory duplication hotspots (systems panels/service, protocol/store
  registration, knowledge surfaces, MeTTa/Core seams) with concrete file/line
  maps; rank by risk × payoff.
- [ ] Confirm baseline semantic gates and record known failures (root D17).
- [ ] Decide which screenshot set will represent each refinement milestone;
  keep visual refresh explicit.
- [ ] Identify stale docs/scripts/imports to remove in P1 (bundle references,
  unused `rollup-plugin-visualizer` dependency if truly unused, stale legacy
  test assertions).

### P1 — Cleanup
- [ ] Remove dead code/imports/dependencies and stale docs discovered in P0;
  reconcile AGENTS.ui bundle wording with the deferred policy.
- [ ] Fix or quarantine the unrelated root D17 test with an explicit reason and
  follow-up marker.
- [ ] Split files that exceed the component responsibility target (~300 lines)
  only along clear seams, preserving behavior and tests.
- [ ] No behavior expansion in this phase; semantic tests stay green.

### P2 — Componentize
- [ ] Extract shared systems-panel primitives/base helpers; split
  `systems-panels.ts` by subsystem groups while keeping presets/tabs stable.
- [ ] Split `systems-service.ts` into focused modules and shared
  availability/snapshot helpers.
- [ ] Evaluate collapse of repetitive protocol/store status registration into a
  typed helper/registry; keep generated/wire shapes explicit and tested.
- [ ] Tighten `ui-contract` layout/registry boundaries with focused unit tests
  (including large grids) and no renderer leaks.

### P3 — Collapse functional redundancies
- [ ] Unify duplicate status/refresh/empty/unavailable rendering paths in the
  systems/inspector surfaces while retaining all current fields/actions.
- [ ] Collapse any duplicate snapshot builders or availability mappings in
  server services; one implementation per concept.
- [ ] Review read-only inspector vs existing Studio/Debug surfaces for overlapping
  panels; consolidate into one reachable place instead of parallel copies.
- [ ] Preserve URL-addressable presets, capability-map honesty, and explicit
  unavailable reasons throughout.

### P4 — Bounce UI findings into Core suggestions
- [ ] Write a concrete Core refactoring suggestion list from P1–P3 findings
  (MeTTa seams, availability contracts, NAR/backend snapshot getters, protocol
  status boilerplate origins).
- [ ] Add only low-risk Core helper extractions supported by UI tests; defer
  large Core refactors to their own plan.

### P5 — Milestone verification and visual review
- [ ] Run semantic gates after each phase (typecheck, unit, design, a11y, craft,
  visual-cell bookkeeping, production build).
- [ ] Refresh and review screenshots at meaningful milestones (explicit request),
  including dark/light/narrow/phone and dense presets like Systems.
- [ ] Expand visual coverage for new/refactored surfaces only where it proves a
  distinct layout/behavior; avoid duplicate captures.
- [ ] Commit each refactoring iteration separately with behavior/duplication notes.

### P6 — Deferred work (do not start during TODO39 unless re-prioritized)
- [ ] Bundle-size measurement/chunking optimization after several refinement
  iterations.
- [ ] Live detached transport probing (CLI/IRC/MCP/stdio) only with a real bridge
  contract.
- [ ] MeTTa rule listing/reset UI if persisted definitions become a real workflow.
- [ ] `analyzer.constants` disposition decision if a meaningful UI consumer
  emerges.
- [ ] Serious Core/UI cross-package refactors beyond suggestions.

---

## 4. File map

| Area | Files |
|---|---|
| Systems panels | `ui/src/client/components/instrument/systems-panels.ts`, `lazy-systems-panels.ts` |
| Systems service/handlers | `ui/src/server/systems-service.ts`, `systems-handlers.ts`, `packages/protocol/src/systems.ts` |
| Client status wiring | `ui/src/client/core/protocol-defs.ts`, `store-bindings.ts`, `store.ts`, `kernel/state.ts` |
| Layout/contract | `ui-contract/src/framework/layout.ts`, `composition-space.ts`, `composition-view.ts` |
| Knowledge surfaces | `ui/src/client/components/knowledge/*`, `ui/src/server/knowledge-artifacts.ts`, `packages/metta/src/engine/*` |
| Visual/screenshot review | `ui/tests/visual/*`, `gallery/baselines/chromium/*` |
| Docs/process | `AGENTS.ui.md`, `TODO38.md`, `TODO39.md` |
| Known test debt | `tests/nar/todo17b-bounded.test.ts` |

---

## 5. Verification commands (from `ui/` unless noted)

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

Explicit visual review only when requested or at a milestone:

```bash
cd ui
VISUAL_PIXEL=1 pnpm test:visual:update   # intentional baseline refresh
pnpm test:visual                         # comparison after review
```

---

## 6. Decisions / open questions

- **Refactoring priority:** structural clarity and deduplication first; bundle
  size later.
- **Component boundaries:** favor small focused modules and shared primitives,
  but do not invent a generic framework for only two call sites.
- **Systems preset density:** keep all inspectors reachable; decide between
  grouped tabs and denser layout after extraction, with screenshot review.
- **Status registration generation:** adopt only if it reduces boilerplate while
  keeping typed frame names and server-handler coverage auditable.
- **Core changes:** bounce findings into suggestions first; only low-risk helper
  extractions while TODO39 runs.
- **Visual coverage:** prove distinct surfaces/layouts; avoid matrix bloat.

---

## 7. Fresh-session start order

1. **P0 reconnaissance**: duplication inventory + stale-doc/test inventory.
2. **P1 cleanup**: remove dead/stale material, resolve or quarantine D17.
3. **P2 componentize** systems-panels/service and registration seams.
4. **P3 collapse** overlapping read-only inspector/status paths.
5. **P4 bounce** findings into Core suggestions.
6. **P5 milestone screenshots** + semantic verification.
7. Reassess bundle-size work only after repeated refinement passes.
