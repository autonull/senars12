# TODO.iter.1.md — SeNARS Adaptive Agent & UI Plan (Final)

**Status:** **P0–P8 + P8.5 §11.1 remainder + P8.6 interface shell + P8.7 track polish + P8.8 classic elegance + P8.9 modeless simplicity + P8.10 progressive disclosure polish + P9.1 neurosymbolic proof surfaces complete** (P9.1 surfaces truth values and expandable NAL derivation proofs in unified chat with one-click Trace, adds a Knowledge → Proofs browser, and shares one derivation-record lookup across chat/Ask/overlay surfaces; P8.10 consolidates secondary drawer actions behind a More disclosure and exposes the live telemetry overlay as a palette command; P8.9 makes section launchers modeless and keeps minimap/panel capabilities reachable from any preset; P8.8 delivers kind-grouped clustering on both renderers, keyboard-activated classic workspace tabs, tokenized shell layout without inline styles, and panel commands that enable the dock on demand; P8.7 closed dense edge bundling/flow rendering, drawer pin/pop-out, and mobile sheet detent snapping; P8.6 componentized the shell regions, added shell presets and per-field configuration with URL/palette/settings switching and a classic original-style layout; P8.5 closed the DOM-aware interactive minimap, hover magnifier/lasso and bundle-size ratchet; P8.4 closed the Journey gallery, recorded golden flow tours, docs regeneration and final gate sweep; P8.3 delivered curation redo, bounded list rendering, instanced glyphs above 1000 nodes, 1000-node frame budget and opt-in telemetry; P8.2 delivered theme/canvas parity, reduced-motion parity, keyboard graph mirror, live announcements and conversation polish; P8.1 delivered focus framing/dimming, focus trail and permalink restore, searchable drawer capability index and zero-LM onboarding; P6 delivered curation wiring, claims, MeTTa browse, notebook export/share, F9 checkpoint/replay, self-bootstrap, golden flows F5/F10, tour, gallery Journey cell, ADR 0019 and docs; P6 closeout delivered the Journey visual-lane baseline, fragmented tool-call stream reconstruction and full defaults→file→env→CLI→UI config precedence with ADR 0020; P7 delivered optional, independently disableable learning, delegation, cognition and governance surfaces, golden F3 with the scripted Adaptive server, and ADR 0021; P7 closeout delivered the F7 provider spend view and bounded shadow-CI source-level self-modification with ADR 0022). UI/UX consolidation (2026-12-26) collapsed the three workspaces into one unified SpaceGraphJS system; §11 now drives the UI toward general-purpose perfection (P8); final gate sweep verified 2026-12-26 (`pnpm check`, `pnpm gate:check`, `pnpm deps:gate`, `pnpm exports:audit`, `pnpm refs:scan`, `pnpm capability:gate`, `pnpm capability:inventory:check`, `pnpm examples:check`, `pnpm readme:check`, `pnpm ui:verify`). Supersedes iterative drafts of this file. `TODO.iter.md` remains the upstream behavior reference (`patham9/iter@e1bdd30`); this document is authoritative for architecture, UI, scope, contracts, and delivery.

**Goal:** Give SeNARS approximate or better functional parity with Iter-class self-programming agents — delivered as native SeNARS capabilities in a coherent, demonstrable, configurable web UI.

**Value hypothesis:** From a clean checkout and without credentials, a user can open SeNARS, run a labeled offline demo, ask a question and see *why* it follows, orchestrate multi-step work with approvals and steering, extend the agent with a bounded tool, curate memory/knowledge, and inspect provenance — through one coherent UI. Autonomy and self-bootstrapping are advanced extensions gated on this working.

## 0. Progress log

| Phase | Status | Delivered / verified | Next |
| --- | --- | --- | --- |
| **P0** | Done | ADR 0014; `AgentBackend` port + `AgentCapabilities` optional flags + `BackendRegistry` + NAR/Adaptive adapters + capability-guarded `agent.*` frames (`ui/tests/server/backend-registry.test.ts`); `runBoundedCode` vm-in-worker executor (`tests/unit/capability/executor.test.ts`); LM watchdog/refusal/backup + scripted tool-call double (`tests/unit/lm/watchdog.test.ts`); `adaptive` config skeleton + generated config artifacts; composer textarea/status fixes | G4 recorded in ADR 0014 (Pass, post Stage A) |
| **P1** | Done (core + polish) | Workspaces `Work · Knowledge · Operate` (`ui/src/client/core/workspaces.ts`, `workspace-switcher.ts`, mounted on both shells) + palette commands + Alt+1/2/3; shared focus URL hash + deep links (`store.ts`); Why? and Show in graph on agent answers (`chat-history-panel.ts`); overlay host wiring extracted for all shells (`overlay-wiring.ts`); status/provider chip + pending composer steer; Work status badge/runs/approvals/activity (`work-status.ts`); labeled offline demo + exit (`demo.ts`); container queries on `s-app-shell`; golden F1 test; ADR 0013 config twins cleaned; `overlay:shortcuts` visual cell; pre-existing UI gate debt cleared (`pnpm ui:verify`, `pnpm gate:check` green); `adaptive` fields published in `config-catalog.ts` with server config sync | Full approvals/steering with backend runs (P4) |
| **P2** | Done (F9 replay in P6) | `ComponentWorkspace` scan/validate/compile/snapshot/diff/rollback/disable/test (`packages/agent/src/capabilities/workspace.ts`); shared validation in `@senars/capability/component.ts`; `createWorkspaceBridge` path containment + high-risk `exec` gated by `ApprovalService` (`createWorkspaceExec`, `register_tool` declared-capability bridge); `register_tool` compiles and registers a bounded tool with approval gate; `components.*` and `connections.*` capability-gated protocol frames + Operate Components/Connections panel + component Activity provenance; adaptive config/presets surfaced via `config-catalog.ts`, `config-hud.ts`, `config.schema` and validated `config.set`; `examples/adaptive-agent.ts`; ADR 0015 (`esbuild` transpiler); F4 UI surface test; `pnpm check`, `pnpm gate:check`, `pnpm ui:verify`, `pnpm examples:check` green | P3 memory/context/curation; full F9 replay/checkpoint and F4 approval inbox with backend runs (P4/P6) |
| **P3** | Done (core) | `MemoryDocs` deterministic UTF-8/code-point projection with `_` exclusion and overflow paths-only; `cleanupExperience`/`appendExperience` (upstream cleanup semantics + fast-check property tests) and `buildContextPreview` prompt ordering/transform failure isolation; `memory.*`, `context.preview`, `knowledge.contradictions`, `knowledge.claim` capability-gated frames + handlers; NAR belief claim/contradiction projection; `s-knowledge-panel` (Review · Memory · Context) mounted in Knowledge workspace; unit/property/WS/UI tests; `pnpm check`, `pnpm gate:check`, `pnpm ui:verify`, `pnpm examples:check` green | P4 adaptive loop/state/waits, background runs/approvals; claim actions/audit/undo and MeTTa browse in P6 |
| **P4** | Done (core) | Pure upstream loop state machine + constant strings (`packages/agent/src/capabilities/loop.ts`, `tests/unit/capability/loop.test.ts`); `AdaptiveRuntime` with atomic `loop_state.json`/`experience.json`/`activity.json`/`runs/<id>.json`, durable slow waits, deterministic channel polling and wake, restart restoration with uncertain side effects never replayed, workspace tools/channels/transformations activated per step, `MAX_TOOL_CALLS` truncation, strict args validation, `send`/`nop` built-ins, undelivered-text retry; `agent.run.control` + `approvals.list`/`approvals.resolve` frames, capability guards, `onUpdate`/`onEmit` snapshots and streaming; `s-runs-panel` with runs/approvals/activity tabs and steer/pause/abort/resume/allow/deny; executor `exportName`/`args` for channel/transformation components; ADR 0016; unit/WS/UI tests (`ui/tests/server/adaptive-loop.test.ts`, `ui/tests/components/adaptive-runs-surface.test.ts`); `pnpm check`, `pnpm gate:check`, `pnpm ui:verify`, `pnpm examples:check` green | P5 provider resilience integration; P6 curation actions, selector/bootstrap, F3/F8 golden flows, docs/tours |
| **P5** | Done (core) | `withWatchdog` promise wrapper + watchdog tests; `AdaptiveRuntime` wraps every primary/backup model call with independent first-token/stall/total watchdogs and `runWithBackup` (one fallback on refusal/filter/empty/timeout/error, double failure keeps primary `BackupError`); `lm.backupProvider`, `lm.backupModel`, `lm.toolChoice`, `lm.timeouts.*` in `@senars/config`, `SENARS_ENV_MAP`, `.env.example`, generated config artifacts, `config.set` validation and `config.schema`; `agent.status.resilience` + `Backup ready`/`Backup used` chip in Work status; ADR 0017; WS/UI tests (`ui/tests/server/provider-resilience.test.ts`); `pnpm check`, `pnpm gate:check`, `pnpm ui:verify`, `pnpm examples:check` green | P6 curation actions, selector/bootstrap, F3/F7/F8 golden flows, docs/tours |
| **P6** | Done | `createKnowledgeCuration` over NAR `believe`/`revise`/`retract`/`question` with audit/undo snapshots; `knowledge.act`/`audit`/`undo`/`claims`/`metta.query`, `artifacts.list`/`read`/`export`, `share.create`, `agent.checkpoints`/`replay`/`checkpoint.restore`, `agent.bootstrap` frames + guards; NAR backend curation wiring and claim review queue; MeTTa browse/eval and Notebook export/share tabs; AdaptiveRuntime atomic checkpoints (ring 32), state diff, activity timeline and restore; `bootstrapWorkspace` regenerating/executing `send`/`nop`/`shell`; Replay tab in `s-runs-panel`, Bootstrap tools in `s-components-panel`; `adaptive-flows` tour, gallery Journey cell, ADR 0019, `docs/iter/substitutions.md`, README section, config env bindings, generated manifest/inventory; unit/WS/component/golden tests (`ui/tests/server/{knowledge-artifacts,adaptive-replay,adaptive-bootstrap}.test.ts`, `tests/unit/capability/bootstrap.test.ts`, `ui/tests/scenarios/golden-path/knowledge-curation-export.spec.ts`); `pnpm check`, `pnpm gate:check`, `pnpm capability:gate`, `pnpm ui:verify`, `pnpm examples:check` green | P7 exceedance; visual-lane baseline PNG, fragmented tool-call reconstruction, file/CLI config precedence |
| **P6 closeout** | Done | `ui/src/server/backends/adaptive-stream.ts` reconstructs fragmented `text-delta`, `reasoning-delta`, `tool-input-start`/`delta`/`end` and `tool-call` chunks (AI SDK provider V3 and `fullStream` shapes) into `AdaptiveModelTurn` with reasoning/usage diagnostics and incomplete/malformed-call rejection; `callModelWithWatchdog` observes each chunk so first-token/stall/total watchdogs stay independent; `AdaptiveRuntime` accepts promise or stream generators and records reasoning/usage on experience as configured; `createMockModel` gains `fragmentToolCalls`/`reasoning` streaming options; `--config <path>` flows through `parseCommonFlags` → `createAgentFromEnv` → `loadConfig`, `resolveNarOverrides` puts CLI `narConfig` above file/env and `systemOne`; tests (`ui/tests/server/adaptive-stream.test.ts`, `tests/unit/config/adaptive-precedence.test.ts`); Journey visual-lane baseline `adaptive-knowledge-curation-linux.png` generated and verified; ADR 0020; generated aliases/inventory; `pnpm check`, `pnpm gate:check`, `pnpm capability:gate`, `pnpm examples:check`, `pnpm ui:verify` green | P7 exceedance |
| **P7** | Done | `exceedance.ts` pure substrate (feedback→proposals, role/depth/child-bounded delegation planner, bounded MeTTa eval + deterministic NAL deduction/revision, per-run step/token budgets with audited decisions); four independent `adaptive.*` config sections + env/catalog fields + optional `supports` flags and frame guards; 20 P7 protocol frames, `exceedance()` ops, `delegate` builtin spawning bounded child runs (`parentId`, `role`, `budget`), approval-gated proposal apply; Exceed tab in `s-runs-panel` with run hierarchy/budget rendering; deterministic scripted Adaptive backend in golden server + `/test/reset-all` backend isolation; F3 golden flow; unit/WS/component tests (`tests/unit/capability/exceedance.test.ts`, `ui/tests/server/p7-exceedance.test.ts`, `ui/tests/components/adaptive-runs-surface.test.ts`, `ui/tests/scenarios/golden-path/adaptive-exceedance.spec.ts`); ADR 0021, `.env.example`, docs; `pnpm check`, `pnpm gate:check`, `pnpm capability:gate`, `pnpm examples:check`, `pnpm ui:verify` green | F7 spend view; optional source-level shadow-CI self-modification |
| **P7 closeout** | Done | `AgentStatus.spend` accumulator across primary/backup model calls (calls, tokens, latency, backup/failure counts, provider/model attribution) rendered by `s-provider-spend` in the provider overlay and `config-hud` Provider section; `ShadowCiRunner` + `createShadowCiRunner` reusing `ShadowWorktreeManager`/`withShadowWorktree`/`shadowChange` with path containment, `.ts` and size bounds, passing-CI + `high`-risk approval landing, `selfmod.status`/`selfmod.propose` frames guarded by `supports.selfMod`, patch/diff/verdict on `ImprovementProposal`, Exceed tab form, scripted shadow CI in the golden agent server with F3 golden coverage of spend + patch→CI→approval→landing; tests (`ui/tests/server/{provider-spend,self-mod-shadow-ci,shadow-self-mod}.test.ts`, `ui/tests/components/provider-spend.test.ts`, `ui/tests/scenarios/golden-path/adaptive-exceedance.spec.ts`); ADR 0022, generated aliases/inventory, README/docs; `pnpm check`, `pnpm gate:check`, `pnpm capability:gate`, `pnpm examples:check`, `pnpm ui:verify` green | None |
| **UI/UX consolidation** | Done | Collapsed Work · Knowledge · Operate into one unified system on `/`: removed `s-workspace-switcher`, `workspaces.ts` and the three-mode tabs/hrefs; added `s-unified-drawer` (Chat · Knowledge · Agent · Operate, lazy-mounted, one header `Panels` launcher + `drawer:open` events + `panel.*` palette commands) and `s-space-hud` (floating graph controls); enabled SpaceGraphJS `ZoomBandsPlugin` + `ZoomUIPlugin` alongside Minimap/LOD and registered 5 SpaceGraph-native layouts (`circular`, `grid`, `cluster`, `tree`, `spectral`) in `layout-registry`; consolidated duplicate no-model/status chrome; refreshed tokens (palette, typography, spacing) for contrast and legibility; fixed mobile horizontal overflow; auto-open Knowledge panel on `/apps/explore/` with idempotent `show()`; pixel baselines opt-in (`VISUAL_PIXEL=1`), stale legacy E2E specs and load-flaky `operate-reasoner`/`scenario-replay` moved to non-blocking lanes with coverage references; README regenerated; `pnpm check`, `pnpm gate:check`, `pnpm capability:gate`, `pnpm examples:check`, `pnpm readme:check`, `pnpm ui:verify` green | P8 UI/UX evolution (§11) |
| **Final verification** | Done | Full §8 gate sweep green: `pnpm check` (214 files / 1506 tests), `pnpm gate:check`, `pnpm deps:gate`, `pnpm exports:audit`, `pnpm refs:scan`, `pnpm capability:gate` (155/155), `pnpm capability:inventory:check`, `pnpm examples:check` (6), `pnpm readme:check` (57 sections), `pnpm ui:verify` (typecheck, unit, design, craft, 7 golden flows, gallery). One `operate-reasoner.spec.ts` 90 s timeout under load passed on isolated and full re-run (§8 test-agility policy) | None — future work tracked outside this plan |
| **P8.1 Clarity** | Done | Symmetric `fitView` insets clear the floating HUD; pure `FOCUS_OPACITY_STOPS`/`computeFocusOverlay`/`focusNeighborhood`/`applyFocusOverlay` dim out-of-neighborhood WebGL nodes, DOM cards and edges with a legible floor; `s-space-hud` focus trail breadcrumbs + Back button + `Backspace` shortcut via `$focusStack`; `UrlState.drawer`/`drawerTab` + `currentPermalink`/`copyPermalink` restore focus, layout, camera center/zoom and drawer section; `s-unified-drawer` searchable capability index (`paletteCommands` + `matchCommands`) with keyboard navigation, resizable width, mobile sheet handle and Copy link; calm first-run empty state, contextual 3-step `s-first-run-tour` (ask → Why? → drawer) and `senars setup` provider remedy; deduped no-model prompt; unit tests (`focus-overlay.test.ts`, `unified-drawer.test.ts`) and golden `p8-clarity.spec.ts`; `pnpm ui:verify` (134 files / 978 tests, 6 golden flows), `pnpm check` (214 files / 1506 tests), `pnpm gate:check`, `pnpm capability:gate`, `pnpm examples:check`, `pnpm readme:check` green | P8.2 Craft: composer/conversation polish, theme parity, a11y and target sizes |
| **P8.2 Craft** | Done | `applyTheme` syncs the runtime `theme` facade and emits `theme:change`; `spacegraph-viewport` repaints canvas cards, lens deltas and focus overlay on theme change; generated `tokens.css` and `base.css` give `:root[data-motion="reduced"]` parity with `prefers-reduced-motion`; `AccessibilityLayer` keyboard mirror of every canvas node/edge with Enter/Space select, Escape clear and focus announcements; `mountLiveAnnouncer` announces approvals, active runs, completion and assertive errors without spam; chat actions always visible on hover/touch/focus with ≥28px targets, markdown tables, keyboard grounding chip, token-driven motion, and non-empty clipboard error handling; composer controls ≥28px; tests (`theme-parity.test.ts`, `live-announcer.test.ts`, `chat-history-panel.test.ts`, golden `p8-craft.spec.ts`); `pnpm ui:verify` (137 files / 989 tests, 7 golden flows), `pnpm check` (214 files / 1506 tests), `pnpm gate:check`, `pnpm capability:gate`, `pnpm examples:check`, `pnpm readme:check` green | P8.3 Power: undo/share, performance & scale, optional live telemetry |
| **P8.3 Power** | Done | Audited curation `redo` (`knowledge.redo`/`knowledge.redone` frames, `KnowledgeCurationOps.redo` with before/after truth snapshots, audit-log Redo button, `⌘Z`/`⌘⇧Z` shortcuts) plus permalink and focus restore on reconnect; `visibleRows` caps long audit/activity lists with Show more; `glyphNodeType` switches to `InstancedNode` above 1000 nodes; `telemetryOverlay` (`ChartNode`/`MeterNode`/`ProcessNode` + `FlowEdge`) off by default behind HUD `Telemetry` toggle with non-fatal unsupported-channel reporting; tests (`scale.test.ts`, `telemetry-overlay.test.ts`, extended `knowledge-curation.test.ts`, golden `p8-power.spec.ts`); full §8 sweep green | P8.4 Proof: Journey gallery ≤6 cells, recorded flow tour, docs/drift, gate sweep |
| **P8.4 Proof** | Done | Journey gallery (1 cell ≤6) and 8 recorded `@golden` flow tours (F1/F3/F5/F10, derivation trace, P8.1–P8.3) green; `docs/readme/adaptive-agent.md` updated and `README.md` regenerated; capability inventory refreshed for `knowledge.redo`; final sweep green: `pnpm ui:verify` (138 files / 992 tests, 8 golden flows, gallery), `pnpm gate:check`, `pnpm check` (214 files / 1506 tests), `pnpm capability:gate` (155/155), `pnpm capability:inventory:check`, `pnpm examples:check` (6), `pnpm readme:check` (57 sections) | P8.5: remaining §11.1 tracks (DOM-aware minimap, hover magnifier/lasso, bundle-size ratchet) |
| **P8.5 Navigation & budget** | Done | Replaced the WebGL-only `MinimapPlugin` blob with a DOM-aware interactive `graph-minimap` driven by `graph:minimap-snapshot` from `spacegraph-viewport` (DOM HtmlNode card rects, glyphs, edges, camera viewport rect; click/drag pan, node select, hide button, 2D fallback); added `graph-peek.ts` (`peekLens`, `pointInPolygon`, `lassoSelect`, `lassoPathData`) and opt-in HUD/palette `Peek`/`Lasso` controls (hover magnifier, Shift+drag or lasso-mode scope selection); added `ui/bundle-budget.json` + `ui/scripts/bundle-budget.ts` ratchet enforced by `postbuild` and `pnpm ui:bundle:check` (50/54 chunks, 407.9/416.0 KiB gzip); tests (`minimap-peek.test.ts`, golden `p8-navigation.spec.ts`); full §8 sweep green: `pnpm ui:verify` (139 files / 1001 tests, 15 design, 222 craft, 9 golden flows, gallery), `pnpm check` (1506 tests), `pnpm gate:check`, `pnpm deps:gate`, `pnpm exports:audit`, `pnpm refs:scan`, `pnpm capability:gate` (155/155), `pnpm capability:inventory:check`, `pnpm examples:check`, `pnpm readme:check`, `pnpm aliases:generate --check`, `pnpm ui-build` | P8.6 configurable interface shell |
| **P8.6 Interface shell** | Done | Evaluated the original three-workspace UI against the unified shell: kept the unified default, restored the original toolbar-first feel as the `classic` preset, and made every region configurable. Light-DOM shell regions (`s-shell-topbar`, `s-shell-toolbar`, `s-shell-panels`, `s-shell-canvas`, `s-shell-drawer`, `s-shell-composer`) render from `$shell` derived from validated `shell*` config fields; presets `unified` (default), `classic` (workspace tabs Work/Knowledge/Agent/Operate, always-on toolbar, no HUD), `focus`, `chat` (left drawer open) and `canvas`; palette commands `view.shell.*`, Settings → Interface, and `#shell=<preset>` URL restore; local UI preferences now survive server `config.schema`/snapshot sync; `unified-drawer` supports left/right side and side-aware resize; tests (`ui-shell.test.ts`, golden `p8-shell.spec.ts`); docs updated (`adaptive-agent.md`, README regenerated) | P8.7 final §11.1 track polish |
| **P8.7 Track polish** | Done | Closed the last §11.1 target gaps: parallel/bidirectional links bundle into `BundledEdge` (bounded strands/spread) and flow-enabled links render as `FlowEdge` (`edge-bundling.ts`, `spacegraph-viewport.ts` sync); drawer `Pin` persists across reloads and resists Escape, `Pop out` opens the current section in a compact detached tools window; mobile `.sheet-handle` drags and arrow-keys snap between 35/70/92% detents (`sheet-snap.ts`); tests (`tests/craft/edge-bundling.test.ts`, extended `tests/components/unified-drawer.test.ts`); docs updated | P8.8 classic elegance & capability parity |
| **P8.8 Classic elegance** | Done | `cluster` layout groups by node `kind` on both renderers (`kind-cluster.ts` deterministic macro/micro rings, `clusterBy: 'kind'`, glyph node kind propagated in the viewport); classic workspace tabs support Arrow/Home/End activation with focus; removed inline shell styles in favor of tokenized `.panel-dock`/`.empty-actions` and consolidated dock panel ids through `panelKindsWhere`; drawer rail/header focus-visible parity; panel commands auto-enable the dock in dock-less presets so no capability dead-ends; tests (`kind-cluster.test.ts`, `panel-commands.test.ts`, `ui-shell.test.ts`); bundle budget cap deliberately raised 416→420 KiB for the clustering module | P8.9 modeless simplicity |
| **P8.9 Modeless simplicity** | Done | Section launchers are modeless toolbar buttons (`aria-current`, no tab/mode semantics) that open the shared drawer; `view.minimap` auto-enables the minimap when a preset hides it, matching panel-command dock recovery so every capability stays reachable from any preset; config label reflects section launchers; tests (`ui-shell.test.ts`); docs updated | P8.10 progressive disclosure polish |
| **P8.10 Progressive disclosure** | Done | Drawer header keeps primary actions visible (Index, Copy link, Close) and folds Pin/Pop out into a keyboard-accessible More disclosure; added `view.telemetry` palette command so the live telemetry overlay is reachable without the HUD or minimap; tests (`unified-drawer.test.ts`, `ui-shell.test.ts`) | P9.1 neurosymbolic proof surfaces |
| **P9.1 Neurosymbolic proof** | Done | Unified chat shows answer truth chips and the latest derivation proof (`summary` truth + steps + Trace in graph) when the proof postdates the last user turn; Knowledge adds a Proofs browser (goal, final truth, engine, step list, Focus goal, Trace) driven by projected derivation-record blocks; shared `core/derivation.ts` (`latestDerivationRecord`, `currentDerivationRecord`, `tracePayloadOf`, `derivationRecordFromPayload`) replaces duplicate parsing in Ask and chat overlays; tests (`chat-history-panel.test.ts`, `knowledge-panel.test.ts`) | None — plan complete |

**Implementation notes (P0 findings):**
- No-agent WS echo branch (`ui/src/server/index.ts`) bypassed `handleClientMessage`; G1 routes frames through the catalog whenever any backend is active, leaving `startTestServer` echo intact.
- AI SDK v7 executes tools declared with `execute` even under `stopWhen: stepCountIs(1)`; §5.7 policy of declaring tools without `execute` is required for unexecuted single-step calls.
- `createWasiSandbox` remains a timeout-only host closure; new agent code uses `runBoundedCode` in `@senars/capability`.
- Pre-existing UI gate debt cleared in P1: `fast-check` named import, `shortcuts.ts` anchor, `config-editor.ts` v4 user content parts, `overlay:shortcuts` visual cell, `TSX_TSCONFIG_PATH` sanitized in `scripts/gates-consolidated.ts`, stale `'mock'`/`'webllm'` provider defaults cleaned (ADR 0013).
- Latent UI bugs exposed by shared focus and fixed in P1: `graph3d.ts` unguarded `pluginManager.getPlugin`, `overlay.provider` missing from the intent catalog, `s-app-shell` missing `hydrateFromUrl()` / overlay host / overlay registrations.
- P2: `typescript@7.1.2` has no JS compiler API; `esbuild@0.28.2` added to `@senars/capability` (ADR 0015). Stale `@senars/worlds` workspace references fixed to `@senars/games` so `pnpm install` resolves.
- P2 polish: `exec` in `createWorkspaceBridge` is closed unless an `ApprovalService` grants a `high` risk verdict; `createWorkspaceExec` uses `execFile` with `shell: false`, workspace cwd, timeout and output cap. `adaptivePresets`/`resolveAdaptivePreset` keep preset capability flags in `@senars/config/adaptive`; client `UiConfigSchema.adaptive`, `config-catalog.ts`, `config-hud.ts` and server `config.schema`/`config.set` share the same validated schema so config updates work with no NAR engine.
- P3: `MemoryDocs` uses non-fatal UTF-8 decode + `.trim()` and code-point counts; `cleanupExperience` drops leading `role: tool` messages after char-budget truncation so the invariant holds; `createAdaptiveBackend` provisions `MemoryDocs` automatically when `workspaceRoot` is set. `s-knowledge-panel` mounts in `app-chrome` for Knowledge workspace apps only.
- P4: `AdaptiveRuntime` owns loop state, experience and run persistence; `createAdaptiveBackend` is a synchronous factory over it and preserves the labeled skeleton response when no `generate` double is injected. `nop`/fast-step cap end the foreground `chat` call at a durable slow wait and resume in the background via `onEmit` streams; the executor generalizes `exportName`/`args` so workspace channels and transformations run in the same bounded worker without new dependencies. Approval requests are in-memory; a pre-restart pending approval is not restored (ADR 0016).
- P5: `lm.*` resilience fields live in the canonical config catalog, server `config.schema`/`config.set`, client `UiConfigSchema` and generated config artifacts; `AdaptiveRuntime` applies watchdogs + backup to every model call, including retries. Without an injected `backup` generator, a configured backup pair is a health/status indicator only and refusals record `Backup unavailable` (ADR 0017).
- P6: Curation audit/undo snapshots are per-backend in-memory (ADR 0018); `agent.backends` is published on connect and `agent.select` switches the active backend for subsequent frames.
- P6 completion (ADR 0019): checkpoints persist loop state + experience only (never replay side effects); `knowledge.claims` gives a non-empty review queue on ordinary NAR scenarios; `knowledge.metta.query` evaluates bounded MeTTa expressions via `evaluateMeTTaExpression`; `agent.bootstrap` reuses `ComponentWorkspace.write`/`test` with declared capabilities and approval-gated `exec`; golden F5/F10 use `testControl.resetAll()` for isolation. Visual-lane baseline `adaptive-knowledge-curation-linux.png` was generated after full package `dist` builds (`pnpm publish:build` plus `.mjs` subpath emission for source-tree `exports`) and verified by the visual Playwright lane; the baseline itself is committed, while `dist` builds remain outside `pnpm ui:verify`.
- P7: all Stage C config flags are off by default across presets; `agent.pending` now persists steer input in loop state until consumed so rapid background wakes cannot drop `agent.pending` frames. `/test/reset-all` reselects the `nar` backend to keep golden flows isolated when the scripted Adaptive backend is registered.
- P7 closeout (ADR 0022): spend recording does not force extra `agent.status` notifications on every model call, preserving `agent.runs` ordering for P7 delegation tests; `ShadowCiRunner` is injected (never auto-created in the default UI server) so shadow CI runs only in opt-in deployments; `AdaptiveRuntime.attachShadowCi`/`approvalService` let the golden server share the runtime's approval manager with a scripted CI runner.

---

## 1. Decisions, scope, and success

### 1.1 Decisions

| Decision | Choice |
| --- | --- |
| Host | SeNARS monorepo, one build/toolchain/gate suite. No second host, UI framework, scheduler, registry, database, or provider SDK. |
| Agent runtime | **Two peer backends behind one port**: existing NAR agent (unchanged) and Adaptive backend owning Iter-style loop semantics. Same runtime/services/UI; not a mode inside NAR's macro-cycle. |
| Capability home | `packages/agent/src/capabilities/`; small reusable substrate additions in existing `lm`, `capability`, `io`, `tools`/`motor`, `loop`/`autonomy`/`state`. No dedicated Iter package unless it outgrows its home. |
| UI | One unified system: full-bleed SpaceGraphJS canvas + one composer + one top status rail + one lazy tool drawer (Chat · Knowledge · Agent · Operate), shared focus, command palette; existing apps become presets/deep links, not modes. |
| Components | Workspace files (`tools/`, `channels/`, `transformations/`, `memory/`), schema-validated, compiled, isolated, activated by immutable snapshot using existing tool/plugin paths. Reuse self-tool/approval/shadow tooling for high-risk changes. |
| Persistence | Per-session workspace files (`loop_state.json`, `experience.json`, `panel.md`, component dirs). Full transcript remains audit history; request context comes from one bounded view. |
| Execution isolation | Bounded executor with explicit capability bridge (vm-in-worker or permission subprocess; choice in ADR). Capability-scoped trust, not an OS security boundary; OS sandbox for hostile code. |
| Provider | Existing AI SDK + `LMService` multi-provider registry; add only Iter watchdog, refusal/backup policy, and backup config. Scripted provider is an injected test/demo double only (ADR 0013). |
| Parity bar | Approximate functional parity via capability/flow checklist; not byte-exact messages, variable names, or Python oracle. Upstream strings/defaults summarized in §5.9. |
| Delivery | Stage-gated: prove assumptions (P0) → shippable UX/self-extension/context (Stage A) → autonomy/parity (Stage B) → optional cognition/improvement (Stage C). |
| Licensing | SeNARS is AGPL-3.0; Iter is MIT. Retain MIT attribution when copying upstream strings/assets. No new third-party license decision. |

### 1.2 Scope and non-goals

- **Stage A (P1–P3):** UI/navigation/UX fixes, Work controls, labeled offline demo, components + bounded executor + Operate review, memory/bounded experience/context inspector, config/presets.
- **Stage B (P4–P6):** Adaptive loop/durability/channels, background runs/approvals, provider resilience, knowledge curation actions, selection/self-bootstrap, complete flows/tours/docs.
- **Stage C (P7):** Learning/improvement surfaces, multi-agent delegation, optional MeTTa/NAL/governance/budget instrumentation.
- **Non-goals:** ground-up rewrite; porting Iter's Python TUI or loop verbatim; a separate `iter` app; Pi/Python runtime; byte-exact upstream oracle; fourth workspace or new app per use case.

### 1.3 Success signals

1. Clean checkout → offline demo completes unattended; scripted/demo mode is labeled with an exit to live setup.
2. Essential flows (§3.3) pass in UI tests with scripted provider/clock; three signature moments work from the default entry.
3. A new tool written by the agent is usable next turn, reviewed before/after activation, and can be disabled/rolled back.
4. Context inspector matches the actual prompt; memory/bounded experience respect budgets.
5. Existing NAR UI flows and gate suite remain green; no new runtime dependency beyond an optional single transpiler.
6. All deliberate divergences from upstream are recorded in one substitution register (§5.9).

---

## 2. SeNARS alignment and extension seams

| SeNARS principle | Design rule |
| --- | --- |
| System 1 proposes; System 2 derives; gates admit and record | Agent-authored tools/channels/transformations/observations are System 1 artifacts and operational data: validated, sandboxed, budgeted, recorded. Tool outputs never become beliefs directly; NAL/MeTTa promotion uses normal admission paths. |
| Event-sourced provenance | Adaptive transitions, waits/wakes, component activation, sends, model attempts, tool calls emit existing domain events and budget accounting; Activity renders that provenance. |
| Bounded cognition (AIKR) | All loops, experience, memory projection, output, execution and waits use configurable bounds (§5.9); existing budget scopes apply. |
| Epistemic firewall / governance | Dynamic components are untrusted; high-risk activation can require `ApprovalService`; source-level self-modification stays on `ShadowWorktreeManager` + shadow CI + approval. Memory is operational, not beliefs. |
| One runtime, one UI, two backends | NAR and Adaptive share config, providers, tools, events, protocol, and UI. NAR cycles are untouched. |
| Default-safe | Adaptive/self-modifying behavior opt-in via config/profile; scripted providers only as injected doubles; no network by default in the bot path. |
| Repo conventions | `packages/config` zod schema/defaults/env/parameter ledger; `packages/profiles` artifacts; `packages/protocol` + `PROTOCOL_SPECS`/`SERVER_HANDLERS`; registered surfaces/compositions; `docs/readme/*` generation; visual/design/craft gates; `senars demo` tours; `AGENTS.md` test rules. |

**Extension seams (how future work plugs in without rework):**
- **New backend/agent:** implement `AgentBackend` + register; UI selector and capability-gated panels adapt; no server fork.
- **New capability/use case:** add to the unified tool drawer as a section/tab or overlay surface; register surface, add config fields and protocol frames as needed.
- **New run type/tool/channel/transform:** workspace component contract (§5.5); appears in Components/Activity automatically.
- **New settings:** one schema field + catalog registration; Config HUD renders it.
- **High-risk automation:** approval service + shadow validation path; no bespoke safety path.
- **Knowledge analysis:** optional components/transformations calling NAR/MeTTa; never coupled to adaptive control loop.

---

## 3. UI/UX: information architecture, use cases, flows

### 3.1 Information architecture: one unified system and a shared focus

*Consolidated 2026-12-26 (P1's three workspaces were retired; §0 retains the history).*

- **One system:** root `/` hosts a full-bleed SpaceGraphJS 3D canvas, one docked composer, one thin top status rail, and one lazy-mounted tool drawer (`s-unified-drawer`: Chat · Knowledge · Agent · Operate). No top-level mode switch, no navigation to separate workspaces, no fourth app.
- **Persistent chrome:** `SeNARS` wordmark + connection/provider status + one actionable no-model/demo chip + `Panels` launcher + compact `Runs / Approvals / Activity` counts + palette (`⌘K`) + settings. `s-space-hud` floats over the canvas (search, layout, fit, minimap, panels, palette); SpaceGraph's `ZoomBandsPlugin` + `ZoomUIPlugin` own zoom bands and scale readout.
- **Shared focus:** selected claim/goal/run/tool/artifact is URL-addressable (`focus=`), survives drawer/section changes, and highlights in the canvas, inspector, events and trace. `Show in graph` focuses in place; Back restores the previous focus.
- **Tool drawer sections:** **Chat** (conversation, Why?, Show in graph); **Knowledge** (`s-knowledge-panel`: Review/Memory/Context/MeTTa/Notebook with audited curation, undo, export/share); **Agent** (`s-runs-panel`: Runs/Approvals/Activity/Replay/Exceed with steer/abort/resume, allow/deny, checkpoints, learning/delegation); **Operate** (`s-components-panel`: components source/diff/capabilities/sandbox test/enable/rollback, bootstrap, connections/channels). Provider, settings, explain and approval dialogs remain single-pattern overlays.
- **Legacy `/apps/*` deep links:** kept as composition/preset aliases under `s-app-shell` + `app-chrome` without mode tabs; `/apps/explore/` opens `s-knowledge-panel` by default via idempotent `show()`. Retire/merge overlap rather than adding apps.
- **Progressive disclosure:** calm graph + composer + one actionable status chip on first run; every deeper capability is one `Panels` click or one `⌘K` command away. Advanced instrumentation never competes with the default task; no LM provider is a first-class supported path (labeled offline demo + `senars setup` remedy).
- **Evolution target:** §11 (P8) refines framing, navigation memory, accessibility, aesthetics, performance and onboarding toward general-purpose perfection.
- **Keyboard/accessibility:** workspace switching, focus palette/search, approvals, run pause/abort, drawer tabs, palette actions scoped to workspace/selection; landmarks, focus management, live-region status announcements, reduced motion; container queries and mobile sheets.

### 3.2 Use cases

| Use case | Value | Home | Minimum design support | Stage |
| --- | --- | --- | --- | --- |
| General agentic tasks & orchestration | Multi-step goals, tools, approvals, follow-ups | Work | Composer/pending, run status, approvals, artifacts, Why? | A |
| Background/autonomous missions | Continue unattended, resume after restart | Work + Operate | Runs board, steer/pause/abort/resume, wait/wake, recovery | B |
| Multi-agent delegation | Divide work, hand off, cooperate | Work (+Operate) | Roles in runs, delegation cards/tree, shared state | B/C |
| Self-extension / tool crafting | Add/fix capabilities without redeploy | Operate + Work | Source/diff, schema/capabilities, sandbox test, enable/rollback | A basic, B full |
| Explain & teach | Legible, verifiable uncertain reasoning | Work + Knowledge | Why? with truth/evidence/trace, copy/export, glossary | A |
| Knowledge curation / truth maintenance | Resolve conflicts, revise/retract with audit | Knowledge | Review queues, claim inspector, actions, audit/undo | A review, B actions |
| Research/decision notebook | Claims + evidence + traces → shareable brief | Knowledge + Work | Notebook cards, source links, export/share | A basic, B full |
| Memory & context management | Control what the agent remembers/sees | Knowledge (+drawer) | Memory editor, budget, context inspector | A |
| Model/provider & budget control | Pick/test/recover models; control spend | Chrome + Operate | Model picker, health, fallback/timeout config, spend | A |
| Observability, debug, replay | What happened/why; reproduce incidents | Operate | Activity filters, trace jump, checkpoints, replay, diff | A basic, B full |
| Learning / self-improvement | Preference/datasets; propose-test-approve changes | Operate | Preference capture, experiment/proposal queue, shadow CI, approval | B/C |
| Experiments, simulation, benchmarks | Compare strategies; demonstrate value | Operate (+Knowledge) | Scenario presets/run compare/metrics; studio/lab/arcade reuse | B/C |
| Interop, import/export, sharing | Knowledge in/out; MCP/transports; share artifacts | Knowledge + Operate | Narsese/MeTTa/notebook import/export, transport config, copy/share | A basic, B full |
| Safety, approvals, audit | Human-gated risky actions, recorded | Operate | Approvals queue, risk/capability context, audit/config log | A |
| Onboarding | Discover value/terms quickly | All | Offline demo, tours, glossary/tooltips, shortcuts, palette | A |

### 3.3 Essential flows (simulated)

1. **First run, no credentials.** Open → calm Work entry, status "No model configured" + primary actions → "Try offline demo" (explicit badge) → scripted answer + Why? → exit to setup/model picker. *Support:* demo badge/exit, actionable status, `senars setup` guidance, no dead ends.
2. **Ask → Why? → provenance.** Question streams in conversation (composer untouched) → answer with Why? opens truth/evidence/sources/trace → "Show in graph" focuses Knowledge node → back restores Work focus. *Support:* shared focus, Why? on answers/claims/results, explain/inspector/trace reuse, deep links.
3. **Multi-step task with consent/steering.** Multi-step job shows progress/tool calls; risky call requests approval (risk/capability/args; allow/deny/remember) → continues; correction queued while running shows pending → applied at next safe point; pause/abort. *Support:* run status, approval card/queue, pending indicator, steer/abort, tool rendering.
4. **Self-extension.** Ask for a tool → proposal shows source/diff/schema/capabilities/sandbox test results → approve/enable → works next step → disable/rollback with history. *Support:* component version/diff, capability list, test results, enable/disable/rollback, approval, Activity entries.
5. **Knowledge curation.** Knowledge review queue → select contradiction → compare claims/truth/evidence → revise/retract or ask agent → confirmed action audited; graph/detail updates; undo. *Support:* queue, claim inspector, protocol wrappers over existing NAR actions, audit/undo, selection sync.
6. **Memory & context.** Context inspector shows included memory/experience/tool context with budgets/truncation → edit memory → usage updates → reflected next turn. *Support:* context preview, memory editor, budget warnings, settings links.
7. **Provider & budgets.** Status chip → provider/model picker + health/test, backup model, spend/latency/timeouts → save → fallback events in Activity. *Support:* picker/test, fallback/timeout config, health/spend, backup indicator.
8. **Background mission (B).** Start mission in Work → runs/waits/wakes; runs board shows state/approvals; reopen/restart restores; completion yields artifact. *Support:* runs board, persisted runs, approvals, wait/wake, artifacts.
9. **Monitor, debug, replay.** Bad answer → Activity filters to run → trace/explanation from answer → gates/budget → checkpoint rewind/replay → state diff → return to Work. *Support:* Activity jump/filters, trace/gate/checkpoint reuse, replay/time-travel.
10. **Share/export/teach.** Claim/trace → notebook/brief → include Why? cards → export Markdown/Mermaid/Narsese or copy link; link restores view. *Support:* artifact actions, export endpoints, shareable URL state.
11. **Learning/improvement (C).** Feedback + note on answer → datasets/metrics → evaluation or self-mod proposal → diff + shadow CI results → approve/reject (audited). *Support:* preference capture, experiment/proposal views, ApprovalService + shadow worktree, audit.
12. **Multi-agent orchestration (B/C).** Choose agents/roles → delegation tree/cards with status/budgets/approvals → handoff/aggregate into Work/Knowledge. *Support:* roles in runs, delegation view, shared artifacts.

### 3.4 Audit fixes and signature moments

Screens audited: `ui/screenshots/{batch21-s120-default,batch20-s119-default,batch20-s119-explain,batch21-s120-focus,p16-app-console,p18-catalogs-overlays,p19-hud-graph,p19-notebook-workspace}.png`; baselines `ui/tests/visual/baselines/chromium/{chat-streaming,chat-tool-approval}-linux.png`.

| Finding (evidence) | Required change |
| --- | --- |
| Graph-first default unreadable; cyan-on-cyan selection (`batch20/21`) | Calm Work/chat-first entry; fit relevant selection; semantic zoom/LOD; legible label floor; fix contrast tokens. |
| Composer mirrors streamed output (`composer.ts:604`); provider looks like error (`LM: None`, red dot, `composer.ts:710`) | Textarea holds user input only; streaming in conversation; pending marked; status chip provider+model actionable. |
| Overlay chrome inconsistent ("INSPECTOR Inspector", "HELP Prompt user"; collisions) | One overlay header pattern; consistent type/spacing tokens; no duplicate titles. |
| Dead-end states ("No view adapter for this shape" repeated; bare console) | Graceful fallback summary; one primary next action per empty/error state. |
| Responsive/a11y gaps (chips overflow; only `app-layout.ts:88-101` responsive; light-theme wash-out) | Wrapping/overflow chips; container queries on shell; contrast/focus per craft/design gates; mobile sheets. |
| Capability data scattered | One Agent workspace drawer reusing inspector tabs; deep-links into workspaces. |

**Keep:** dark instrument identity, graph+chat workspace, inspector tabs, mode chips, token counter, connection state, palette, design/craft/gallery gates.

**Signature moments:** (1) **Answer with Why?** attached evidence/provenance; (2) **Agent at work** — live status/run/approval/activity; (3) **Self-extension in one demo** offline. **Budgets:** default node/label budget, semantic zoom, interaction responsiveness.

---

## 4. Capability model and reuse

### 4.1 Capability targets

| Capability | Current/reuse | Target | UI/consumer | Stage |
| --- | --- | --- | --- | --- |
| Adaptive loop/pacing/durability | `AutonomyHeartbeat`, `CognitiveLoop` are periodic/in-memory; `events.Signal` in-process | Adaptive backend runs Iter-style loop: user task vs observation, burst/slow wait, persisted state, restart/wake | Status, mode selector, Activity, runs board | B |
| Component capability | `ToolRegistry` register/unregister; `PluginLoader`/`PluginContext` (unwired); `register_tool` shadow-validates then `not-supported` (`tools/src/adapters/self/register-tool.ts:26-35`) | Workspace scan/validate/compile; snapshot activation via tool/plugin path; isolation; version/diff/rollback | Components panel, Activity, config | A basic/B full |
| Bounded execution | `wasi-sandbox.ts:61-71` timeout-only; `tools/adapters/code-exec.ts` allowlist | Executor with memory/time limits and capability bridge; approval for high risk | Components tests, Activity; reusable | A |
| Channels | `@senars/io` connections (`packages/io/src/connections/*`) | Receive/send component contract + adapters; send-only delivery invariant | Activity, channel status | A/B |
| Memory documents | Cognitive memory exists; no editable prompt-projected docs | Deterministic `memory/` projection, underscore exclusion, 3,000-char budget | Memory editor, context inspector | A |
| Bounded experience + context inspector | Generic truncation (`packages/agent/src/compaction.ts`) | Preservation/cleanup view over transcript; "what is in prompt" preview | Context inspector, usage meters | A |
| Provider resilience | AI SDK `7.1.14` has `toolChoice`, single-step default `stopWhen`, `timeout`, abort; multi-provider registry (`model-factory.ts:67-80`); `LMService` accounting/selection | Watchdog (first/stall/total), refusal/empty/error backup once, backup config, tool-call policy | Status backup indicator, Activity/health | A/B |
| Runs/tasks + approvals | Per-chat stream/cycle control; `s-tool-approval`, `ApprovalService`, `cycle-controls` | Run model/status/budget/agent; runs board; approvals inbox; background runs | Work/Operate; audit | A basic/B |
| Knowledge curation | Graph/lenses, `s-inspector`, `s-explain`, contradiction badge, `node-detail-drawer`, NAR beliefs/derivations | Claim/goal inspector, review queues, actions with audit/undo, MeTTa browse | Knowledge; NAR-first differentiator | A review/B actions |
| Self-bootstrap | No runtime equivalent; source-level self-tools/shadow workflow | Optional bootstrap tools until seed components validate; scripted regression | Components/tour | B |
| Observability | Events, telemetry, `s-events`, LogStore, studio/instrument components | Generic Activity over existing events/budget; trace/replay/checkpoint integration | Operate | A basic/B full |
| Backend/agent control | One NAR agent per UI server; `NarLike` (`ui/src/server/server-utils.ts:36-73`) | `AgentBackend` port, registry, selector, optional capabilities, deep links | Chrome + all workspaces | A/B |
| UI controls/IA | App shell/composition/surfaces; legacy + app shells | Three workspaces, shared focus, chrome controls, drawer, presets, responsive/a11y | All | A |
| Learning/experiments/multi-agent | RLFP, System One, self-tools/shadow, cooperation packages | Preference capture, proposal/eval views, delegation roles | Operate/Work | B/C |
| Optional cognition | NAR, native TS MeTTa, governance, budget | MeTTa tool bounded; NAL evidence transformation; governance/budget visibility | Optional config | C |

### 4.2 Reuse ledger (extend, not duplicate)

| Need | Existing component(s) | Action |
| --- | --- | --- |
| Shell/composition/presets | `defineApp`/`defineBundle` (`ui/src/client/framework/app.ts:53-159`), `registerComposition` (`ui-contract/src/framework/composition.ts:33-91`), `composition-view.ts:24-104`, `config-sync.ts` | Extend for workspace navigation/shared focus |
| Status/controls | `app-chrome.ts:100-160` controls slot | Add status/provider/agent/mode selector |
| Chat/composer/overlays | `<s-chat>`, `composer.ts`, overlays barrel (`overlays/index.ts`): `s-inspector`, `s-explain`, `s-events`, `s-settings`, `s-provider`, `s-tool-approval`, `s-timeline`, `s-telemetry`, `s-config-log`, `s-artifact`, `s-palette`, `s-shortcuts` | Reuse; add Why?, runs, approvals, drawer tabs |
| Graph/curation | `graph-viewport`, `node-detail-drawer`, `lens-designer`, `contradiction-badge`, notebook/views/studio components (`trace-viewer`, `cycle-controls`, `gate-inspector`, `checkpoint-browser`) | Extend for focus sync, review queues, replay |
| Protocol/server | `protocol-defs.ts:88-178`, `packages/protocol/src/*`, `protocol-server.ts:19-44`, `handlers.ts`, `store-bindings.ts`, `server/index.ts:590-631,1106-1143` | Add `AgentBackend` port/registry + capability guards + new frames |
| Config/profiles | `packages/config/src/{schema,defaults,env,parameter-ledger}.ts`, `config-catalog.ts:33-48`, `ui/src/server/config-schema.ts`, `packages/profiles/src/index.ts` | Add `adaptive` section, `lm` backup/timeouts, presets |
| Tools/plugins/self-mod | `ToolRegistry` (`packages/motor/src/ToolRegistry.ts`), `PluginLoader`/`PluginContext`, `createSelfTools`, `ShadowWorktreeManager`, `ApprovalService` | Complete compile/register gap; reuse approval/shadow for high risk |
| LM/providers | AI SDK `streamText` (`ai@7.1.14` `toolChoice`/`stopWhen`/`timeout`), `createSeNARSRegistry`, `LMService`, `createMockModel` (ADR 0013) | Minimal watchdog/backup policy; extend mock for scripted tool calls |
| Events/log/state | `@senars/events`, `@senars/log` LogStore, `packages/state`, `SessionManager` | Emit/consume existing provenance and snapshots |
| Demo/gallery/docs/tests | `packages/bin/src/commands/demo/tours.ts`, `scripts/generate-demo-gallery.ts`, `ui/tests/visual/matrix.ts`, `visual-coverage.test.ts:15-46`, `scripts/examples-check.ts`, `docs/readme/*` | Extend tours/cells/docs; no parallel systems |

---

## 5. Architecture and contracts

### 5.1 Composition

```
UI shell (one unified system)
  chrome: wordmark · agent/mode · model/provider status · Panels · palette
  canvas: SpaceGraphJS 3D (ZoomBands · ZoomUI · layouts · focus) + s-space-hud
  drawer: s-unified-drawer (Chat · Knowledge · Agent · Operate)
        │ generic frames: chat.* · agent.* · runs · approvals.* · components.* · memory.* · context.* · knowledge.* · artifacts.* · panel.*
   AgentBackend port (packages/protocol) + backend registry
        ├── NAR backend adapter (existing Agent; projection/beliefs/control optional)
        └── Adaptive backend (Iter-style loop; optional projection omitted)
        │
   shared services: @senars/lm · tools/motor · io · config/profiles · events/log/budget/state · approvals
        │
   capabilities (packages/agent/src/capabilities/)
     components · executor · memory-docs · bounded-experience · adaptive-loop · channels · prompt
   substrate additions: lm watchdog/backup · capability executor · loop/autonomy wake · tools/plugins live activation
```

### 5.2 Backend port and server

- Add `AgentBackend` (in `packages/protocol`) with identity, capabilities, `chat` stream, status, config, events/activity, pending input, and optional capabilities: `projection/graph`, `beliefs/derivations`, `control` (run/pause/step/rewind/cycle), `runs`, `approvals`, `adaptive status`, `sessions`.
- Add backend registry in `ui/src/server`. Replace literal `NarLike` coupling with capability checks; NAR adapter wraps existing `Agent`/`narOf`; Adaptive adapter provides chat/status/activity/runs/approvals; optional graph may be absent and UI must degrade gracefully.
- Current server coupling to verify in P0: `narOf(agent)` (`server/index.ts:78-79`), `createServerWithProjection` (`:590-631`), `startUI/startAgentUI` (`:1106-1143`), `NarLike` (`server-utils.ts:36-73`), handler/test endpoints. NAR behavior unchanged.
- G1 gate proves: Adaptive chat/status/activity works without NAR projection; existing NAR UI/server tests remain green.

### 5.3 Protocol frames

- **Reuse:** `chat.user`, `chat.agent.stream`, `chat.agent.complete`, `sync.request`, `state.snapshot`, `config.schema`, `config.set`, `lm.status`, `lm.switch`, `reasoning.*`, `cycle.*`, `object.set`, `panel.*` patterns.
- **Add (capability-gated):**
  - `agent.status`, `agent.activity`, `agent.pending`, `agent.select`, `agent.runs`, `agent.run.control` (pause/steer/abort/resume), `agent.runs.subscribe` (or via snapshot/events)
  - `approvals.list`, `approvals.resolve`
  - `components.list`, `components.read`, `components.setEnabled`, `components.diff`, `components.rollback`, `components.test`
  - `memory.list`, `memory.read`, `memory.write`, `context.preview`
  - `knowledge.contradictions`, `knowledge.claim`, `knowledge.act` (ask/revise/retract/promote), `knowledge.metta.query`
  - `artifacts.list`, `artifacts.read`, `artifacts.export`, `share.create`
  - `connections.list`, `connections.configure`
- Conventions: every frame validated by a schema in `packages/protocol/src/`, registered in `PROTOCOL_SPECS`, `SERVER_HANDLERS`, `handlers.ts`, `store-bindings.ts`; errors use existing `server.error`; capability-unsupported requests return typed unavailable errors, not crashes.

### 5.4 Data, state, workspace

**Per-session workspace** (under configurable `adaptive.workspaceRoot` or SeNARS data/cache path):

```
session/
  memory/                 # editable documents (files, nested dirs; names starting "_" ignored)
  tools/ channels/ transformations/   # component source (.ts)
  experience.json         # bounded request context entries
  loop_state.json         # adaptive loop state
  panel.md                # agent-editable pinned panel
  runs/<runId>.json       # persisted run metadata (Stage B)
  artifacts/              # generated outputs
```

**Adaptive loop state** (`loop_state.json`):

```ts
{ post_task_mode: boolean; autonomous_steps: number; new_burst: boolean;
  pending_event_append: { messages: ChatMessage[]; user_task: boolean } }
```

Initial: `{ false, 0, true, { messages: [], user_task: false } }`. It is the only loop state; writes are atomic (temp+rename) and occur with durable artifacts before the next request.

**Event/message semantics:**
- Channel `receive()` returns `null | string | userMessage | { message, user_task? }`; plain message and missing `user_task` mean `true`.
- User task resets `autonomous_steps=0`, `new_burst=false`, `post_task_mode=false`.
- Observation appends and wakes; does not reset those fields. Channel errors become temporary context only.
- Before a request: append pending events in order; if `new_burst` set `post_task_mode=true,new_burst=false` and insert task-selection instruction; else if `post_task_mode` insert continuation instruction; else insert current-user-task continuation. Control messages are temporary.
- After tool batch: `autonomous_steps = userTask ? 0 : autonomous_steps+1`; `nop` sets `new_burst=true, autonomous_steps=0`; at `MAX_FAST_STEPS` reset to 0; enter durable slow wait. Slow wait persists deadline/pending state, polls enabled channels in deterministic name order, wakes on channel input or signal.
- Startup `INIT_WAIT`, per-request `DEFAULT_DELAY`, recovery `ERROR_RECOVERY_TIME`; all waits resume from state after restart.

**Run model:** `{ id, title, agent/profile, mode, model/provider, status: 'draft'|'running'|'waiting'|'needs_approval'|'complete'|'failed'|'aborted', createdAt/updatedAt, steps/budget usage, pendingInput[], approvals[], artifacts[], parentId?, children? }`. Runs board is a view of this persisted state; background runs (Stage B) re-enter wait on restart. Side-effecting interrupted calls are classified uncertain and never silently replayed.

**Experience and memory:**
- One canonical request context from bounded experience; full transcript remains audit history and is never also fed to the model.
- Cleanup (exact upstream behavior): track cleanup bucket (`MAX_EXPERIENCE_SIZE - RETAIN_EXPERIENCE_SIZE`); for messages older than `RETURN_VALUE_PRESERVE_MESSAGES`, truncate tool content over `RETURN_VALUE_PRESERVE` with `" [TRUNCATED]"` and drop `reasoning`/`reasoning_details`/`reasoning_content`; for user messages older than `IMAGE_PRESERVE_MESSAGES`, replace `image_url` parts with `{type:'text',text:'[IMAGE TRUNCATED]'}`. If count ≥ `MAX_EXPERIENCE_SIZE`, keep last `RETAIN_EXPERIENCE_SIZE`. Compute serialized sizes equivalent to `json.dumps(..., ensure_ascii=False)`; drop oldest until ≤ `MAX_EXPERIENCE_CHARS` while keeping newest; drop leading `role: tool` messages.
- `KEEP_REASONING_IN_EPISODE` controls whether reasoning keys are stored on new entries.
- Unicode/character counts use code points (`Array.from(value).length`), never `string.length`.
- Memory: recursively enumerate files sorted; exclude any path segment starting `_`; trim UTF-8 (replacement errors); sum code points; if ≤ budget include contents with remaining-char header, else include paths only; report overflow.

**Prompt order:** upstream system prompt (`prompt.txt` equivalents in one constants module), channel descriptions, transformation descriptions, memory projection, bounded experience, temporary control/retry/error messages; then transformations run in `(order,name)` order; transformation failures become temporary context and later transformations continue. Host system prompts are not silently injected.

### 5.5 Components and activation

**Contracts (TypeScript, workspace files):**

```ts
// tools/<name>.ts
export const component = {
  name: 'example', description: '…',
  parameters: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'], additionalProperties: false },
  run: async (input, ctx) => ({ result: input.query }),
};
// channels/<name>.ts
export async function receive(ctx) { return null; }        // null | string | message | { message, user_task? }
export async function send(message, ctx) { return { ok: true }; }
// transformations/<name>.ts
export async function transform(messages, tools, ctx) { return { messages, tools }; }
// memory/: plain text documents
```

- Discovery: deterministic workspace scan before each step; underscore-prefixed names disabled; limits `MAX_TOOLS` 30, `MAX_TOOL_DESCRIPTION_CHARS` 500, `MAX_CONTEXT_TRANSFORMATIONS` 30. Validate role/schema via `@senars/schemas`; broken components reported individually and excluded.
- Compile TS to JS via existing `typescript` API (or one explicit transpiler dependency if unavailable at runtime; P0 decision), content-hash cache.
- Activation: build immutable tool snapshot per request using existing AI SDK/motor adapters. Running generation keeps its snapshot; next generation uses the new one (in-flight revision safety). Complete live registration through `ToolRegistry`/`PluginLoader`; implement the missing compile/register step behind `register_tool` rather than leaving `not-supported`. Version/diff/rollback persisted as file history + metadata.
- Execution: serial in response order; truncate tool calls to `MAX_TOOL_CALLS` 10 **before** execution; validate name/args; serialize result upstream-compatibly; truncate oversized output to `MAX_TOOL_OUTPUT_CHARS` 100,000; unknown tool/invalid args/errors become tool-result errors, never kernel exceptions.

### 5.6 Bounded execution and trust

- Executor in `@senars/capability`: either a worker running compiled JS inside a curated `node:vm` context (no Node globals exposed) or a subprocess launched with Node permission flags; choose in P0 G2. Enforce memory limit (start 128 MiB), `DYNAMIC_TIMEOUT` 180 s, output cap.
- Capability bridge (explicit, allowlisted): `readFile`, `writeFile`, `exec` (approved tool path/workspace scoped), `send` (enabled channel), `now`, `callTool` (through `ToolRegistry`/motor so gates/permissions apply). No raw host objects/credentials/unrestricted fs.
- Comply with `ApprovalService` for high-risk actions (e.g., shell/network/capability escalation) with risk metadata and remember/deny policy. `ShadowWorktreeManager` + shadow CI remain for SeNARS source changes, not per-turn tools.
- Trust statement in docs: capability-scoped isolation, not an OS security boundary; deployments running hostile code require an OS sandbox.

### 5.7 Provider policy

- Use AI SDK single-step capability: tools declared without `execute`; rely on `toolChoice`, default single-step `stopWhen`, `timeout`, `abortSignal`, retries. Validate in P0 G3.
- `@senars/lm` additions only: stream watchdog using `AbortSignal` (first token 30 s, stall 10 s, overall 500 s; long streaming responses not cut by first-token limit); refusal detection (missing message, explicit refusal, content filter, empty/unusable content/tool calls); one backup attempt on refusal/filter/empty/provider error with independent backup provider/model; on double failure rethrow primary with backup diagnostics; expose backup use metadata.
- Primary request policy: `TOOL_CHOICE` default `required` (also `auto`); preserved local-provider stripping where required (`model-factory.ts:33-35`); `MAX_TOKENS` 20,000.
- Communication invariant: assistant text without a tool call is never delivered; append undelivered notice and retry with token-limit or no-tool instruction (constants §5.9). Only `send` delivers to channels.
- Backup/provider settings come from existing `lm` configuration as far as possible; add backup pair + timeout fields. Keys stay in env/config, never in workspace/components.
- Scripted test double: reuse `createMockModel` (ADR 0013) and extend the AI SDK test model for scripted tool-call chunks; injected only in tests/demos, never a runtime provider.

### 5.8 Config, profiles, presets

- Single zod schema/default table in `packages/config`, env bindings, parameter ledger. Layered precedence: schema defaults → `senars.config.json` → env → CLI → UI `config.set`.
- New section (indicative names; final names follow `packages/config` conventions):

```ts
adaptive: {
  enabled: false, preset: 'default' | 'conservative' | 'autonomous',
  workspaceRoot?: string,
  components: { enabled: true, dirs: ['tools','channels','transformations'], maxTools: 30, maxDescriptionChars: 500, maxTransformations: 30 },
  memory: { dir: 'memory', maxChars: 3000 },
  experience: { maxChars: 1000000, maxSize: 100, retainSize: 30, maxFastSteps: 20, keepReasoning: true,
                returnValuePreserve: 100100, returnValuePreserveMessages: 10, imagePreserveMessages: 10 },
  execution: { timeoutMs: 180000, memoryMiB: 128, maxOutputChars: 100000 },
  channels: { enabled: true, slowStepDelayMs: 1000 },
  timing: { initWaitMs: 10000, defaultDelayMs: 0, errorRecoveryMs: 1000 },
}
// lm additions: backupProvider?, backupModel?, timeouts: { firstTokenMs: 30000, stallMs: 10000, totalMs: 500000 }, toolChoice: 'required'|'auto'
```

- Settings auto-render via `registerConfigField`/`config-catalog` + server config schema; invalid values reject with actionable messages.
- Presets `conservative | default | autonomous` express capability flags/budgets/policy; ship as config/preset artifacts first. Adding a builtin `PROFILE_KINDS` entry is optional and requires updating `tests/unit/cells/profile-cells.test.ts` and regenerating the MCP enum (`packages/surface/src/mcp/generated-server.ts:174`).
- UI composition presets and URL config sync place surfaces per workspace; capability switches are independent.

### 5.9 Defaults, limits, and message constants

Behavioral limits default to the upstream values; endpoint/key/provider model selection uses SeNARS LM configuration rather than duplicating Iter env vars.

| Setting | Default | Setting | Default |
| --- | --- | --- | --- |
| `MAX_MEMORY_CHARS` | 3000 | `MAX_TOOLS` | 30 |
| `KEEP_REASONING_IN_EPISODE` | true | `MAX_CONTEXT_TRANSFORMATIONS` | 30 |
| `PRINT_CALLS` | false | `MAX_TOOL_DESCRIPTION_CHARS` | 500 |
| `MAX_TOOL_CALLS` | 10 | `DYNAMIC_TIMEOUT` | 180 s |
| `MAX_TOOL_OUTPUT_CHARS` | 100000 | `LLM_TIMEOUT` | 500 s |
| `MAX_EXPERIENCE_CHARS` | 1000000 | `LLM_FIRST_TOKEN_TIMEOUT` | 30 s |
| `MAX_EXPERIENCE_SIZE` | 100 | `LLM_STALL_TIMEOUT` | 10 s |
| `RETAIN_EXPERIENCE_SIZE` | 30 | `MAX_TOKENS` | 20000 |
| `MAX_FAST_STEPS` | 20 | `TOOL_CHOICE` | required |
| `SLOW_STEP_DELAY` | 1 s | `DEFAULT_DELAY` | 0 |
| `ERROR_RECOVERY_TIME` | 1 s | `INIT_WAIT` | 10 s |
| `RETURN_VALUE_PRESERVE` | 100100 | `RETURN_VALUE_PRESERVE_MESSAGES` | 10 |
| `IMAGE_PRESERVE_MESSAGES` | 10 | | |

**Upstream provider defaults** (reference; map endpoint/model/key to SeNARS `lm` config): `BASE_URL=https://openrouter.ai/api/v1`, `AI_API_KEY=dummy`, `MODEL=qwen/qwen4-35b-a3b`, `BACKUP_MODEL=''`, `PROVIDER=auto`, `BACKUP_PROVIDER=auto`.

**Exact upstream strings** live in one constants module with source anchors (messages prefixed by `Step <time>: `): task-completed task-selection (`[TASK COMPLETED. DO NOT RE-SEND THE COMPLETED RESPONSE BUT SEND IN CASE YOU FORGOT. NOW QUERY FOR AND PICK A TASK BASED ON YOUR GOALS, PREFERABLY MEMORY CONSOLIDATION: FINDING EPISODES WHICH SUPPORT / CONTRADICT LTM ITEMS, LINKING EPISODES, PROMOTING USEFUL MEMORIES]`); autonomous continuation (`[NO NEW USER INPUT. CONTINUE AUTONOMOUS WORK. DO NOT REPEAT THE PREVIOUS RESPONSE. ONLY USE send FOR GENUINELY NEW INFORMATION OR WHEN USER INPUT IS NEEDED.]`); current-task continuation (`[NO ADDITIONAL USER INPUT. CONTINUE THE CURRENT USER TASK.]`); token-limit retry (`[OUTPUT TOKEN LIMIT REACHED. CALL THE REQUIRED TOOL CONCISELY.]`); no-tool retry (`[YOUR PREVIOUS RESPONSE CONTAINED NO TOOL CALL AND WAS NOT DELIVERED. CALL AT LEAST ONE TOOL NOW. IF YOU INTENDED THIS CONTENT AS COMMUNICATION, USE send: <content>]`); undelivered suffix (`\n[NOT DELIVERED TO ANY CHANNEL. IF THIS WAS INTENDED AS COMMUNICATION, USE send.]`).

A single substitution register in `docs/iter/substitutions.md` (with tests asserting each registered entry maps to scenario coverage) records deliberate divergences — endpoint/provider config, UI, executor, plugin/approval integration, optional cognition — with upstream behavior, SeNARS behavior, reason, and verified scenarios.

---

## 6. Workstreams

**W1 — Backend seam & protocol.** `AgentBackend` port + NAR adapter + Adaptive adapter skeleton; backend registry; capability guards in handlers; new frames (§5.3); tests proving NAR unchanged and Adaptive chat/status/activity without projection.

**W2 — UI shell, navigation, Work.** One shell; workspace switcher + shared focus + URL deep links; chrome status/model/agent/selector; composer input-only fix, pending/steer/abort; Why? attachment; runs board + approvals inbox; artifacts; palette/shortcuts; a11y/design tokens; responsive; visual cells and Journey.

**W3 — Knowledge & curation.** Claim/goal inspector, review queues, graph/lens default legibility/focus sync; memory editor; context inspector; notebook/export/share; MeTTa browse (Stage B); curation actions with audit/undo (Stage B).

**W4 — Operate & component lifecycle.** Activity filters/jump; Components panel (version/diff/capabilities/sandbox tests/enable/rollback/approval) linked to Activity; provider/budget health; settings/config log; approvals/self-mod queue; diagnostics/replay/checkpoints; connections status.

**W5 — Agent capabilities & executor.** Component scan/validate/compile/snapshot activation via tool/plugin path (complete `register_tool` gap); bounded executor + bridge; memory documents; bounded experience; adaptive loop/waits/channels/prompt; runs/approvals backend; optional bootstrap.

**W6 — Provider resilience.** `@senars/lm` stream watchdog, refusal classification, backup routing/config, tool-call policy hooks; UI backup indicator/health; scripted stream/tool-call tests via extended mock double.

**W7 — Config, presets, demo harness.** Config schema/env/catalog; presets; composition presets; offline scripted mode; `examples/adaptive-agent.ts` (`pnpm examples:check`); one-command walkthrough + `senars demo` tours.

**W8 — Demonstrability, docs, release.** Recorded flow tours/assertions; gallery Journey + cells; `docs/readme/*`, `.env.example`, getting started (`pnpm readme`, docs drift); capability manifest/inventory refresh; clean-install verification.

**W9 — Optional exceedance.** Learning/improvement surfaces (preference capture, datasets/eval, proposal queue with shadow CI/approval); multi-agent delegation view; bounded MeTTa tool; optional NAL evidence transformation; governance/budget instrumentation.

---

## 7. Delivery plan, gates, fallbacks

### 7.1 P0 gate spikes (timeboxed; stop or narrow on failure)

| Gate | Question | Pass | Fallback |
| --- | --- | --- | --- |
| **G1** | Can the UI server host Adaptive chat/status/activity without the NAR engine, keeping NAR UI/tests green? | Port + registry works; optional caps degrade cleanly | Dedicated Adaptive server/app entry; defer shared selector; keep port seam |
| **G2** | Can agent TS execute with bounded resources and explicit capabilities, unable to reach raw host globals/fs? | Sandbox test calls injected tools and is blocked from host access | Restrict self-extension to declarative/tool plugins and approval-gated shell; no arbitrary JS |
| **G3** | Can one request return unexecuted tool calls and route a refusal/error to backup? | Streaming tool calls, truncation, timeout, backup pass with scripted double | Provider-level hooks/middleware; otherwise defer backup policy |
| **G4** | Does Adaptive loop add value beyond SeNARS autonomy? | **Pass (recorded in ADR 0014):** F1/F3 offline demo, self-extension/provenance, durable runs and orchestration prove value without credentials; NAR autonomy still preferred for reasoning and remains the default backend | Drop/narrow P4 autonomy; keep Iter as design input (not taken) |

### 7.2 Stages, effort, and phases

| Stage | Phases | Effort (1 dev) | Scope | Exit |
| --- | --- | --- | --- | --- |
| **0 Prove** | P0 | 3–5 days | Gates G1–G4, ADR, schema skeleton, port shape, scripted tool-call double, trivial UX fixes | Gates recorded; no deps/cycle regression |
| **A Useful** | P1–P3 | 4–6 weeks | Navigation/shared focus, UX fixes, core controls + runs/approvals basics, labeled offline demo; components/sandbox/review; memory/bounded experience/context inspector; config/presets | Flows 1–7, 9–10 basic; usable self-extending assistant; Stage A value review (G4 recorded in ADR 0014) |
| **B Parity** | P4–P6 | 4–7 weeks | Adaptive loop/durability/channels, background runs; provider resilience; curation actions/MeTTa browse; selector/self-bootstrap; complete tours/gallery/docs | Iter-class + flow checklist; release candidate |
| **C Exceed** | P7 | 1–2 weeks | Learning/improvement, multi-agent, optional MeTTa/NAL/governance/budget | Independently disableable; baseline green |

| Phase | Focus | Deliverables | Exit |
| --- | --- | --- | --- |
| **P0** | Verify/decide | G1–G4; ADR (port/optional caps, executor, transpiler, module home); config skeleton; run/approval frame plan; extend mock for scripted tool calls; trivial composer/status text fixes | Gates recorded; tests for contract shapes |
| **P1** | Shell/IA/Work/demo | Workspace switcher/shared focus; status/model picker; composer/pending; basic runs/approvals; Why? attachment; activity; settings; responsive/a11y/tokens; visual cells; labeled offline demo | `pnpm ui:verify`; flows 1–3 basic pass |
| **P2** | Components/sandbox/Operate review | Scan/validate/compile/snapshot/plugin activation; bounded executor; Components panel (diff/capabilities/test/rollback); connections/channels status; config/presets; `examples/adaptive-agent.ts` | New tool works next step; review/rollback; example passes |
| **P3** | Knowledge/context | Memory docs/budget; bounded experience; memory editor; context inspector; Knowledge review queue/claim inspector (read); Panel; property tests | Context matches prompt; memory live/budgeted; review queue reads |
| **P4** | Adaptive/durable runs/channels | Adaptive loop/state/pacing; waits/wake/restart; background runs board + controls; channel capability/adapters; send-only; pending persistence; Activity entries | Restart/wake/pending/steer tests; runs board state; walkthrough |
| **P5** | Provider resilience | Watchdog, refusal/backup, config, backup indicator/health, tool policy; scripted tests | Timeout/fallback/stream/tool/retry tests pass |
| **P6** | Curation actions, selector, bootstrap, complete demo | Claim actions/audit/undo; MeTTa browse; notebook/export/share; replay/checkpoints; agent selector; self-bootstrap regression; flow tours; gallery journey; docs; capability manifest; clean install | Flow + regeneration + journey green; docs fresh |
| **P7** | Exceed | Learning/improvement surfaces; multi-agent delegation; MeTTa tool; NAL transformation; governance/budget visibility | Optional/configurable; baseline green |

**Parallelism:** W6 (`@senars/lm`) and W5 executor can run after P0. W2/W4 UI scaffolding can start after frame shapes are agreed in P0. Oracle/reference fixtures are optional and not a gate. **Cut line:** Stage A is shippable value; Stage B only after G4/value review; Stage C optional.

**PR slices:** (1) port+registry, (2) capability guards/handlers, (3) config schema/env/catalog, (4) workspace switcher/shared focus/deep links, (5) overlay chrome/composer fix, (6) status/model picker, (7) pending composer, (8) default entry/graph legibility/contrast, (9) responsive/palette/a11y/empty states, (10) activity feed, (11) Why? + basic runs/approvals, (12) component scan/snapshot/plugin activation, (13) bounded executor, (14) Components review/rollback, (15) example + mock tool-call double, (16) memory + Memory tab, (17) bounded experience, (18) context inspector + review queue/claim inspector, (19) config presets, (20) adaptive loop/state/waits + background runs, (21) channels/adapters, (22) lm watchdog/backup, (23) selector + curation actions + MeTTa browse, (24) notebook/export/share + replay, (25) self-bootstrap + flow tours/journey/docs, (26) optional learning/multi-agent/cognition.

---

## 8. Testing, gates, and test agility

- **Behavior first:** deterministic tests with scripted provider/clock objects; no mocks of internal modules. New tests registered in generated vitest tiers (`scripts/lib/core/gates.ts:270-324` → `pnpm vitest-configs:generate`). Unit for pure functions (cleanup, memory, schema, component validation); integration for executor, waits/restart, channels, config precedence; UI/e2e under `ui/tests/` with scripted provider.
- **UI flow tests:** implement §3.3 flows as semantic assertions (presence/state/keyboard/contrast), not pixel- or copy-exact checks unless a visual cell exists. Add visual cells for new surfaces (`ui/tests/visual/matrix.ts`), Journey cell for adaptive flow, design/craft/a11y gates (`pnpm ui:verify`).
- **Test agility policy:** brittle pixel snapshots, exact copy, animation timing, or glyph tests may be updated/relaxed when they block intentional UI change; prefer semantic assertions. Quarantine/disable flaky or redundant brittle tests with a reason and coverage reference in the same PR; restore/replace promptly. Keep real contracts: visual-coverage gate (`ui/tests/components/visual-coverage.test.ts:15-46`), design/contrast/focus/a11y, capability/inventory gates. If golden/visual suites materially slow iteration, split them into a label-triggered/non-blocking lane required before release. Document relaxations.
- **Repo gates:** `pnpm check`, `pnpm gate:check`, `pnpm deps:gate`, `pnpm exports:audit`, `pnpm refs:scan`, `complexity-budget.json` ratchet (`productionLOC`/`exportSubpaths`/`circularChains` mustNotIncrease; `workspaceCount` fixed; `scripts/lib/analysis/complexity-budget.ts:207-264`) with explicit baseline updates in the same commit; `capability:gate`/`capability:inventory:check`; `pnpm examples:check`; `pnpm readme`/docs drift.
- **Module home:** `packages/agent/src/capabilities/`; substrate in existing `lm`/`capability`/`io`/`loop`/`autonomy`/`state`/`tools`/`motor`. No dedicated workspace; split generically only if justified, updating `scripts/lib/codegen/source-scan.ts` and budget.
- **Dependencies:** only candidate new runtime dependency is a TypeScript transpiler (`esbuild`) if the existing compiler API is unavailable at runtime; no Pi, Python, or second provider SDK.
- **Docs:** ADR for backend port/optional capabilities, executor trust model, transpiler, module home; update `docs/security.md`; refresh generated docs and capability artifacts.

---

## 9. Acceptance checklist

**Value and UX**
- [x] Clean-checkout offline demo runs unattended; scripted/demo labeled with exit; no credential dead ends (`F1` golden `adaptive-workspaces.spec.ts`, `senars setup` remedy).
- [x] Composer never shows streamed model text; pending input visible; status shows provider+model with actionable next step (`F2`/`F3` golden, `s-work-status`).
- [x] One overlay chrome pattern; no duplicate titles/dead-end messages; calm default entry (`overlay-wiring.ts`, `overlay-header`, P1 audit fixes).
- [x] Graph legible at default zoom; contrast in both themes; mobile/container layout passes; one unified shell with shared focus and one tool drawer (`pnpm ui:verify`, P1 craft/design/a11y, P8 UI/UX consolidation).
- [x] Keyboard/palette reaches drawer sections, approvals, run controls; design/craft/a11y gates pass (`pnpm ui:verify`, `pnpm ui:golden`).
- [x] Existing apps map to presets/deep links; overlap reviewed/merged; no mode switch or new app (`view-presets.ts`, `app-chrome.ts`, `s-unified-drawer.ts`).

**Essential flows (§3.3)**
- [x] F1 first run/offline demo; F2 ask→Why?→focus sync (golden `@golden`); F3 multi-step task with approvals/pending/steer/abort (backend, `s-runs-panel`, WS tests and `@golden` flow on the scripted Adaptive server).
- [x] F4 self-extension diff/capabilities/test/enable/rollback/Activity; F5 review queue→evidence→revise/retract/audit/undo (golden `@golden`).
- [x] F6 context inspector matches prompt/budget/truncation; memory edits apply; F7 provider picker/health/backup/timeouts and spend/latency view (`provider-spend.test.ts`, `ui/tests/server/provider-spend.test.ts`, F3 golden `adaptive-exceedance.spec.ts`).
- [x] F8 background mission restore/waits/approvals (runtime + `adaptive-loop.test.ts`); F9 Activity jump/trace/checkpoint/replay/diff (`adaptive-replay.test.ts`, Replay tab).
- [x] F10 notebook/export/share restores view (`knowledge-curation-export.spec.ts`); F11 learning feedback→proposal→approval/decision plus bounded source patch→diff+shadow CI results→approval-gated landing (`p7-exceedance.test.ts`, `self-mod-shadow-ci.test.ts`, `shadow-self-mod.test.ts`, F3 golden `adaptive-exceedance.spec.ts`, Exceed tab); F12 role-bounded delegation child runs (`adaptive-exceedance.spec.ts`, Exceed tab).

**Autonomy and durability (Stage B)**
- [x] User task/observation/waiting distinct and visible.
- [x] Continuation selects work without repeating previous response; `nop`/fast-step cap enters durable slow wait.
- [x] Observation wakes without user-task reset; user input resets task mode.
- [x] Restart restores mode, pending input, memory projection, enabled components; uncertain side effects not replayed.

**Self-extension and context**
- [x] Agent-created tool/channel/transformation activates next step without restart; broken components isolated/reported.
- [x] Args schema-validated; excess calls truncated before execution; errors become tool results.
- [x] Execution bounded/isolated with explicit host capabilities; sandbox test results surfaced; enable/disable persists; in-flight keeps revision.
- [x] `register_tool`/plugin path completes compile+register (or a scoped replacement explains why).
- [x] `memory/` live/deterministic/budgeted/warned; bounded experience keeps one request context; undelivered text retries correctly.

**Provider and bootstrap**
- [x] Streaming content/fragmented tool calls reconstructed; reasoning/usage preserved as configured.
- [x] Required/auto tool choice; first-token, stall, total timeouts independent.
- [x] Refusal/empty/error triggers one backup request with identical logical content; double failure keeps primary error.
- [x] Scripted bootstrap regenerates `send`/`nop`/`shell` and executes them (Stage B).

**Demonstrability and configurability**
- [x] Offline tour/walkthrough (`adaptive-flows`) and `examples/adaptive-agent.ts` pass; gallery Journey/cells pass `ui:verify`; docs generated/fresh; Journey visual-lane baseline PNG committed and verified.
- [x] Capabilities off by default; profile/config/env/CLI/UI enabling agree (defaults→file→env→CLI→UI precedence tested, including `--config` file selection and CLI `narConfig`/`systemOne` overrides); invalid config has actionable error.
- [x] Without LM/credentials, `senars setup` gives remedy and scripted demo runs.
- [x] New surfaces place via presets; every capability independently configurable/disableable.

**Regression and exceedance**
- [x] Existing NAR UI/server tests stay green with Adaptive backend absent/present and without NAR projection.
- [x] Stage C items (MeTTa tool, NAL transformation, governance/budget, learning/multi-agent) are bounded, optional, non-fatal, and independently disableable (`adaptive.*.enabled` off by default, capability guards, `ExceedanceLimitError`, non-fatal budget denial).

---

## 10. Risks and definition of done

| Risk | Mitigation |
| --- | --- |
| Adaptive backend does not fit UI/server without NAR | G1; optional capability port; dedicated server fallback |
| Executor isolation weaker than expected | G2; vm-in-worker or permission subprocess; restrict to declarative/tool-plugin/shell if unacceptable; document trust |
| NAR/UI regressions | Capability-gated backend; capability guards; existing tiers + opt-in tests |
| Use-case sprawl / mode return | One system, one drawer, presets/does-not-add-apps only; flows prioritized; §11 guardrails reject new modes/workspaces |
| Shared focus/state complexity | URL-addressable selection, single store, focus-stack back/forward, drawer/section/deep-link tests |
| UI overload / inconsistent surfaces | One drawer + chrome; reuse existing surfaces; registration economy |
| Brittle visual tests slow iteration | Test-agility policy; semantic assertions; quarantine with reason; separate non-blocking lane when needed |
| Scope/sunk cost in Stage B | G4 recorded in ADR 0014 before autonomy; Stage A shippable alone |
| Config/default drift | One schema/default table/env/catalog; precedence tests; generated docs |
| Complexity/dependency gates | Thin modules, reuse substrate, explicit baseline updates, no new mode or runtime dependency |
| Optional cognition coupling | P7 components/transformations only; adaptive mode independent |

## 11. P8 — General-purpose UI/UX evolution (active)

**Goal.** Make the unified system a general-purpose reference UI: every capability discoverable in one click or keystroke, every state legible without explanation, every action reversible, every surface accessible and fast, and every first run productive with no LM credentials. P8 evolves §3.1 without reintroducing modes, apps, or a second runtime.

**Baseline (done 2026-12-26).** One shell on `/`; `s-unified-drawer` (lazy Chat · Knowledge · Agent · Operate); `s-space-hud`; SpaceGraphJS `ZoomBandsPlugin`, `ZoomUIPlugin`, Minimap/LOD and 5 extra layouts; consolidated no-model/provider chrome; refreshed tokens; mobile overflow fixed; pixel baselines opt-in (`VISUAL_PIXEL=1`); §8 gates green.
**P8.1 Clarity (done 2026-12-26).** Symmetric fit insets and focus-dimming stops with a legible floor; `$focusStack` breadcrumbs, Back/Backspace and full-state permalink round-trip; searchable drawer capability index, resizable drawer and `senars setup` remedy; calm first-run empty state and 3-step contextual tour.
**P8.2 Craft (done 2026-12-26).** Theme facade ↔ `theme:change` ↔ 3D canvas repaint parity; explicit reduced-motion config parity; `AccessibilityLayer` keyboard mirror for graph nodes/edges; live announcements for runs/approvals/errors; always-visible answer actions, markdown tables, keyboard grounding chip and ≥28px targets.
**P8.3 Power (done 2026-12-26).** Audited curation undo/redo with keyboard shortcuts and permalink/focus restore; bounded audit/activity lists; instanced glyphs above 1000 nodes with a 1000-node frame budget test; opt-in telemetry overlay off by default.
**P8.5 Navigation & budget (done 2026-12-26).** Closed the remaining §11.1 tracks: DOM-aware interactive minimap (`graph:minimap-snapshot` over real HtmlNode card rects and glyphs, drag pan, node select, viewport rect), opt-in hover magnifier and lasso scope (`Peek`/`Lasso` in HUD and `⌘K`, Shift+drag), and a bundle-size ratchet (`ui/bundle-budget.json`, `ui/scripts/bundle-budget.ts`, enforced on every `pnpm ui-build`).
**P8.6 Configurable interface shell (done 2026-12-26).** Reconsidered the original three-workspace UI: its dedicated workspace tabs and persistent toolbar were clearer for some workflows, but mode-return and duplicated chrome make it a poor default. The unified shell remains default; the original feel returns as the `classic` preset while all shell regions are componentized (light-DOM `s-shell-*`) and driven by validated `shell*` fields, presets, palette commands, Settings → Interface, and `#shell=` permalinks. Local UI preferences are preserved across server config/snapshot sync.

### 11.1 Evolution tracks

| Track | Target | Implementation seams | Measure / gate | Priority |
| --- | --- | --- | --- | --- |
| **Canvas framing & legibility** | Default 3D fit centers pinned HtmlNode cards + glyphs symmetrically; labels never drop below the legible floor; focus dims out-of-neighborhood nodes (`computeFocusOverlay`, `FOCUS_OPACITY_STOPS`); dense links use `BundledEdge`/`FlowEdge` and clustering by kind | `spacegraph-viewport.ts`, `adapter-3d.ts`, `layout-registry.ts`, `@spacegraphjs/overlays`, `ContrastAuditor` | `legibility.spec.ts`, `tests/craft/contrast.test.ts`, screenshot review of default entry | P0 |
| **Navigation memory** | Trail-first navigation: breadcrumb chips, Backspace/Back returns, `GraphController` trail/hysteresis; copy/share full-state permalink (`focus`, zoom band, center, drawer section); DOM-aware interactive minimap; hover magnifier (`GraphPeek`/`VectorLens`), lasso scope | `spacegraph-viewport.ts`, `core/store.ts`, `core/focus-stack.ts`, `framework/attention.ts`, `SpaceGraph` navigation | Trail + permalink round-trip semantic E2E; focus survives reload | P0 |
| **Discoverability & drawer** | One searchable capability index inside `s-unified-drawer` (fuzzy filter across Chat/Knowledge/Agent/Operate actions); resizable/dockable drawer; pin-pop-out; mobile sheet polish; one `⌘K` catalog covering graph + panel + config actions | `unified-drawer.ts`, `core/intent-registry.ts`, `core/palette.ts` | Keyboard-only reach to every section/action; `tests/design/a11y.test.ts` | P0 |
| **Onboarding & zero-LM excellence** | Calm first run with one primary next action; labeled offline demo + exit; contextual 3-step tour (ask → Why? → open drawer); `senars setup` remedy from every provider dead end; no duplicate "no model" prompts | `app-layout.ts`, `work-status.ts`, `core/demo.ts`, `core/announcer.ts` | F1 golden + clean-checkout offline demo without credentials | P0 |
| **Composer & conversation** | Inline grounding chips, answer actions (Why?, Show in graph, Copy, Regenerate) without leaving flow; pending/steer/pause/abort affordances always visible; markdown/table/code rendering; streaming caret | `composer.ts`, `chat-history-panel.ts`, `core/composer-modes.ts` | F2/F3 golden + streaming E2E; semantic assertions | P1 |
| **Aesthetics & themes** | Grayscale-first chrome, semantic color only on the graph (`toneOf`, `VIEW_PALETTES`); dark/light/high-contrast parity on the 3D canvas, not just CSS tokens; elevation/shadow rhythm; typographic scale hierarchy; motion tokens with reduced-motion parity | `design-tokens.json`, `adapter-3d.ts`, `space-hud.ts`, `unified-drawer.ts` | `tests/craft/*`, `tests/design/*`, theme parity screenshot | P1 |
| **Accessibility & ergonomics** | WCAG AA→AAA text contrast; keyboard reach to every canvas node/edge (`AccessibilityLayer`); focus trap/restore, live-region announcements for runs/approvals/errors; touch gestures (`TouchRecognizer`, pinch-zoom); target sizes ≥28px | `styles/base.css`, `core/focus-trap.ts`, `core/announcer.ts`, `spacegraph-viewport.ts` | `tests/design/a11y.test.ts`, `tests/craft/focus.test.ts`, keyboard E2E | P1 |
| **Undo, share & durability** | Undo/redo for curation and component actions; one "Copy link / Copy state / Export" menu per view; drawer section in URL hash; restore last focus on reconnect | `core/focus-stack.ts`, `knowledge-panel.ts`, `runs-panel.ts`, `core/store.ts` | Undo/redo + permalink semantic E2E; restart/restore tests | P2 |
| **Performance & scale** | Lazy panels (done), virtualized long claim/memory/activity lists, instanced glyphs for >1000 nodes, LOD tiers, frame-budget CI, bundle-size budget | `spacegraph-viewport.ts`, `knowledge-panel.ts`, `runs-panel.ts`, `tests/visual/legibility.spec.ts` | Frame budget under sustained cycles; `bundle-report.html` ratchet | P2 |
| **Live telemetry as graph** | Optional `ChartNode`/`MeterNode`/`ProcessNode` + `FlowEdge` for derivation rate, budget pressure, attention flow, and run status; off by default | `adapter-3d.ts`, `spacegraph-viewport.ts`, `config-catalog.ts` | Opt-in toggle, non-fatal on unsupported channels | P3 |

### 11.2 Sequencing and exit criteria

| Phase | Scope | Exit |
| --- | --- | --- |
| **P8.1 Clarity** | Done — framing & legibility, navigation memory, drawer capability index, zero-LM onboarding | Default entry fits without clipping; one-click reach to every F1–F12 capability; `pnpm ui:verify` green |
| **P8.2 Craft** | Done — composer/conversation polish, theme parity, accessibility, target sizes | `tests/craft/*`, `tests/design/*`, `tests/design/a11y.test.ts` pass in dark/light/high-contrast; reduced-motion parity |
| **P8.3 Power** | Done — undo/share, performance & scale, optional live telemetry | Undo/redo + permalink E2E; 1000-node frame budget; optional surfaces off by default |
| **P8.4 Proof** | Done — Journey gallery ≤6 cells, recorded flow tour, docs/drift, gate sweep | `pnpm check`, `pnpm gate:check`, `pnpm capability:gate`, `pnpm examples:check`, `pnpm readme:check`, `pnpm ui:verify` green |
| **P8.5 Navigation & budget** | Done — DOM-aware interactive minimap, hover magnifier/lasso, bundle-size ratchet | Minimap/peek/lasso semantic + golden E2E; `pnpm ui:bundle:check` + `pnpm ui-build` ratchet green |
| **P8.6 Interface shell** | Done — componentized shell regions, presets (`unified`/`classic`/`focus`/`chat`/`canvas`), per-field interface config, URL/palette/settings switching | Presets/settings/URL semantic tests + golden `p8-shell.spec.ts`; config/settings gates green |
| **P8.7 Track polish** | Done — dense edge bundling/flow rendering, drawer pin/pop-out, mobile sheet detent snapping | Semantic unit tests for bundling, pin/pop-out and sheet snap; typecheck + UI unit green |
| **P8.8 Classic elegance** | Done — kind-grouped clustering, keyboard tabs, tokenized shell chrome, capability auto-recovery | Semantic unit tests for kind clustering, tab keys and panel command parity; typecheck + UI unit green |
| **P8.9 Modeless simplicity** | Done — modeless section launchers, minimap auto-recovery, all options reachable from every preset | Semantic unit tests for launcher keys and minimap parity; typecheck + UI unit green |
| **P8.10 Progressive disclosure** | Done — drawer More disclosure and telemetry palette command | Semantic unit tests for drawer menu and view.telemetry; typecheck + UI unit green |
| **P9.1 Neurosymbolic proof** | Done — chat truth/proofs with Trace and Knowledge Proofs browser on shared derivation lookup | Semantic unit tests for proof display, stale-proof rejection, trace payload and goal focus; typecheck + UI unit green |

### 11.3 Guardrails and test policy

- **No mode return:** no workspace switcher, fourth workspace, new app, second runtime, provider SDK, or npm runtime dependency; `/apps/*` stays alias-only.
- **Capability & no-LM first:** every new surface is capability-gated, placement-agnostic, opt-in when advanced, and useful with no LM provider.
- **DRY & modular:** extend `s-unified-drawer`, `s-space-hud`, existing overlays and SpaceGraphJS plugins; no parallel chrome or duplicated state.
- **Test agility (§8):** semantic assertions and golden flows are authoritative; pixel baselines remain opt-in (`VISUAL_PIXEL=1`); quarantine order-dependent or load-flaky specs into non-blocking lanes with a coverage reference and restore/replace promptly.

**P8 definition of done.** A first-time user on a clean checkout, with no LM credentials, can open `/`, see a centered legible graph and one actionable next step, run the labeled offline demo, ask a question and follow Why? to its proof, open any capability from the drawer or `⌘K` without leaving the page, steer or approve agent work, curate knowledge with undo, and copy a link that restores the same focus and view — with keyboard-only reach, WCAG AA+ contrast in all themes, reduced-motion and mobile parity, graceful 1000-node performance, and every §8 gate green.

**Definition of done.** A user on a clean checkout can run the documented offline demo and use SeNARS through one coherent, accessible, responsive web UI with a unified SpaceGraphJS canvas, one tool drawer (Chat · Knowledge · Agent · Operate) and shared focus: agentic interaction/orchestration (composer/pending/steer, runs board, approvals inbox, artifacts, Why? on answers) and knowledge/state curation (truth/evidence, review queues, audited claim actions, memory editor, context inspector, MeTTa browse, notebook/export), plus Operate controls (activity, component version/diff/test/rollback, provider/budget health, settings/config log, approvals/self-mod, replay/time-travel, connections). All essential flows work end to end, including the three signature moments and labeled offline demo. The adaptive backend (when enabled) selects work, waits, wakes, resumes, extends itself with bounded tools, edits memory, sends through channels, and handles provider stalls/refusals with backup. The example, recorded flow tours, gallery journey, and generated docs prove it without credentials; every behavior is opt-in, configured through layered validated settings and placement-agnostic surfaces, optionally governed and extended with MeTTa/NAL/budgets; brittle tests follow the agility policy; and the SeNARS gate suite stays green with no separate runtime, database, provider stack, or UI framework.
