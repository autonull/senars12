# TODO.iter.1.md — Iter as a SeNARS Application: Feasibility & Implementation Plan

**Status:** Draft for decision
**Context:** `TODO.iter.md` (1918 lines, two conflicting architectures), `patham9/iter@e1bdd30fad9fb90a48ff4919e22768fad727b6c8`
**Decision proposed:** Adopt the SeNARS-application architecture (`TODO.iter.md:1709-1918`). Retire the standalone `iter-roam` Pi Roam plugin (`TODO.iter.md:1-1705`) as the primary target; keep it as a behavioral reference.

---

## 0. Executive assessment

**Implementability: viable, medium-to-high effort, with one unresolved platform decision (P0).**

Verified facts:

- Upstream `e1bdd30` is real (2026-12-20), MIT, 19 files: `iter.py` 24.5 KB, `utils.py` 8.0 KB, `tui.py` 69.4 KB, plus 5 tools, 2 channels, 3 transformations, `prompt.txt`, `reprogramming.txt`. The core to port is ~60 KB of Python, not a large system. Omega extensions are a separate branch and stay out of scope.
- `@earendil-works/pi-*` packages are real (1.11.0 on npm; 1.8.0 already installed in the `ui/spacegraphjs7` submodule's private `app/pi-durable` consumer). Pi Durable 1.11.0 README confirms the hooks `TODO.iter.md` relies on: `beforeRequest`, `beforeProviderRequest`, `afterResponse`, `onYield`, `afterTools`, `afterRun`, `onRunEnd`, `toolExecution: "serial"`, named extensions, `defineSignal`, `sleepUntil`, `CodemodeSandbox`. Pi Durable is marked **Experimental — API changes without notice**.
- SeNARS core does **not** currently provide the Iter substrate. It has no four-field loop state, no bounded experience cleanup, no durable sleeping tasks/signals, no atomic named tool replacement, no isolated dynamic TypeScript execution, no `tool_choice: required`, no first-token/stall timeouts, and no refusal-triggered backup provider.
- The SeNARS UI is extensible enough to host Iter, but has no agent selector and binds one `Agent` per `/ws` server.

**Functional benefit to the SeNARS UI: real but additive.**

Iter contributes a distinctly different control loop: experience-driven self-reprogramming with live-authored tools, channels, transformations, bounded experience, editable `memory/` documents, and a pinned panel. It does not improve NAL reasoning, and it must not share NAR's autonomous scheduler. The main UI gains are a second agent mode, a live component/activity surface, and an agent-editable pinned panel. The main cost is hosting two control loops without breaking the existing UI protocol and gates.

**Licensing:** `TODO.iter.md:1269-1284` treats SeNARS MeTTa as an external AGPL adoption blocker. Inside this repository that concern is moot: the root `LICENSE` is already AGPL-3.0 and `@senars/metta` is a native TypeScript interpreter (`packages/metta/src/engine/MettaEngine.ts`). Iter is MIT; including its vendored source or ported constants in an AGPL distribution requires retaining MIT attribution, which is compatible. No new third-party license decision is needed for the recommended architecture.

---

## 1. Substrate gap matrix

| Iter requirement | Current SeNARS state | Viable source |
| --- | --- | --- |
| Four-field durable loop state | Absent; `CognitiveLoop` has in-memory `iteration` (`packages/loop/src/loop.ts:29-123`), `AutonomyHeartbeat` in-memory counters (`packages/autonomy/src/heartbeat.ts:19-180`) | Pi Durable typed docs / `conversation.commit`, or small durable state store |
| Bounded experience cleanup | Generic truncation only (`packages/agent/src/compaction.ts`, `ModelRunner.ts:79-81`); no Iter preservation windows or Python code-point counting | Pure TypeScript reducer over `iter.experience` |
| Durable sleep / signal wake | `periodic`/interval only (`heartbeat.ts:163`, `loop/contract.ts:232`); `packages/events/src/signal.ts` is in-process | Pi Durable `sleepUntil` + `defineSignal`, or SeNARS durable task extension |
| Atomic named tool replacement | `packages/tools/src/impls/Registry.ts:19-31` throws on duplicates; `ToolManager.unregister` not atomic; `register-tool.ts:26-35` returns `not-supported` | Pi Durable `registry.install()` in-place replacement; else new atomic registry |
| Isolated dynamic TS execution | `createWasiSandbox` is timeout-only (`packages/capability/src/wasi-sandbox.ts:61-71`); Node VM sandbox explicitly not a security boundary | Pi CodeMode `CodemodeSandbox` + `esbuild`, or OS-level worker sandbox |
| `tool_choice: required` / auto | `ModelRunner.ts:172-184` omits `toolChoice`; `LMService.ts:202,320` is text-only; local middleware strips it (`providers/model-factory.ts:33-35`) | Pi AI provider request hook, or `@senars/lm` extension |
| Streaming timeout trio (500 / 30 / 10 s) | Caller `abortSignal` only (`LMService.ts:205,276,323`); Pi Durable has one `stream.timeoutMs` | Iter-specific stream watchdog |
| Primary → backup on refusal/empty/error | Failover is pre-request routing/circuit breaking (`providers/chains.ts:23-68`, `service/accounting.ts:145-221`); `tryGenerateText` retries same model hotter | Iter-specific provider adapter |
| No-tool / token-limit retry | `ModelRunner.ts:310-322` returns text and finishes | Pi Durable `onYield`, or Iter generation adapter |

**P0 decision:** Prefer consuming `@earendil-works/pi-durable`, `pi-ai`, `pi-codemode`, `pi-schema` + `esbuild` as libraries from a SeNARS-hosted Iter application. The `ui/spacegraphjs7/app/pi-durable` submodule already demonstrates this stack in-process with a faux provider. If root-workspace adoption is blocked by pnpm/gate constraints, fall back to targeted SeNARS-native implementations and record the added maintenance cost in an ADR. Do **not** assume `packages/lm` + `packages/agent` alone can deliver Iter parity.

---

## 2. UI integration assessment

Existing extension points make the UI work **moderate**:

- `defineApp` / `defineBundle` / `registerComposition` (`ui/src/client/framework/app.ts:53-159`, `bundle.ts:114-260`, `ui-contract/src/framework/composition.ts:33-91`) allow a new `ui/src/client/apps/iter/` app without touching the router (there is none; static HTML entries in `ui/vite.config.ts:64-76`).
- `defineSurface` + `Placement = 'viewport' | 'panel' | 'overlay' | 'inline'` (`packages/ui-components/src/framework/surface.ts:13-108`, `ui/src/client/core/surface.ts:38-110`) covers status, conversation, activity, and pinned panel.
- `<app-chrome>` has a `controls` slot (`ui/src/client/apps/shared/app-chrome.ts:100-160`); `<s-settings>` / `<config-hud>` / `registerConfigField` (`overlays/settings.ts`, `config-catalog.ts:33-48`) cover settings; `<senars-composer>` already submits while `$reasoningRunning` (`components/composer.ts:889-932`) but hardcodes `chat.user`/`reasoning.submit`.
- Wire protocol is extensible via `packages/protocol/src/`, `PROTOCOL_SPECS` (`ui/src/client/core/protocol-defs.ts:88-178`), `SERVER_HANDLERS` (`ui/src/server/protocol-server.ts:19-44`), `handlers.ts`, and `store-bindings.ts:105-307`.

Hard parts:

- **Agent multiplexing:** `createServerWithProjection(agent?)` (`ui/src/server/index.ts:603-631`, `1106-1143`) binds one `Agent` per `/ws`; `AppDescriptor.connection` (`framework/app.ts:44-50,151-159`) is declared but unwired in `connectApp()`. A shared agent selector is therefore deferred: ship Iter behind `senars iter` with a dedicated server/app entry first, then add a backend `AgentRegistry` + `agent.select` protocol frames if a unified selector is required.
- **Visual coverage gate:** any new registered surface/overlay/panel needs a screenshot cell in `ui/tests/visual/matrix.ts` or `ui/tests/components/visual-coverage.test.ts:15-46` fails.
- **Mobile:** `<s-app-shell>` and `<composition-view>` have no responsive rules; only legacy `<app-layout>` has `@container app (max-width: 640px)` (`app-layout.ts:88-101`).
- **Complexity gates:** `complexity-budget.json` fixes `workspaceCount: 18` and caps `productionLOC`, `exportSubpaths`, `circularChains` (`mustNotIncrease`). Prefer modules under existing packages; any new workspace or LOC increase requires an explicit, justified baseline update in the same commit (`scripts/lib/analysis/complexity-budget.ts:7-13`).

---

## 3. Scope: keep vs. drop from `TODO.iter.md`

**Keep**
- Upstream pin `e1bdd30`, MIT core only, no Omega branch.
- Iter kernel semantics: four-field state, user-task vs. observation, autonomous task selection/continuation, fast/slow pacing, `nop`, bounded experience cleanup, memory budget (3,000 chars), undelivered-text retry, tool-call limits/serial order.
- Dynamic tool/channel/transformation contracts, `send`/`nop`/`shell` seed, self-regeneration quine test, durable recovery, provider timeouts and backup routing.
- Substitution register for every deliberate divergence (`TODO.iter.md:1149-1165`), with frozen independently captured oracle traces.

**Drop or defer (with reason)**
- Standalone `iter-roam` Pi Roam plugin as primary architecture: a separate host and UI does not build on SeNARS.
- `@lezer/python` extractor, generated manifest, and `npm run generate && git diff --exit-code` CI gate as P0: 19 upstream files do not justify a parser-based code generator. Start with source-anchored constants and parity tests; add extraction only if upstream drift becomes real.
- Quine test on every PR: release-candidate gate with a scripted model, not a green-build dependency for each change.
- External SeNARS MeTTa licensing review: repo is already AGPL-3.0; `@senars/metta` is in-repo.
- `Node 26.15.1+` requirement from `TODO.iter.md:31`: current runtime is `v26.15.0`; verify minimum engine against the actually pinned Pi packages instead.

---

## 4. Implementation phases

### P0 — Platform decision and contract proof

- Vendor Iter at the pinned commit under `vendor/iter/`; record full hash and file hashes.
- In a throwaway branch, validate Pi Durable 1.11.0 / Pi CodeMode as workspace dependencies from root:
  1. Truncate response tool calls **before** `ToolTask` creation (or in provider adapter).
  2. `onYield` continues with an injected user message.
  3. `toolExecution: "serial"` preserves response order.
  4. Sleeping task wakes on deadline and on signal, survives restart.
  5. Named extension replacement is atomic and in-flight calls keep the old implementation.
  6. CodeMode worker can call injected host tools through the platform permission path.
- Decide: Pi libraries in SeNARS app vs. SeNARS-native implementations. Write `docs/adr/iter-substrate.md`.
- **Exit:** contract tests pass for the chosen substrate; no custom loop scheduler added without an explicit ADR exception.

### P1 — Iter kernel and experience (headless, deterministic)

- Four-field `LoopState`, event admission (`user_task` true/false), task selection and continuation, fast/slow pacing, `nop`, startup/recovery delays.
- Exact bounded-experience cleanup as a pure function: preservation windows, image truncation, orphan tool-result removal, Unicode code-point counting (`Array.from(value).length`, not `string.length`), pinned `json.dumps(..., ensure_ascii=False)`-equivalent serialization.
- Prompt assembly order (`prompt.txt`, channels, transformations, memory, experience, temporary controls), undelivered-message suffix, no-tool and token-limit retry strings, `memory/` projection with underscore exclusion and 3,000-char budget.
- Unit + property tests against frozen upstream-derived fixtures (`tests/unit/iter/` or `tests/iter/` registered via `pnpm vitest-configs:generate`).
- **Exit:** kernel, prompt, experience, memory, and pacing tests pass with no model and no UI.

### P2 — Dynamic components and execution

- One `iter.component` representation with role data (`tool | channel | transform | memory`), deterministic discovery, underscore disable, max tools 30 / max description 500 / max transformations 30.
- Component contracts and `esbuild` transpilation; isolated execution with injected, permission-checked host capabilities; per-invocation timeout 180 s, output cap 100,000 chars.
- Atomic live extension replacement, in-flight revision pinning, broken-component isolation.
- Seed components: `send`, `nop`, `shell` (backed by platform-approved execution tool).
- **Exit:** component lifecycle, hot-reload, isolation, and seed tests pass.

### P3 — Provider adapter

- Streaming content and fragmented tool-call assembly, reasoning fields, usage, finish reasons, refusal detection.
- Independent `LLM_TIMEOUT` (500 s), `LLM_FIRST_TOKEN_TIMEOUT` (30 s), `LLM_STALL_TIMEOUT` (10 s) via abort signals/stream watchdog.
- `TOOL_CHOICE` required/auto; primary → backup once on refusal, content filter, empty or provider error, preserving the original primary error if backup also fails.
- **Exit:** provider acceptance tests pass with scripted streams.

### P4 — CLI and SeNARS UI

- `senars iter [--model ...] [--profile ...]` via `packages/bin/src/commands/manifest.ts:33`, delegating to the Iter application from P1–P3.
- New `ui/src/client/apps/iter/` app: `defineBundle` + `defineApp` + `Composition` of `iter-status`, `iter-conversation`, `iter-composer`, `iter-activity`; pinnable `iter-panel` overlay (agent-editable, display-only, never injected into prompt or memory).
- New `iter.*` WS protocol frames for status, activity, pending input, settings, and panel updates; explicit pending-message queue for submits during active generation.
- Model/provider selection and `TOOL_CHOICE` toggle via `config-catalog` + `<s-provider>` extended with a model picker.
- Visual screenshot cells in `ui/tests/visual/matrix.ts`; container queries for mobile if required by the release definition.
- Defer shared agent selector until backend agent multiplexing exists.
- **Exit:** `pnpm ui:verify` and `pnpm gate:check` green; functional UI acceptance passes.

### P5 — Parity, recovery, and quine

- Frozen oracle corpus captured independently from upstream Python (never generated by the TypeScript implementation), normalized only through the substitution register.
- Durable restart, sleeping-task wake, pending-input preservation, unsafe side-effect non-retry.
- Migration of existing Iter `experience.json`, `loop_state.json`, and `memory/` into the chosen durable storage.
- Quine test: delete agent-authored components, regenerate from bootstrap instructions with a scripted model, execute `send`/`shell`/memory through test gateways, pass core parity scenarios. Release-candidate gate only.
- **Exit:** core parity, recovery, and quine tests pass.

### P6 — Optional MeTTa tool

- Expose `@senars/metta` as one ordinary bounded tool: separate space per invocation, evaluation/rewrite/depth/output limits, timeout, structured budget-exhaustion errors, no Node interop.
- Failure never terminates Iter. No NAL, RL, or SeNARS agent-framework integration.

---

## 5. Validation gates for every PR

`pnpm check`, `pnpm gate:check`, `pnpm refs:scan`, `pnpm ui:verify`, `pnpm complexity:budget` (or documented baseline update), `pnpm test:unit`, `pnpm test:integration`, `pnpm exports:audit`, `pnpm docs:drift`, plus new `tests/iter/` tier registered in generated vitest configs.

---

## 6. Risk register

| Risk | Mitigation |
| --- | --- |
| Pi Durable API churn (experimental) | Pin exact 1.x version; contract tests in P0; single adapter boundary |
| Two autonomous loops interfere | Iter owns its loop; SeNARS NAR scheduler never drives Iter sessions; no shared control policy |
| `iter.*` protocol frames bloat the shared `/ws` contract | Keep frames minimal; derive status from existing `cycle.state`/`telemetry` where possible |
| Visual coverage / complexity / exports gates fail | Register screenshot cells; prefer in-package modules; update `complexity-budget.json` explicitly in the same commit |
| Oracle corpus provenance | Capture traces from upstream Python independently; TypeScript harness never writes reference outputs |
| Over-engineering parity tooling | Defer extractor/manifest generator until 19 upstream files actually need automated drift detection |
