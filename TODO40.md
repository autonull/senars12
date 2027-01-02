# TODO40.md — Remaining SeNARS work after TODO39

**Status (2027-01-02):** TODO39 Iterations 1–24 are complete. Workstreams A–D
and the bounded bundle follow-up in E are complete. Any further optional work
needs an explicit need or separate plan. This file is the active tracker;
`TODO39.md` is the historical refinement plan.

**Verified (2027-01-02):** Re-ran root/UI typecheck, UI design/craft/a11y,
visual-cell generation check, UI build, `@senars/ui-contract` build/dist check,
focused adaptive/systems tests (27), root D17 bounded tests (9),
capability map/inventory/gate — all pass. No remaining active workstream items;
only the explicit-need P3 backlog in E stays open by design.

Reconsolidation findings:

- Root D17 debt is resolved: `tests/nar/todo17b-bounded.test.ts` passes (9 tests).
- `rollup-plugin-visualizer` is already removed from `ui/package.json`.
- Detached transport probing is implemented (TODO39 Iteration 11); earlier
  follow-up wording in TODO39 is stale.
- Remaining work is review-gated (visual milestone), consolidation (adaptive
  runtime), boundary/coherence (protocol inspection shapes, `ui-contract`), and
  optional backlog. No known correctness failure remains.

Read with `AGENTS.md`, `AGENTS.ui.md`, and `TODO39.md` for completed context.

## Order and priorities

| Order | Workstream | Priority | Gate | Status |
|---|---|---|---|---|
| 1 | A. `ui-contract` source/dist/export coherence | P1 | None | ✅ Done |
| 2 | B. Adaptive runtime remaining seams | P2 | None | ✅ Done (candidate 4 deferred) |
| 3 | C. Shared Systems inspection contract | P2 | After A (contract path trusted) | ✅ Done |
| 4 | D. Milestone visual review + Systems layout decision | P1 when requested | Explicit request/milestone | ✅ Done |
| 5 | E. Optional backlog | P3 | Explicit need | ✅ Bounded win done; rest optional |

One iteration is one shippable, revertible commit. Keep gates green per commit.

## A. `ui-contract` source/dist/export coherence (P1)

**Status:** ✅ Complete (2027-01-02). `tsdown.config.ts` emits `.js`/`.d.ts` for
`.` and the `core`/`framework`/`modulation` subpaths matching `package.json`;
`scripts/check-dist.mjs` runs after build; alias tables regenerated.

**Problem:** `ui-contract/package.json` points `main`/`types`/`exports` at
`./dist/index.js` and `./dist/*/index.js`, but the current build emits only
`dist/index.mjs` and `dist/index.d.mts`. UI resolves `ui-contract/src` through
Vite aliases and tsconfig paths, so package-level consumption is untested.

**Plan:**

- Choose one canonical source of truth and make every consumer agree:
  - Option 1 (preferred if built package is used): align `exports`/`main`/`types`
    with `.mjs`/`.d.mts` output and add build entries for the exported subpaths
    (`modulation`, `framework`, `core`), or configure tsdown to emit the declared
    `.js`/`.d.ts` files.
  - Option 2 (if package is workspace-source-only): remove misleading dist
    entrypoints and declare source-resolved exports; keep UI aliases/paths
    consistent.
- Add one resolution check after `pnpm --filter @senars/ui-contract build` so a
  stale `dist` cannot pass silently.
- Avoid maintaining two independent alias/path tables where a generator can own
  them; do not add a new build framework.

**Exit:** package build output, `package.json`, UI aliases/paths, and root/UI
typecheck agree; `pnpm --filter @senars/ui-contract build`, `pnpm typecheck:ui`,
UI typecheck, and UI build pass from a clean build.

## B. Adaptive runtime remaining seams (P2)

**Status:** ✅ Complete (2027-01-02). Candidates 1–3 landed:
`adaptive-wake.ts`, `adaptive-checkpoint-ops.ts`, `adaptive-prompt.ts`, and
`adaptive-delivery.ts`. Candidate 4 (main loop/run lifecycle) stays deferred as
planned pending a concrete test or reuse need.

**Goal:** reduce `ui/src/server/backends/adaptive-runtime.ts` (~1k lines) to
state ownership and public delegation, reusing the dependency-factory pattern of
`adaptive-model.ts`, `adaptive-control-ops.ts`, and peers. Extract only cohesive
seams; do not create one-method modules just for line count.

Candidates, one per iteration:

1. **Wake/channel scheduling:** extract `#channelDeps`, `#waitForDeadline`,
   `#pollChannels`, `#scheduleWake`, and `#interruptWait` into
   `adaptive-wake.ts`; reuse `adaptive-channels.ts` and keep controllers/wake
   sets in the runtime. Preserve re-entry, pause, abort, and persistence order.
2. **Checkpoint lifecycle:** wrap `#summary`, `#captureCheckpoint`, `#replay`,
   and `#restoreCheckpoint` over the existing pure `adaptive-checkpoints.ts`
   helpers; do not duplicate summary/diff/timeline logic.
3. **Prompt/tool assembly:** extract `#buildPrompt`, `#channels`,
   `#toolSnapshot`, and delivery helpers as dependency-wired functions or
   factory; reuse `buildContextPreview`, `collectAdaptiveChannels`, and
   `createBuiltinTools`.
4. **Defer main loop/run lifecycle** (`#executeLoop`, `#executeChildRun`,
   `#createChildRun`, `#runTool`) until the seams above land; keep orchestration
   state readable. Reassess only if a concrete test or reuse need appears.

**Exit per extraction:** focused adaptive server tests stay green (currently
23), UI and root typecheck pass, and public/status/resilience behavior is
unchanged. Afterward the runtime should read as state + delegation, so new
capabilities attach through another dependency-wired module rather than growing
the class.

## C. Shared Systems inspection contract (P2)

**Status:** ✅ Complete (2027-01-02). C1 moved the inspection interfaces into
`@senars/protocol/src/systems.ts` with UI re-exports. C2 made `NAR` implement
`SystemsRuntime`, extended `NarLike` with the contract, and fixed
`ReasoningAboutReasoning.getSystemAnalysis` typing. C3 shared unavailable
proposal/self-mod snapshots and `reasonOf` usage. Capability inventory refreshed.

**Goal:** remove duplicated `*Like`/runtime shapes and defensive casts between
the UI systems modules and real backends, while keeping availability reasons
honest.

**Evidence:** `ui/src/server/systems/types.ts` declares
`AutonomyRuntime`/`ReasoningRuntime` plus `*Like` interfaces used by
`autonomy-self.ts`, `learning.ts`, `loop-analysis.ts`, `rl-focus.ts`,
`schema-transport.ts`, and `faculty-nl-premise.ts`. `@senars/protocol` already
owns `AgentBackend`, `AgentStatus`, `SystemsAvailability`, and proposal types.

**Plan:**

- **C1 — additive type move:** define the shared data-only inspection interfaces
  in `@senars/protocol` (alongside existing backend/systems protocol exports),
  export them from the barrel, and have `ui/src/server/systems/types.ts` import
  or re-export them. No behavior change.
- **C2 — backend adoption in small batches:** add optional getters/snapshot
  members to the real backend/runtime types where they already exist
  (`packages/agent`, `packages/nar`, UI backend adapters), one systems domain at
  a time. Keep members optional so test stubs stay valid; retain current
  fallback wording and explicit unavailable reasons.
- **C3 — helper consolidation:** reuse `unavailable`/`reasonOf` and normalize
  only patterns proven at two or more call sites; no generic adapter framework.

**Exit:** UI systems code consumes protocol-owned types with casts reduced and
no wire-shape change; systems server/component tests, capability
map/inventory/gate, and UI/root typecheck pass. This lets new systems domains be
added as a protocol shape + backend getter + UI module/panel without expanding
local `*Like` copies.

## D. Milestone visual review + Systems layout decision (request-gated)

**Status:** ✅ Complete (2027-01-02). Reviewed targeted dark/light/narrow/phone
cells (`app-mission-control`, `-light`, `-narrow`) plus `workspace-systems`;
targeted pixel update produced no baseline drift and full `pnpm test:visual`
passed (60 tests).

**Decision:** Keep the 13 Systems panels in one responsive grid. The grid keeps
all live snapshots visible in one scan and each panel scrolls independently; a
grouped/tabbed layout would hide status behind navigation without fixing
content density. `AGENTS.ui.md` convention unchanged.

**Trigger:** explicit request or milestone. Pixel capture is not a routine gate.

- Refresh targeted dark/light/narrow/phone states plus Systems density using the
  existing harness in `ui/`:
  `VISUAL_PIXEL=1 pnpm test:visual:update`, review baselines under
  `gallery/baselines/chromium/*`, then `pnpm test:visual`.
- Add cells only for a genuinely new layout/state class; reuse existing curated
  and generated cells.
- Use the review to decide whether the 13 Systems panels stay in one grid or
  move to grouped/tabbed sections. If changed, reuse `SurfaceComponent`
  descriptors, shared panel/empty primitives, and `lazy-systems-panels.ts`; no
  new presentation framework.
- Record the decision in this file and update `TODO39.md` §7 or `AGENTS.ui.md`
  only if the guide's convention changes.

**Exit:** ✅ reviewed baselines, recorded layout decision, semantic gates
unchanged.

## E. Optional backlog (P3)

**Status:** ✅ Bounded bundle follow-up complete (2027-01-02). Remaining items
stay optional and require explicit need or a separate plan.

- **Bundle-size follow-ups:** lazy-loaded `notebook-surface` and
  `console-surface` through `surface-loaders` (initial index 378.9 → 361.4 kB;
  preloaded JS 917.3 → 901.9 kB). No further lazy-chunk wins are queued without
  concrete measurements. Bundle caps/gates remain frozen.
- **Broad cross-package Core refactors:** start a separate plan after C1/C2 or
  when a bounded need appears; do not mix with UI cleanup.
- **Detached transport service bridge:** only if detached transports become
  UI-configurable requirements; reuse `ui/src/server/connection-bridge.ts`.
- **Feature expansion:** requires a new plan after A–D; this plan is refinement
  and boundary work only.

## F. IDE refinement continuation (explicit request)

**Status:** ✅ Iteration 1 complete (2027-01-02). UI screenshots reviewed and
regenerated; targeted follow-ups landed.

- **Deterministic screenshots:** fixed `Memory.clear()` to clear the revision
  log, and awaited async reasoning cycles in `loadScenario`; masked volatile
  stamp-ID rows on the `adaptive-knowledge-curation` cell and switched it to a
  deterministic layout. Full `VISUAL_PIXEL=1 pnpm test:visual` pass (60).
- **Composer componentization:** extracted `composer/styles.ts`,
  `composer/submission.ts`, and `composer/status-row.ts`; component behavior
  unchanged.
- **Test stability:** explicit 15s timeout for bounded oracle-engine tests so
  the full UI unit suite passes under parallel load (1306 tests).

**Status:** ✅ Iteration 2 complete (2027-01-02). Componentization continued on
the largest UI hotspots.

- **Graph surface split:** extracted `graph-surface-styles.ts` (CSS) and
  `graph-surface-overlays.ts` (warning/peek/lasso/popover/context-menu view
  helpers); `graph-surface.ts` 1127 → 959 lines.
- **Demo runner split:** extracted `core/demo-runner.ts` (demo scripts, queue,
  running atom, play/stop) from `intent-registry.ts`; `intent-registry.ts`
  1087 → ~975 lines with the same exported surface.

**Status:** ✅ Iteration 3 complete (2027-01-02). Further componentization and
visual determinism.

- **Node detail split:** extracted `node-detail-styles.ts` (CSS) and
  `node-detail-views.ts` (overview, edge, links, actions, history view
  functions); `node-detail-drawer.ts` 819 → 458 lines.
- **Graph telemetry split:** extracted `graph-surface-telemetry.ts`;
  `graph-surface.ts` 959 → 920 lines.
- **Visual determinism:** `graph-belief-derivation` now uses deterministic
  `concentric` layout and refreshed baseline; verified fresh and warm runs.

**Status:** ✅ Iteration 4 complete (2027-01-02). Test seam isolated.

- **Graph test API split:** extracted `graph-surface-test-api.ts` with explicit
  deps; `graph-surface.ts` 920 → 866 lines, same `window.__testApi` contract.

**Status:** ✅ Iteration 5 complete (2027-01-02). Intent registry trimmed.

- **Signal intents split:** extracted `intent-signals.ts` (`createSignalIntents`)
  from `intent-registry.ts`; registry 975 → 795 lines, same catalog.
- **Next candidates:** extract remaining command groups by domain (view/overlay/
  reasoning/demo/workspace); prune remaining large UI modules opportunistically
  (`store.ts`, `config-hud.ts`, `chat-history-panel.ts`).

**Status:** ✅ Iteration 6 complete (2027-01-02). Full intent command domain split.

- **View/overlay/reasoning/composer/demo/layout/drawer/shell/control commands** extracted
  into dedicated modules under `core/intent-*.ts`; `intent-registry.ts` 795 → ~300 lines
  as a thin catalog wiring layer.
- **All require() calls eliminated** across intent modules; proper ES imports used.
- **Test fixes:** panel commands, dispatch, workspace demo, and intent metadata
  all pass (38 tests).
- **Visual determinism:** all targeted cells still pass.

## Verification commands

From `ui/` during active work:

```bash
pnpm typecheck
pnpm vitest run <focused-tests>
pnpm test:design
pnpm test:a11y
pnpm test:craft
pnpm generate:visual-cells:check
pnpm build
```

Root checks when touching protocol/contracts or after consolidation:

```bash
pnpm typecheck
pnpm vitest run tests/nar/todo17b-bounded.test.ts
pnpm capability:map:check
pnpm capability:inventory:check
pnpm capability:gate
```

Visual comparison only when requested or at a milestone (see Workstream D).
