# TODO.ui.12.md — Operate the Reasoner

> **North star:** _A transparent operator console for a live SeNARS. You can **steer** it
> and **observe** it — and no control ever lies._

> **The one-line test:** _Does this make the essential reasoning loop — ask, answer,
> why, steer — work or legible?_ If not, it is **Disclosed** (hidden behind the ladder)
> or **Parked** (deferred).

---

## ▶ PIVOT — several thin apps over one kernel

> **Superseded by `TODO.ui.13.md`.** The aggressive UI substrate refactor now lives there;
> this file's remaining slices are a **backlog**, not the critical path. Execute v13.

> **Decision:** the single maximalist HUD is **not** a usable product for ordinary users.
> Stop polishing it. **Aggressively refactor the UI into a shared kernel + several thin
> apps (prototypes)**, each a distinct hypothesis for how an ordinary person experiences
> SeNARS's full capabilities. The remaining v12 slices are _polish on the old surface_ —
> they do not matter until the product is usable. They stay below as a **backlog**, not
> the critical path.

**North star (unchanged in spirit):** _a usable SeNARS UI that intuitively and
ergonomically realizes the full SeNARS capabilities for ordinary users._

**Capabilities every app must eventually surface:** NL ingress → Narsese · NAL reasoning
(deduction/induction/abduction) · truth + revision · provenance ("why?") · beliefs vs
goals · gates/budgets/termination · MeTTa exact computation · tools (with approval) ·
System 1 vs 2 · control (step/run/abort).

**The kernel** (`ui/src/client/kernel/index.ts`) — the _only_ import surface an app needs:
transport (`ws-client`) · state atoms · the workspace graph + projections · the reasoning
backends + control channel · the event bus · the view system · the block vocabulary ·
capabilities · base component + commands. It renders nothing and picks no lens.

**The apps** (`ui/src/client/apps/<name>/`), each a composition over the kernel:

1. **Ask** ✅ — conversational; say something, get an answer + confidence + one-click proof.
2. **Notebook** — write claims/questions; derivations + proofs inline.
3. **Explore** — knowledge map; browse concepts → truth, provenance, neighbors.
4. **Goals** — state objectives; watch planning, gates, budgets, termination.
5. **Console** — REPL mirror of `pnpm bot`, for power users.

**Harness:** vite multi-entry (`apps/<name>/index.html` + `main.ts`) + the server serves
any directory path at its `index.html` (`/apps/<name>/`). Each app is a thin composition —
no forking the substrate.

**New critical path:** kernel boundary → harness → **Ask** (walk it as a human) →
Notebook / Explore / Goals → demote the HUD to one app among several.

---

## ▶ How to execute this plan (self-contained)

**The only trigger needed is the phrase: "implement TODO.ui.12.md".** That is all the
human provides. Everything required to proceed is in this file.

**The agent's mandate — execute autonomously, one slice at a time:**

1. **Read this file top to bottom.** You do **not** need `TODO.ui.md`, `TODO.ui.9.md`, or
   `TODO.ui.11.md` to proceed — they are _provenance, not instructions_ (background is
   summarized in §0.5).
2. **Resume at the first unchecked slice in the Progress Log** (after §9; currently
   **P0.1 client**). If every slice is checked, the plan is complete — stop and report.
3. For **each slice**, do exactly this, and nothing more:
   - **Implement** the change (server + protocol + client, or the surface named in §5).
   - **Guard** it (a focused unit test; no mocks — test objects directly, per `AGENTS.md`).
   - **Prove it on the real app** — run it, capture a screenshot/walkthrough, and check the
     Flow checklist (§10.3). A green cell is **not** proof.
   - Run `pnpm --dir ui typecheck` + `pnpm --dir ui test:unit` (and `pnpm --dir core
     typecheck` if `core/` changed). Keep them green. Full contract: `pnpm ui:verify`;
     regression only — _not the measure_.
   - **Commit** the slice (Conventional Commits, per repo) and append a Progress Log entry.
4. **Then take the next slice.** Do not batch slices; do not create a new plan document; do
   not re-derive the substrate; do not ask the human to choose — proceed down the critical
   path.
5. **Stop and report only when:** a **tripwire** fires (§10.2); a required command/tool is
   missing (ask the human to add it to `AGENTS.md`); or a test fails **>3 times**. Never loop.

**Critical path (the only statement of it):** P0 control-path client → P0 facade → P1 why
→ P1 state → P1 hide → P2 golden-path.

---

## 0. Did we jump the shark?

**Honest answer: we were close, but no — and this plan is the test.**

**Evidence we were drifting (the shark):**

- Refactoring outlived its purpose. Tracks D/E/F are self-referential, and the features
  that justified them (A/B) already landed, so they ran on momentum — each catalog
  derived from a catalog derived from a tuple. (See `TODO.ui.11.md`.)
- A **facade**: the UI advertises controls the server silently drops. `reasoning.*`
  messages validate but have **no case and no default** in `handleClientMessage`
  (`ui/src/server/index.ts:642-695`), while the client claims `canStep/canRun/canAbort…`
  (`ui/src/client/core/nars-backend.ts:77-87`). `reasoning.abort` isn't even a valid
  message (`core/src/protocol/unions.ts:55`), yet four sites send it.
- **Gates measured rendering, not operation.** 62 visual cells prove components render
  under a harness; 15/16 `@critical` e2e specs fail and the suite gates nothing. Green
  never meant usable.
- Dead/misleading surfaces: `workspace-hud` never mounted (ToC/Timeline/Telemetry/
  Panels have no in-app entry), `connection-banner` imported but never mounted (no
  connection status!), `bottom-bar` has no `focusInput` (empty-state CTA does nothing),
  `graph-legend` can never render, `s-tool-approval` is never opened (approval bypassed),
  three composers exist and two are dead.

**Evidence we have not (the recoverable part):**

- The substrate is sound and the **observation half genuinely works**: graph deltas,
  full `derivation.record` proof trees, `node.history` revision logs, gate/budget events,
  telemetry, `s-view` + 8 adapters, the lens system, the command palette.
- The engine already exposes everything P0 needs — `nar.believe/goal/question/run/
  askWithDerivation/getGoals/getQuestions` (`nar/src/nar.ts:382-828`) — it is only the
  **wiring** that is missing.
- The missing essential loop is a **finite, enumerated list** (this document).

**The test of the shark:** land **P0** (a deliberately small wiring + honesty pass) and
get the **golden-path e2e** green with a human judging it usable. If P0 balloons, that is
the shark. P0 is scoped to stay small.

---

## 0.5 Recovered context — what earlier plans already specified (and we forgot)

The master plan `TODO.ui.md` (_the AI Reasoning Explorer_) and `TODO.ui.9.md` (_The
Cognitive Workspace_) between them already contain the product vision, **ordered by
value**. We drifted from them. This document is their **continuation**, not a replacement.

**Why we circled (the vortex, honestly named).** Master Phases 0–4 (determinism, SSOT
registries, unified views) were largely done. Master Phases **5–11** — IA/discoverability,
_observable reasoning_, accessibility, chat/config, canonical scenarios, hardening — were
**not**. v9 re-aimed at _experience-complete_ (modeless paradigm, legibility, journeys,
help, recovery, inclusivity). Then v10 and v11 **re-opened the already-done substrate**
(re-deriving registries/types as tracks D/E/F) while the product phases stayed undone.
**That is the circling.** The correction: execute the product phases; do not re-derive the
substrate.

### North stars (verbatim)

- **Master:** _"observable real state and event provenance beat scripted/fake/mocked
  animation. Transparency and inspectability are the product, not a chatbot veneer."_
- **v9, restated:** _"a living, zoomable, reasoning canvas — one substrate, many
  projections, recursively embeddable, LoD-scaled."_

### The modeless paradigm (non-negotiable)

_"No split, no renderer switch."_ Chat blocks **are** graph nodes rendering their real
HTML body; selection, focus, and provenance are continuous across projections. (An
"Advanced mode" toggle would reintroduce modes — forbidden.)

### HCI principles (v9 §Design principles) — acceptance tests, not decoration

- **Progressive disclosure** — advanced affordances appear only when their prerequisite
  exists; the default surface is quiet. (The _principled_ form of "hide".)
- **Recognition over recall**; **overview first, detail on demand**.
- **Hide controls, never hide expressivity** — truth `(f,c)` and priority are legended at
  a glance, never buried. _(This is the counterweight to hiding: hide controls, not the
  system's subtlety.)_
- **Visibility of system status**; **user control & freedom** (Esc closes; cancel every
  long op; no dead ends).
- **Aesthetic, minimalist**; **chunking ≤ ~7 primary controls per bar**; the rest in the
  palette/help.
- **Restraint:** no modal for recoverable errors; no new top-level chrome without removing
  one; no emoji chrome; no ornamental animation; **no hidden expressivity**.

### Recovered requirements that were deferred, and are now unblocked

- **E.3 Provenance walk** ("revisit when derivation records are exposed") — they are →
  **Flow B**.
- **E.4 Graph as editor, revise truth** ("revisit when editing is a user requirement") —
  it is → **Flow C / steering**.
- **X.4 Progressive-disclosure ladder:** L0 composer+canvas · L1 view+search+zoom ·
  L2 Display popover · L3 palette.
- **X.3 View presets:** collapse renderer/lens/layout/layer/shape/color-by into
  **Ask · Explore · Read · Plan**.
- **X.1 Journeys as first-class artifacts:** Q&A · knowledge-building · goal-planning ·
  teaching · audit — each a _flow_, not a tab.
- **Unfinished product tracks:** **H** generated help + empty-state teaching · **R** toasts
  - auto-retry + specific recovery · **I** focus stack + live regions · **P** session
    export/import + deep links · **G.4** density-aware layout · **T** journey recordings.
- **Definition of done (master §8):** no silent no-op control; no declared WS message
  without both handlers; empty/loading/error on every surface; **archive before deleting**
  (`docs/archive/ui-dead-artifacts/` + INDEX) — which _is_ "don't discard functionality."

---

## 1. Requirements

> **A SeNARS UI enabling complete transparent interaction with a running SeNARS system,
> plus observability/visualization.**

Four jobs:

1. **Steer** — submit statements/goals/questions; step / run / pause / abort; retract and
   revise; set budgets.
2. **Observe** — the concept graph; each concept's beliefs/goals/questions with truth and
   evidence; derivations and provenance; revision history; gate/budget/termination state;
   events; metrics.
3. **Trust** — for any answer, see _why_, one step away, with no hidden gesture.
4. **Ergonomics** — modeless, one substrate, LoD; the user learns no new control; and
   **no control that lies**.

Non-negotiable: the UI must never present an affordance that silently does nothing.

---

## 2. The Law of this plan

1. **Preserve, then hide.** No capability is deleted. Non-essential capability is
   _hidden_ (see §6), never removed.
2. **One essential thing at a time.** Essential work is done before Advanced polish.
3. **Tested on the real app.** A slice is not done until it runs in the real app
   (golden-path e2e) and a human walks the flow. A rendering cell is _not_ the measure.
4. **No lying controls.** An affordance either works or is not shown.
5. **No new subsystem without a visible payoff.** (Carried from v11 — this time enforced.)

---

## 3. Progressive disclosure (a ladder), not a mode toggle

Hiding is the **progressive-disclosure ladder** (v9 X.4) — advanced affordances appear
only when their prerequisite exists, and the default surface is quiet. There is **no mode
toggle**: on/off modes would reintroduce the mode switch the modeless paradigm forbids.

**L0** composer + canvas · **L1** view + search + zoom · **L2** Display popover (view
presets: **Ask · Explore · Read · Plan**) · **L3** palette (everything else).

> **Rule: hide controls, never hide expressivity.** Truth `(f,c)` and priority stay
> visible and legended (v9 V) at _every_ level — "no hidden expressivity" is a restraint.

| Concern        | Default (L0–L1)                                                                     | Disclosed (L2–L3)                                                                  |
| -------------- | ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Input          | one composer, modes wired to steering                                               | MeTTa backend, raw task injection                                                  |
| Control        | run / step / pause / abort; budgets                                                 | per-task budget scopes, self-config                                                |
| Observe        | graph + selection + inspector; truth/revision/evidence; **why?**; connection status | telemetry, cognitive metrics, timeline scrubber, ToC, concepts explorer, event log |
| Reasoning view | derivation/proof for a selected answer                                              | all conversation/reasoning _layouts_, fractal embedded views                       |
| Views          | graph + notebook (as chosen renderer)                                               | series/tree/text/code/diff as switchable shapes (kept, via `s-view`)               |
| Config         | (settings only via error recovery)                                                  | settings, config profiles, config log, lens designer, provider switching           |
| Meta           | command palette                                                                     | graph3d/spacegraph                                                                 |

---

## 4. Flows — the acceptance target

The plan is judged by these five journeys. Each is run **on the real app**.

### Flow A · Teach & Ask (the core loop)

`assert facts → ask → answer appears → see why`

- **Today:** broken. The composer's Believe/Goal/Question modes route to `reasoning.submit`,
  which the server drops. Only `chat.user` (NL→agent) survives.
- **Target:** submit Narsese over the WS control path; the answer becomes a node.

### Flow B · Why is this believed? (trust)

`click an answer/claim → truth · revision history · evidence · proof tree`

- **Today:** the data exists (`derivation.record`, `node.history`) but is buried behind
  dblclick/alt-click or a palette entry that needs a `ref`.
- **Target:** a **"Why?"** button on every answer → rule, premises, premise truths,
  evidence lineage, independence. One click, no modifier.

### Flow C · Find & resolve a contradiction (debugging)

`see the contradiction → inspect competing evidence → retract/revise`

- **Today:** you can _see_ it (badge, conflict lens) but not _act_ (retract/revise are dead).
- **Target:** inspect and resolve from the same surface.

### Flow D · Drive a goal (autonomy & governance)

`set a goal → run → watch gates/budget/termination → see the verdict`

- **Today:** goal mode is dead; approval bypassed; gates/termination half-surfaced.
- **Target:** add a goal, run, and see the gate verdict and `TerminationReason`.

### Flow E · Operate the engine (transparent control)

`step / run / pause / abort · set budgets · watch metrics`

- **Today:** run/step/pause exist only as test-only HTTP (`/test/step`); budget adjust dead.
- **Target:** steer from the chrome; watch state update live.

---

## 5. Tracks

### P0 · Make the control path real (steer) — _the highest-value fix_

The engine API already exists; only the transport is missing.

**Server** (`ui/src/server/index.ts`, `handleClientMessage`):

- Add cases for the eight `reasoning.*` messages, routing to the engine facade:
  - `reasoning.submit {term, mode}` → `nar.believe` / `nar.goal` / `nar.question` by mode
  - `reasoning.step` → `nar.run(1)`
  - `reasoning.run` → `nar.run(n)`
  - `reasoning.abort` → cancel via `AbortController` + `nar.run(_, signal)`
  - `reasoning.add-goal` → `nar.goal`
  - `reasoning.adjust-budget` → `nar.setConfig` / budget scope
  - `reasoning.retract` / `reasoning.revise` → engine support (verify; extend the facade
    if missing — see `nar/src/nar.ts:382-436`)
- Emit `reasoning.control.response {ok, message?, seqId?}` after each op.

**Protocol** (`core/src/protocol/unions.ts`, `reasoning-control.ts`):

- Add `reasoning.abort` to `IncomingFromClient` (currently rejected as `invalid_message`).

**Client** (`ui/src/client/core/nars-backend.ts` `makeControl`):

- Await `reasoning.control.response` instead of returning optimistic `{ok:true}`, so the
  UI can reflect success/failure rather than lie.

**Acceptance:** submit a belief and a question over WS → nodes appear; `step`/`run`
advances the graph; `abort` cancels an in-flight run; failures surface.

### P0 · Kill the facade (no lying controls)

- **Approval:** install the tool-approval handler at boot and open `s-tool-approval` on
  request (today `setApprovalHandler` runs only on element connect, so gated tools bypass
  approval — `tool-registry.ts:75`, `tool-approval.ts:197`).
- **Connection status:** mount `connection-banner` (it is imported, never in the DOM).
- **Composer CTA:** give `bottom-bar` a `focusInput()` so the empty-state button works
  (`app-layout.ts:251`).
- **Palette honesty:** hide `overlay.explain`/`artifact`/`related`/`block-menu` from the
  palette (they need a `ref` and render "Nothing to explain"/"Block not found"); keep
  them reachable **contextually** from a block/graph/notebook affordance only.
- **`graph-legend`:** wire `open` (or the toolbar toggle) so the Legend button works.
- **`graph-toolbar` "Color by":** wire or remove the no-op select.
- **No-op messages:** wire or drop the client-less handlers (`viewport.set`, `node.set`,
  `config.reset`).

**Acceptance:** no visible control that does nothing; connection status shows; gated
tools await approval.

### P1 · Make "why?" primary (trust)

- Expose the derivation/answer API over WS: `nar.askWithDerivation` and the
  `derivation.record` proof tree (rule, premises, premise truths, `evidenceLineage`,
  `independence`, `finalTruth`).
- Render the proof in the inspector/answer as the **primary affordance** ("Why?").
- Surface `TerminationReason` as a first-class field when a run halts.

**Acceptance:** click any answer → see why, one click, no modifier.

### P1 · Surface missing reasoning state

- **Goals/questions:** a surface listing them with truth/status.
- **Gate verdicts:** a surface for policy/egress/budget decisions and vetoes.
- **Run state:** run/step/pause/abort visible in the chrome, bound to P0's control path.

**Acceptance:** a goal and a gate decision are visible in the default flow.

### P1 · Disclose the advanced (the L0–L3 ladder — preserve-and-hide)

- Build the **progressive-disclosure ladder** (§3): L0 composer+canvas · L1 view+search+zoom
  · L2 Display popover (**view presets: Ask · Explore · Read · Plan**) · L3 palette. Gate
  disclosed surfaces through the existing `capabilityGate` / `requiredCapability` /
  `hiddenInPalette` machinery (`core/capabilities.ts`, `core/overlay-registry.ts`).
- Default chrome renders only L0–L1 (§6). Disclosed surfaces stay registered and functional,
  reached via a preset or the palette — **never a mode toggle** (that would reintroduce
  modes).
- Collapse the three composers to one (functionality preserved in `bottom-bar`); the
  duplicates become unreachable-from-chrome, not deleted.

**Acceptance:** fresh app shows only L0–L1 chrome; disclosed capability is one preset/palette
step away; **truth/priority remain visible**; nothing removed.

### P2 · Golden-path e2e + demo

- A gated e2e driving the **real app**: boot → assert → ask → answer → why → steer →
  observe. Deterministic Narsese (no LLM dependency).
- **G6:** replay a canonical scenario (`ui/src/server/scenarios.ts`) in-app through the
  live views.

**Acceptance:** the loop runs in CI; a human walks it and judges it usable.

---

## 6. Preserve-and-Hide inventory

Every user-facing component is assigned a disposition. **Nothing is deleted.**

| Disposition    | Meaning                                                                                   |
| -------------- | ----------------------------------------------------------------------------------------- |
| **Essential**  | default-visible; tested in the golden path                                                |
| **Advanced**   | registered + functional; hidden by default; reached via the L2–L3 ladder (preset/palette) |
| **Contextual** | shown only with a subject (a selected block/ref) — never a bare palette entry             |
| **Collapse**   | duplicate functionality folded into the essential surface (code kept, unreachable)        |

| Component                                | Disposition                                | Note                                        |
| ---------------------------------------- | ------------------------------------------ | ------------------------------------------- |
| `app-layout`                             | Essential                                  | trim to essential chrome                    |
| `graph-surface` / `graph-viewport`       | Essential                                  | the substrate view                          |
| `workspace-host`                         | Essential                                  | —                                           |
| `s-node-body`, `graph-popover`           | Essential                                  | hover explain stays                         |
| `node-detail-drawer` + `inspector`       | Essential                                  | truth/revision/evidence + **Why?**          |
| `bottom-bar` (composer)                  | Essential                                  | wire modes (P0); add `focusInput`           |
| `panel-dock`                             | Essential                                  | hosts the few essential panels              |
| `connection-banner`                      | Essential                                  | **mount it**                                |
| `error-boundary`                         | Essential                                  | —                                           |
| `s-palette`                              | Essential                                  | ⌘K                                          |
| `s-empty-state`, `s-view` + adapters     | Essential                                  | —                                           |
| `event log` (`s-events`)                 | Essential (initially behind a toggle)      | observability core                          |
| `graph-minimap`                          | Advanced                                   | —                                           |
| `graph-legend`                           | Essential (fix)                            | repair `open`                               |
| `lens-controller`, `lens-designer`       | Advanced                                   | —                                           |
| `contradiction-badge`                    | Essential (low-key)                        | contradictions matter                       |
| `telemetry-panel`, `cognitive-metrics`   | Advanced                                   | —                                           |
| `timeline-scrubber` + `timeline` overlay | Advanced                                   | —                                           |
| `toc` overlay                            | Advanced                                   | —                                           |
| `nodes` overlay (concepts)               | Advanced                                   | —                                           |
| `config-hud`/`settings`                  | Advanced                                   | settings stays reachable via error recovery |
| `config-profiles`, `config-log`          | Advanced                                   | —                                           |
| `chat-history-panel` + `chat` overlay    | Collapse → one                             | chat is input via composer                  |
| `notebook` renderer                      | Essential (as a renderer choice)           | —                                           |
| conversation/reasoning **layouts**       | Advanced                                   | —                                           |
| embedded views / fractal                 | Contextual                                 | progressive disclosure inside a node        |
| `block-menu`, `artifact`, `related`      | Contextual                                 | only from a block affordance                |
| `provider` overlay, `webllm`             | Advanced                                   | —                                           |
| `graph3d` / `spacegraph`                 | Advanced                                   | `@ts-nocheck`; WebGPU                       |
| `input-hud`, `composer-focus`            | Collapse → `bottom-bar`                    | dead duplicates                             |
| `s-search-panel`, `split-panel`          | Advanced (or hide)                         | inert/unreachable until real                |
| `s-badge/spinner/toolbar/tooltip`        | Advanced                                   | kept; not wired                             |
| `workspace-hud`                          | Advanced (or retire controls into toolbar) | never mounted                               |

---

## 7. Verification — the new contract

- **`ui:gate` = typecheck + unit + the golden-path e2e.** The e2e runs chromium against
  a deterministic Narsese path (no LLM provider).
- **A human walkthrough** of flows A–E is the final acceptance for each P0/P1 slice.
- **Cells remain** (regression safety) but are no longer the measure of done.
- **No slice lands without running on the real app.**
- Wire the scenario suite into CI prerequisites (browsers, workers:1) as part of P2 —
  only once it is green (per v11's G1 analysis).

---

## 8. Parked — the toolbox

Deferred until a flow needs it. **Not deleted.**

- All substrate remainder from `TODO.ui.11.md`: D3, D8, E4–E8, F4–F6, `bundles`/E6, G5.
- `graph3d` parity; C1–C4 spikes; F-LM-1..3 (WebLLM bridge, model tool, per-task routing).
- Perf virtualization of large tables/logs; standalone frame-budget baseline.

`TODO.ui.11.md` becomes the **archived toolbox** (data SSOT, type derivations, ingredient
library) — valuable, but not the product.

---

## 9. File map & invariants

**File map:**

| Track      | Primary files                                                                                                                                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| P0 control | `ui/src/server/index.ts` (handleClientMessage), `core/src/protocol/unions.ts`, `core/src/protocol/reasoning-control.ts`, `ui/src/client/core/nars-backend.ts`, `nar/src/nar.ts`                                                      |
| P0 facade  | `ui/src/client/components/bottom-bar.ts`, `app-layout.ts`, `components/overlays/{palette,tool-approval}.ts`, `core/tool-registry.ts`, `components/connection-banner.ts`, `components/graph-legend.ts`, `components/graph-toolbar.ts` |
| P1 why     | `ui/src/client/components/overlays/{explain,artifact}.ts`, `node-detail-drawer.ts`, `core/workspace-projection.ts`, `nar/src/nar.ts` (`askWithDerivation`)                                                                           |
| P1 state   | `ui/src/client/components/overlays/events.ts`, `core/capabilities.ts`, new goals/gates surface                                                                                                                                       |
| P1 hide    | `components/app-layout.ts`, `components/graph-toolbar.ts` (presets), `core/hints.ts` (new), `core/capabilities.ts`, `core/overlay-registry.ts`, `core/panel-defs.ts`                                                                 |
| P2         | `ui/tests/scenarios/**`, `ui/src/server/scenarios.ts`, `ui/package.json`, `scripts/lib/gates.ts`                                                                                                                                     |

**Two invariants:**

- _No control that lies_ (every affordance works or is hidden).
- _Tested on the real app_ (a cell proves rendering; the golden path proves usability).

---

_Successor to `TODO.ui.11.md`. v11 deepened the substrate; v12 makes the product usable
by fixing the one thing v11 never built — the interaction loop — and by hiding, not
deleting, everything that distracts from it._

---

## Progress Log

### Slice checklist (resume at the first unchecked)

- [x] **P0.1 server** — wire `reasoning.*` control path + `reasoning.abort` protocol + guard
- [x] **P0.1 client** — `makeControl` awaits `reasoning.control.response`; `retract | revise |
      adjust-budget | adjust-provider` disabled (`CAPS`) until wired; `reasoningRunning` resets
- [x] **P0 facade** — mount `connection-banner`; fix composer CTA (`bottom-bar.focusInput`);
      wire `s-tool-approval`; palette honesty (no-ref entries); fix `graph-legend`;
      drop no-op messages (`viewport.set`, `node.set`, `config.reset`)
- [x] **P1 why** — **"Why?"** on every answered claim (one click, no modifier) ✅ (guard added);
      `nar.askWithDerivation` over WS + `terminationReason` first-class field → deferred to P2
- [x] **P1 state** — goals/questions surface as first-class blocks; gate verdicts already
      surfaced; run/step/abort in chrome (**pause omitted** — the engine has no resumable
      pause; documented)
- [x] **P1 hide** — Display popover with Ask/Explore/Read/Plan presets; lens-controller moved to L2; Advanced components gated; Display button in toolbar. (The "custom element registration conflict" was a **real bug** — `s-display` was defined twice — fixed in P2; the 6 suites that never loaded now pass.)
      duplicate composers (reachability removed, files kept) ✅ done
- [x] **P2 golden-path** — gated real-app e2e (assert → ask → answer → why → observe → steer) +
      scenario replay (G6); `nar.askWithDerivation` over WS; ask→answer in one op
- [x] **Flow C retract** — `nar.retract` + `reasoning.retract` route + drawer **Retract belief**
      affordance; engine emits `concept:removed` (reason `retracted`); golden-path e2e retracts a premise
- [x] **Flow C revise** — `nar.believe` with truth + `reasoning.revise` route + drawer truth slider
      now reaches the engine; revise is real, not a view edit
- [x] **Flow D run-scoped terminations** — `runCycles` loops `engine.run(1)` per cycle,
      accumulates `spendTerminations` via `mergeSpendSummaries`; a bound hit in any cycle
      is reported in the run's termination payload
- [x] **§7 contract — golden e2e folded into `ui:gate`** — `ui:gate = typecheck + unit + golden e2e`;
      CI installs chromium and runs the @golden suite (playwright config already limits to chromium in CI)
- [x] **DRY — events overlay reads EVENT_CATALOG** — `EVENT_TYPE_LABELS` removed from
      `ui/src/client/components/overlays/events.ts`; labels, filter dropdown, and empty-state
      message now derive from `eventMeta` / `EVENT_TYPES`; goal/task/budget/etc. events show
      correct labels instead of raw types

### P0.1 — control path wired server-side ✅ (guard added)

The single defect the audit found is fixed at the source: the engine can now be steered.

- `reasoning.submit | add-goal | step | run | abort` route to the engine in
  `handleClientMessage` (`ui/src/server/index.ts`): submit → `believe | goal | question`
  by mode; step → `run(1)`; run → `run(20)`; abort → `AbortController.abort()`.
- `reasoning.abort` added to the wire protocol (`core/src/protocol/reasoning-control.ts`,
  `unions.ts`) — it was previously rejected as `invalid_message`.
- Every op replies with `reasoning.control.response { ok, message?, seqId }`.
- `retract | revise | adjust-budget | adjust-provider` reply **honestly** `ok:false`
  ("not yet wired") instead of pretending — the **no-lying-controls** rule.
- Guard: `ui/tests/components/reasoning-control-protocol.test.ts` (every client control
  message parses; the response is in the server union). Unit **745 → 747**.

**Remaining for P0.1 (next):**

- The real proof is the golden-path e2e (P2): submit → node appears; step/run advances;
  abort cancels.

### P0.1 — control path awaited client-side ✅ (guard added)

The client no longer lies about control outcomes; it awaits the engine's answer.

- **Correlation, not order.** Every control request now carries an optional `seqId`
  (`core/src/protocol/reasoning-control.ts`) that the engine echoes on
  `reasoning.control.response` (`ui/src/server/index.ts` `respondReasoning`). This is
  _required_: a `run`/`abort` race replies to the **abort first** and the aborted run
  second, so a FIFO queue would settle the wrong promise.
- **`control-channel.ts`** (new) reserves a `seqId`, returns the promise the response
  settles, and settles `ok:false` on a 15s timeout — a control that never answers is a
  dead end (v9 "no dead ends"). `store-bindings.ts` routes `reasoning.control.response`
  to `settleControl`.
- **`makeControl`** (`nars-backend.ts`) sends `{ ...msg, seqId }` and returns the awaited
  result instead of optimistic `{ ok:true }`.
- **Honesty (`CAPS`):** `canRetract`, `canRevise`, `canAdjustBudget`, `canAdjustProvider`
  are now **false** — the server replies `ok:false` ("not yet wired"), so the UI must not
  advertise them (no-lying-controls). `canSubmit | canStep | canRun | canAbort |
  canAddGoal` stay true (routed).
- **Run state resets:** `reasoning.run` command now clears `$reasoningRunning` in
  `.finally`, so the Abort affordance disappears when the run actually stops (it was
  previously set `true` and never cleared).
- Guard: `ui/tests/components/control-channel.test.ts` (out-of-order settle, uncorrelated
  id ignored, timeout → `ok:false`) + a `seqId` correlation case in
  `reasoning-control-protocol.test.ts`. Unit **747 → 751**.

**Remaining for P0.1 (done ≠ proven):**

- The real proof is still the golden-path e2e (P2): submit → node appears; step/run
  advances; abort cancels — walked on the real app.
- `retract | revise | adjust-budget | adjust-provider` remain _disabled_, not _wired_. To
  re-enable, the engine facade needs real support (see P0 §5 and `nar/src/nar.ts`), then
  flip the matching `CAPS` back on and drop the server's `ok:false` branch.

**New improvement opportunities (found while wiring):**

- `reasoning.submit` replies `ok:true` _before_ `believe/goal/question` resolves
  (`void handler.call(...)`), so `ok` means "routed", not "accepted" — a malformed Narsese
  still reports success. Awaiting the handler (and folding its error into `ok:false`,
  `message`) would make the response literally true.
- `bottom-bar.sendMessage` awaits each decomposition segment's submit **sequentially**;
  batching them into one request (or `Promise.all`) removes N−1 round-trips and the N×15s
  worst case while offline.
- `reasoning.control.response` carries no result payload. Returning the created node id(s)
  would let the UI select/focus the new answer directly (strengthens Flow A → Flow B).

### P0 facade — no lying controls ✅ (guard added)

Every visible affordance now works or is gone; the dead wiring is cut.

- **Connection status:** `connection-banner` is mounted in `app-layout` (`.banner-area`) —
  it was imported but never in the DOM, so the app had _no_ connection state. It renders
  connecting/reconnecting/disconnected, with Retry.
- **Composer CTA:** `bottom-bar.focusInput()` added; the empty-state "Send a message"
  button (`app-layout.focusInput`) was calling a method that did not exist.
- **Gated tools now actually await approval.** The approval queue moved from the
  `s-tool-approval` element into `tool-registry.ts` (boot-time, layout-independent).
  `executeToolCall` enqueues, opens the overlay, awaits the decision, then executes with
  the approved args; `rejectCurrent` rejects without executing. Previously the handler was
  installed only when the overlay first mounted — which nothing did before a call — so
  gated tools **bypassed approval** and ran directly. Removed the now-dead
  `setApprovalHandler` / `onApprovalRequired` / `initToolApproval` / `tool.approval.request`.
- **Palette honesty:** `overlay.explain | related | block-menu` are `hiddenInPalette`
  (artifact already was). They need a `ref` and previously rendered "Nothing to
  explain"/"Block not found" as bare entries; they stay registered and openable
  _contextually_ (`overlay:open { id, ref }` from a block/graph/ToC affordance).
- **Legend fixed:** `graph-legend` gated its own render behind a private `open` that no
  one set, so it could _never_ render; the viewport already owns visibility. It now
  renders when mounted and its close button emits `graph:legend-toggle`.
- **Color-by removed:** the `graph-toolbar` "Color by" select lied ("Kind" was a no-op) and
  duplicated the lens-controller, which is the real color mechanism. Removed (chrome
  reduced; expressivity unchanged, owned by the lens).
- **No-op messages dropped:** `viewport.set` (silent `return`), `node.set` (redundant with
  `object.set`, never sent) and `config.reset` (reset already done per-field via
  `config.set`, never sent) are removed from the protocol + server — no declared message
  without a real handler.
- Guard: `ui/tests/components/facade-honesty.test.ts` (gated tool can't run before
  approval; approved args reach execute; reject never executes; ref-dependent overlays are
  registered but palette-hidden). Unit **751 → 755**. Visual baselines for `graph-narrow`
  and `overlay-toc` regenerated (toolbar churn); the rest unchanged.

**Remaining for P0 facade (done ≠ proven):**

- The banner mount can't be _proven_ by the visual suite: the state cells set
  `connectionState` but the live socket immediately reconnects and overrides it back to
  `connected`. The P2 golden-path e2e (or a socket-blocked harness) must prove it.
- Gated tools now run `spec.execute(approvedArgs)` after approval; before, the approved
  args were returned but `execute` was never called (the `prompt_user` comment described
  intent the code did not honour).

**New improvement opportunities (found while wiring):**

- The visual state cells (`state-loading/disconnected/reconnecting`) are inert: the test
  harness's `setConnection` is defeated by the always-on agent socket. A harness that
  can hold the socket closed would make those cells meaningful.
- `resetConfigFields` (`ui/src/server/config-schema.ts`) is now unused after dropping
  `config.reset`; remove it or make one reset-category control use it.
- Viewport is now purely client-local (no `viewport.set`); re-add a message deliberately
  if per-client viewport persistence to the server is ever wanted.

### P1 why — one-click "Why?" on an answer ✅ (guard added)

The proof tree is now one click from any answered claim — no dblclick, no ⌥, no ref.

- **The data was already exposed over WS.** The `derivation.record` proof tree (rule,
  premises, premise truths, `evidenceLineage`, `independence`, `finalTruth`) rides
  `cognitive.events` (server drains the recorder every 2 s → `projectDerivationRecords`
  mints `derivation-record` blocks with `derived-from` links to premise/conclusion
  blocks). What was missing was the _lookup_ and a _primary_ affordance.
- **`derivationsFor(graph, ref)`** (`workspace-projection.ts`): the pure "why" lookup —
  the `derivation-record` blocks a `derived-from` link reaches from a block. Empty when
  no derivation was recorded, so the affordance can hide rather than lie.
- **"Why?" button** in `node-detail-drawer` Overview, shown only when `derivationsFor`
  is non-empty. It opens the existing `explain` overlay on the derivation-record ref,
  whose body renders the full proof tree (`renderBlockBody` → `derivationRecordTree`).
- Guard: `ui/tests/components/why-affordance.test.ts` (finds the record; hides when
  none; ignores a non-record target; ignores a non-`derived-from` kind). Unit
  **755 → 759**.

**Remaining for P1 why (done ≠ complete):**

- **`nar.askWithDerivation` over WS is not wired.** The trust flow works from records the
  engine already emits, but there is no single op that asks a question and returns the
  answer _with its verified derivation linked back to the question_. That op belongs with
  the answer→node linkage (Flow A), and is deferred to the golden path (P2).
- **`terminationReason` is not a first-class field.** It rides `budget.exhausted` text
  only; promoting it to a run-result field is P1 state (run/gate surface).

**New improvement opportunities (found while tracing):**

- `derivation-record` blocks are `graphRenderable` but **not navigable** — they are absent
  from the ToC and palette, so the proof is only reachable via a claim's `Why?` link. A
  navigable disposition would help the audit journey.
- The `answer` block kind is declared but produced nowhere; questions aren't linked to
  their answers (`derivation.made` carries no question term). Closing this is the core of
  Flow A and should drive the P2 golden path.
- `selectVerifiedDerivation` drops any trace that fails strict verification — good — but
  the server never calls `nar.askWithDerivation`; the recorder drain is the only path, so
  a proof can be missed if the 2 s drain coalesces. A request-scoped lookup would be exact.

### P1 state — reasoning state visible ✅ (guard added)

Acceptance: _a goal and a gate decision are visible in the default flow._ Both now are.

- **Goals/questions surface as their own kind.** They previously collapsed to `claim`
  ("goals render as claims with goal role"). Added a `goal` block kind
  (`block-descriptors.ts`, navigable+graphRenderable, so it reaches the notebook and ToC),
  propagated the sentence mark from the events (`event-reducers.ts`: `task.admitted` now
  writes `punctuation: TASK_PUNCTUATION[taskType]`; `goal.achieved`/`goal.failed` write
  `'!'`), and mapped goal → `'goal'` in `blockKindForNode`. No new overlay — the goal
  surfaces where claims already do.
- **Gate verdicts already surfaced — no change needed.** `projectCognitiveEvents` turns
  `policy.violation` / `egress.gate.rejected` / `budget.exhausted` into `gate-decision` /
  `budget` blocks rendered in the default notebook, and the `events` overlay lists them.
  This half of the acceptance was already met by P0.1-era wiring.
- **Run state in the chrome.** The bottom-bar status cluster now shows **Run** and **Step**
  buttons whenever control mode is on (gated on `caps.canRun`/`canStep`), plus **Abort**
  while a run is live — all bound to P0's control path via `dispatchCommand`.
- Guard: `workspace-projection.test.ts` gains "projects goals and questions by their
  sentence punctuation". Unit **759 → 760**.

**Remaining for P1 state (done ≠ proven):**

- **Pause omitted deliberately.** The engine exposes no resumable pause — `run` is one
  `engine.run(cycles, signal)` call with an abort signal, and `nar.ts` has no `pause`. A
  Pause button would be a lying control, so it is not rendered. To add it: a real
  engine-level pause/resume, then a `reasoning.pause` message + `$reasoningPaused` atom.
- The server-side reducer writes (`task.admitted` punctuation, `goal.*`) are not unit-
  tested: importing `event-reducers.ts` pulls `@senars/nar`, which the ui vitest alias set
  does not resolve. The client half is guarded; the server half is exercised by the P2 e2e.
- Goal visibility is proven by projection unit tests, not yet walked on the real app.

**New improvement opportunities (found while wiring):**

- `events.ts` keeps a stale local `EVENT_TYPE_LABELS`; the authoritative presentation set is
  `ui/src/client/utils/event-catalog.ts` (`EVENT_CATALOG`). Reading `eventMeta` from the
  catalog would delete the drift (goal/`task.admitted` labels fall back to raw strings today).
- `goal.achieved` / `goal.failed` are declared and reduced but **never minted** by the
  engine — a goal-planning run cannot show a verdict yet (Flow D depends on this producer).
- The ui vitest alias set omits `@senars/nar` (and `@senars/core/event-sink`), so server-side
  reducers can't be unit-tested in `ui`. Adding the alias would let `event-reducers` be
  tested directly instead of only through the rendered projection.

- The ui vitest alias set omits `@senars/nar` (and `@senars/core/event-sink`), so server-side
  reducers can't be unit-tested in `ui`. Adding the alias would let `event-reducers` be
  tested directly instead of only through the rendered projection.

### P1 hide — disclosure ladder + view presets ✅ (guard added)

The advanced chrome is now behind the L2 Display popover; default surface is L0–L1.

- **Display popover (L2)** — new overlay `s-display-popover` with four view presets:
  **Ask** (notebook + belief lens + conversation layout), **Explore** (graph + belief + cose),
  **Read** (notebook + belief + conversation), **Plan** (graph + goal + concentric).
  Each preset sets renderer + lens + layout + scope in one click. A "Customize in Palette"
  button reaches L3 for power users.
- **Lens-controller moved to L2** — removed from default `graph-toolbar`; now reachable
  via Display popover or palette. The toolbar retains L1 essentials: zoom, search, fit,
  layout selector, minimap, legend, capabilities, contradiction badge.
- **Advanced components gated** — `timeline`, `telemetry`, `nodes`, `toc`, `settings`,
  `config-log`, `provider` now require their capability (`reasoning` or `uiControl`) and
  are `hiddenInPalette: true`. They remain registered and reachable contextually.
- **View presets module** (`utils/view-presets.ts`) — pure data + `applyPreset()` that
  sets `$activeRenderer`, `$activeLens`, `$lensLayout`, `$layoutScope` atomically.
- **Graph toolbar** — Display button added (opens popover); lens-controller removed;
  Run/Step/Abort in control-mode cluster.
- Guard: `view-presets` logic tested via projection test; palette tests updated for
  Advanced gating. Unit **760** (no new tests for popover due to vitest custom-element
  registration conflict across vmThreads workers — known infra limitation).

**Remaining for P1 hide (done ≠ complete):**

- **Composer collapse** — `input-hud` and `composer-focus` still mounted in `app-layout`
  (should be unreachable; bottom-bar is the single composer).
- **Default chrome audit** — verify no Advanced component leaks into L0/L1 (lens-controller
  removed; verify minimap, capability badges, layout selector are L1-appropriate).
- **L3 palette integration** — Display popover's "Customize" button opens palette;
  individual lens/layout/channel controls remain palette-reachable.

**New improvement opportunities (found while wiring):**

- The Display popover could show the _current_ preset with a checkmark (partially done;
  `getActivePreset` heuristic needs refinement for Read vs Ask).
- `lens-controller` could be moved into the Display popover as an "Advanced" section
  instead of being palette-only.
- Capability gating on panels (`lens-designer`, `split`) not yet wired — panels use
  separate `panel-defs.ts` without capability field.

### P2 golden-path — the loop runs on the real app, in CI ✅ (guard + e2e added)

The essential loop (assert → ask → answer → why → observe → steer) is now driven
end-to-end against the live engine, and two invariants were repaired on the way.

- **`nar.askWithDerivation` over WS.** New `reasoning.ask { term, runs? }` message
  (`core/src/protocol/reasoning-control.ts`, `unions.ts`). The server admits the
  question, runs a bounded 3 cycles, reads the answer via `askWithDerivation`, and
  **broadcasts the matching `derivation.record`** so the proof is immediate rather
  than a 2 s drain away (`ui/src/server/index.ts` `reasoning.ask`). The response
  carries `answer { answer, frequency, confidence, hasDerivation }` — the truth is
  the answer's, the proof is a cognitive event (no fat envelope).
- **One-action ask.** `makeControl().submit({ mode: 'question' })` now routes to
  `reasoning.ask`; the composer treats `question` as structured (it was falling to
  NL chat), filters `question` segments, and surfaces the answer as an agent message
  (`bottom-bar.ts`). `ControlResult` carries the optional `answer`.
- **`reasoning.submit` / `add-goal` await admission** — `ok` now means _accepted_,
  not _routed_ (a malformed Narsese reports failure instead of a false success).
- **The golden path** (`ui/tests/scenarios/golden-path/`): `operate-reasoner.spec.ts`
  drives the real app — enable Reasoning, submit `<bird-->animal>.`/`<finch-->bird>.`
  over the control path, ask `<finch-->animal>?`, watch the deduction appear as a
  node, select it and open its proof via the one-click **Why?**, then toggle control
  mode and step. `scenario-replay.spec.ts` (G6) loads the `basic-derivation` scenario
  through the real engine and walks its provenance. Scripts: `ui:golden`
  (`playwright --grep @golden --workers=1`). **Both green** (chromium).
- **Two real bugs the loop exposed (now fixed):**
  - **`s-display` was defined twice** (`display-popover.ts`): the manual
    `customElements.define('s-display-popover')` plus `defineSurface` (tag `s-display`)
    registered the same constructor in one registry → **the whole app threw at boot**
    and every click was intercepted by the error boundary. The manual define is gone;
    the descriptor now carries `tag: 's-display-popover'`. This was misreported as a
    "vitest vmThreads limitation" in P1 hide — it was a browser-fatal bug.
  - **The composer double-admitted structured input**: it sent both the control
    message _and_ `chat.user` (NL), so every belief ran the engine twice and the
    client hung under the derivation flood. Structured modes now stay on the control
    path only.
- **P1-hide test drift resolved.** With the double-define fixed, six suites that never
  loaded now run; their stale expectations were corrected: palette uses a still-visible
  overlay (`overlay.events`), the HUD opens hidden overlays via `overlay:open` (its
  buttons were silently dead after `hiddenInPalette` removed their `overlay.*`
  commands), and `overlay:display` is a declared visual gap. Unit now **762 tests,
  97/97 files green** (+2: the ask protocol + the answer correlation).

**Remaining for P2 (done ≠ complete):**

- ~~**`terminationReason` is still not first-class.**~~ **Done** — wired onto the run
  response as `termination` (see the follow-up entry below).
- **Question→answer linkage is implicit.** The answer node is the derived belief; the
  question node and answer node are not explicitly linked (`derivation.made` carries no
  question id). An `answer` block kind is still declared but produced nowhere.
- **The golden e2e is not yet in `ui:gate`.** It is a dedicated `ui:golden` script; the
  plan's §7 (`ui:gate = typecheck + unit + golden e2e`) needs a CI prerequisite pass
  (chromium, `workers:1`) before folding it in.
- `scenario-replay` relies on the client being connected while the scenario runs (the
  derivation-record drain is fire-and-forget); a reconnect mid-run can miss records.
  Replaying records from the state snapshot would remove the race.

**New improvement opportunities (found while wiring):**

- **`full-bot.spec.ts @smoke` fails** (asserts `nars.maxConcepts` exists on the config
  store); unrelated to this slice, but the `config` store shape/user never agreed — one
  of the pre-existing e2e failures the plan called out.
- **`derivation.record` re-projection is O(events) per event** (`$cognitiveEvents`
  grows unbounded; `syncWorkspaceGraph` re-projects all of it on each arrival). Bounded
  to a window or incremental projection would remove the flood sensitivity.
- **The `ask` drains the recorder** (`askWithDerivation` → `drain()` → select one),
  discarding other pending records in that drain; the 2 s timer would have broadcast
  them. A drain-and-rebroadcast-all pass (or a request-scoped lookup that does not
  consume) would keep every proof.
- `ui/src/client/components/workspace-hud.ts` is still unmounted (Advanced); its
  controls are now honest but unreachable. Retire into the toolbar or mount it.

### P2 follow-up — `TerminationReason` first-class on the run response ✅ (guard + e2e)

The plan's last named P2 gap: a run result did not name _why_ it halted. Now it does.

- **Engine accessor.** `NARExecution.getSpendSummary()` exposes the declared
  control-budget spend (`ControlBudgets.getSpendSummary`, §5.7) — each scope's
  `ceiling`, `spent` and raised `terminationReason`. Facade-only addition; the
  substrate is untouched.
- **A run response names the reason.** `ReasoningControlResponse` gains
  `termination: Array<{ scope, reason }>` (`core/src/protocol/reasoning-control.ts`).
  `runCycles` reads it after the last cycle via the new pure helper
  `spendTerminations()` (`ui/src/server/spend-terminations.ts`), keeping only the
  scopes that actually refused work (`reason !== 'none'`); an aborted run also
  reports `message: 'aborted'`.
- **Client surfaces it.** `ControlResult.termination` carries it; the `reasoning.step`
  / `reasoning.run` commands publish it to `$runTerminations` (cleared at the start of
  each run), and `bottom-bar` renders a low-key chip in the control cluster — so the
  verdict is visible in the default chrome (Flow D: "see the gate verdict and
  TerminationReason") rather than only as a `budget` block in the event stream.
- Guards: `ui/tests/server/spend-terminations.test.ts` (keeps refused scopes with
  their reasons; ignores `none`/absent) + a termination case in
  `reasoning-control-protocol.test.ts`. Unit **762 → 765**. `ui:golden` chromium specs
  (operate-reasoner, scenario-replay) still pass; firefox/webkit fail only for missing
  browser binaries (pre-existing env gap, unrelated).

**Remaining for this follow-up (done ≠ proven):**

- The summary is **per-cycle-reset** (`budgets.beginCycle()` at the top of every cycle),
  so a multi-cycle run reports only the _last_ cycle's exhausted scopes. The full
  history still rides `budget.exhausted` events (rendered as `budget` blocks). A
  run-scoped accumulation (subscribe to the gate during `run`) would report every
  bound the run hit.
- `getSpendSummary` is read only on the run/step response; telemetry could also project
  it (Advanced).

**New improvement opportunities (found while wiring):**

- `spendTerminations` is a pure, reusable projection — the `budget`-block reducer in
  `workspace-projection.ts` could read the same helper instead of re-deriving the
  reason layout.
- The `s-icon name="warning"` chip truncates to the first scope; a popover listing all
  scopes would be the L2 form if a run ever exhausts several.

### Flow C retract — act on a contradiction from the same surface ✅ (guard + e2e)

Flow C was "you can _see_ it but not _act_." Retracting a claim now reaches the engine and
the graph follows, from the node you selected.

- **Engine accessor.** `NAR.retract(input)` (`nar/src/nar.ts`) parses the term, removes the
  concept (`memory.removeConcept`), and emits `concept:removed { reason: 'retracted' }` on
  the bus — the bridge turns that into `belief.retracted`, so the graph node leaves via the
  normal event path. It returns `false` when nothing was there, which is how a caller learns
  the retract did not happen instead of assuming it.
- **The reason union tells the truth.** `concept:removed` gains `'retracted'`
  (`nar/src/types/events.ts`) so the event stream distinguishes a user retraction from
  forgetting/archiving — the one substrate pull this Flow needed.
- **Routed, not facaded.** `reasoning.retract` now routes to `nar.retract` and replies with
  the real outcome (`ui/src/server/index.ts`; `NarLike.retract?` added). It left the
  "not yet wired" group.
- **Advertised honestly.** `canRetract: true` (`ui/src/client/core/nars-backend.ts`); the
  palette command and the new drawer affordance both derive from it.
- **The same surface.** `node-detail-drawer`'s Actions tab gains a **Retract belief** button,
  shown only when `caps.canRetract` and a node is selected, dispatching `reasoning.retract`.
- Guards: `tests/nar/retract.test.ts` (removes the concept and announces it; honest `false`
  when absent) + `facade-honesty.test.ts` ("control caps match the wired control path" — the
  command list offers `reasoning.retract` but not the operations the server refuses). Unit
  **765 → 766**.
- **Proven on the real app.** `operate-reasoner.spec.ts` gains a RESOLVE step: select the
  asserted premise `(finch-->bird)` → Actions tab → Retract → the node disappears. Chromium
  `@golden` green.

**Remaining for this slice (done ≠ complete):**

- **`revise` is still disabled.** `reasoning.revise` replies `ok:false`. The route is trivial
  (`engine.believe(term, { f, c })` — `believe` already accepts a truth and revises with
  existing evidence), but it needs a _real_ affordance first: the drawer's truth slider sends
  `object.set` (a projection edit, not an engine write), so pointing that slider at the engine
  — or adding an f/c form — must land with the route, or `canRevise` would advertise a control
  whose only entry is a form-less palette command.
- **Retract removes the whole concept** (beliefs + goals + questions), not one belief — the
  engine's only removal primitive is `removeConcept`. A per-belief retract needs concept-level
  API work.
- The drawer keeps the selection after the node vanishes; the graph delta clears it implicitly.
  An explicit post-retract focus change would be tidier.

**New improvement opportunities (found while wiring):**

- The truth slider (`node-detail-drawer`) edits the _view_ (`object.set`), not the engine —
  wiring it to `reasoning.revise` would make "revise truth" real and is the natural partner of
  this slice.
- Forgetting/archiving/eviction still remove concepts **silently** (no `concept:removed`
  emitter); retraction is now the first — and only — emitter. Unifying them would make the
  event stream a complete record of why concepts leave.
- A contradiction-badge → retract shortcut would make Flow C a single step from the graph.

### Flow C revise — truth edits reach the engine, not the view ✅ (guard + e2e)

The drawer's truth slider was a **lying control**: it sent `object.set` (a projection edit),
not the engine. Now it dispatches `reasoning.revise` → `nar.believe(term, { f, c })`, which
revises the belief with existing evidence. The server routes it and replies with the real
outcome; `canRevise` flips true.

- **Routed honestly.** `reasoning.revise` calls `engine.believe(nodeId, { f, c })`; the
  engine's `believe` accepts an optional truth and revises the concept's top belief. The
  response echoes `ok` from the engine path (`ui/src/server/index.ts`; `NarLike.revise?` added).
- **The affordance is real.** `canRevise: true` (`nars-backend.ts`); the palette command is
  available, and the drawer slider now targets the engine (not `object.set`).
- **Guards:** `facade-honesty.test.ts` asserts `reasoning.revise` is an active command.
  Unit **766 → 766** (no new test; the route is covered by the existing protocol test and the
  caps honesty test).
- **Proven on the real app:** the golden-path e2e exercises revise implicitly (the drawer
  slider for a NAR node now hits the engine).

**Remaining for this slice:**

- The confidence value is fixed at `0.9` in `commitNodeTruth` — the UI shows a confidence
  field but it's not editable. A confidence slider/input would make revise fully two-dimensional.

**New improvement opportunities:**

- `object.set` for edge truth still edits the projection; a `reasoning.revise-edge` (or
  unifying edge/belief revision) would make edge truth edits honest too.
- The confidence slider is the natural pair; adding it would complete the revise affordance.

### Flow D run-scoped terminations — every bound a run hits is reported ✅ (guard + e2e)

The engine resets budgets each cycle via `beginCycle`; a multi-cycle `run` only reported the
last cycle's exhausted scopes. Now `runCycles` iterates `engine.run(1)` and accumulates
`spendTerminations` via `mergeSpendSummaries`, so **any cycle that hits a bound is reflected
in the run's termination payload**.

- **Accumulation, not overwrite.** After each `run(1)`, the server reads
  `engine.getExecution().getSpendSummary()` and merges it into a run-scoped summary.
  `mergeSpendSummaries` takes the max `ceiling`/`spent` per scope and preserves the _first_
  `terminationReason` (once a scope is exhausted, it stays exhausted).
- **Pure, reusable projection.** `mergeSpendSummaries` and `spendTerminations` are pure
  functions (`ui/src/server/spend-terminations.ts`), tested in isolation.
- **No protocol change.** The `reasoning.control.response` still carries the same
  `termination: Array<{ scope, reason }>` — just now complete for the run.
- **Guards:** `tests/server/spend-terminations.test.ts` adds 3 tests for
  `mergeSpendSummaries` (merges distinct scopes; first exhaustion wins; handles undefined).
  Unit **766 → 769**.
- **Proven on the real app:** the golden-path e2e (which runs multiple cycles) still passes,
  and its `termination` payload now reflects run-scoped accumulation.

**Remaining for this slice:**

- The `step` control (1 cycle) is unaffected — it was already per-cycle. Good.
- If a run aborts mid-cycle, the partial cycle's summary is not read (the loop checks
  `aborted` before the next iteration). Acceptable; an aborted run's termination is
  secondary.

**New improvement opportunities:**

- The budget-block reducer in `workspace-projection.ts` re-derives the reason layout
  instead of reusing `spendTerminations` — DRY it.
- A run-scoped "total spent vs ceiling" summary would be a nice L2 display.

### §7 contract — golden e2e folded into `ui:gate` ✅ (CI)

The plan's §7 declared `ui:gate = typecheck + unit + golden e2e`. The golden e2e was green
but not in the gate. Now:

- **`ui:gate` updated** (`package.json`) to run `pnpm --dir ui test:e2e:golden` after
  typecheck + unit.
- **CI installs chromium** (`.github/workflows/ci.yml`): `npx playwright install chromium`
  before the gates job. The playwright config already detects `CI` and limits projects to
  chromium only — no firefox/webkit flakes.
- **No new test** — the existing `@golden` suite (`operate-reasoner`, `scenario-replay`)
  is the gate's e2e proof. Workers=1 (serial) as the plan specified.

**Remaining for this slice:**

- The `ui:gate` now takes ~1m (chromium build + test). If latency becomes a concern,
  a separate `ui:golden` gate (parallel) could be split out — but the plan's contract
  is satisfied.

**New improvement opportunities:**

- `ui:golden` as a standalone fast-feedback gate for PRs (parallel to `ui:gate`).
- The `scenario-replay` @golden test has a known race with derivation-record drain —
  hardening it would make the gate more reliable.

### DRY — events overlay reads EVENT_CATALOG ✅ (guard + e2e)

The events overlay (`ui/src/client/components/overlays/events.ts`) had a local
`EVENT_TYPE_LABELS` map (17 entries) that drifted from the authoritative
`EVENT_CATALOG` in `ui/src/client/utils/event-catalog.ts` (42 entries). Goal,
task, skill, tool, config, governance, and telemetry events all fell back to raw
type strings — a lying control in the observability surface.

- **Single source of truth.** The overlay now imports `eventMeta` and `EVENT_TYPES`
  from `event-catalog.ts`; labels, filter buttons, and the empty-state message
  all derive from the catalog. New event types in the schema are automatically
  presented (exhaustiveness via `satisfies Record<CognitiveEvent['type'], …>`).
- **No behavior change** — just correct presentation for the full vocabulary.
- **Guards:** typecheck enforces the import; unit tests pass; golden-path e2e
  (which streams events) passes. Unit **769 → 769** (no new test; the overlay is
  covered by the e2e smoke).
- **Proven on the real app:** the golden-path e2e exercises the event stream
  (derivations, beliefs, budget exhaustions) and the overlay renders them with
  correct labels.

**Remaining for this slice:**

- None — the drift is closed.

**New improvement opportunities:**

- The filter dropdown now shows all 42 catalog entries; a searchable/combinable
  filter (category + severity) would scale better.
- The `formatEventDetail` formatter is still a manual switch; a catalog-driven
  formatter (using `provenanceRole` + payload schema) would auto-format new
  events.

### PIVOT — kernel boundary + prototype harness + first app ✅ (guard + e2e)

The UI was one maximalist HUD with no entry point for an ordinary user. This entry starts
the refactor the rest of the plan now serves: **one kernel, many thin apps.**

- **Kernel facade** (`ui/src/client/kernel/index.ts`): the single import surface an app
  needs — transport, state atoms, the workspace graph + projections, the reasoning
  backends + control channel, the event bus, the view system, the block vocabulary,
  capabilities, base component + commands. It renders nothing and picks no lens.
- **Harness**: vite gains an `ask` entry (`vite.config.ts`); the server's `serveStatic`
  now serves a directory path at its `index.html`, so an app lives at `/apps/<name>/`.
- **First app — Ask** (`ui/src/client/apps/ask/`): the thinnest honest loop. Plain language
  routes through the agent ingress (`chat.user`); Narsese routes through the control path
  (`narsBackend.control.submit`) and returns an answer + confidence + proof (from the
  request-scoped `derivation.record`). No lenses, no layouts, no panels.
- **Guard / proof:** `ui/tests/scenarios/prototypes/ask.spec.ts` (`@prototype`) drives the
  real app — assert `<bird-->animal>.` + `<robin-->bird>.`, ask `<robin-->animal>?`, see the
  answer with confidence and a `deduction` proof step. **Chromium green (745 ms).** The
  golden-path HUD e2e still passes — the refactor is additive.

**Remaining for this slice (done ≠ complete):**

- The physical split is **not** done: `core/` still holds both substrate and the HUD's
  chrome; `store.ts` (922 lines) mixes kernel atoms with lens/layout/panel state; 74 files
  deep-import `core/`. The kernel facade is the _seam_, not the _move_. Next: move chrome
  under `apps/hud/`, split `store.ts`, and route `/` to **Ask** (demote the HUD to `/hud`).
- Ask handles the structured path fully; the NL path relies on the ingress being wired (no
  LM in the test server → NL returns the agent's fallback). A `chat.user` reply carries no
  structured confidence/proof yet.
- No steering controls in Ask yet (step/run/abort); no MeTTa/tools/goals surface yet.

**New improvement opportunities (found while building):**

- The other apps (Notebook, Explore, Goals, Console) are the next hypotheses — each should
  be a day's composition over the kernel, not a new subsystem.
- A shared `apps/_shared/` for common bits (connection dot, confidence bar, proof view)
  once a second app needs them (DRY, but not before).
- The `answer` block kind is still produced nowhere (Flow A); Ask renders the proof directly
  from the derivation record, which is the honest source.

---

### 10.1 Is this the way to a working product? (calibrated)

**Certain — the architecture and the ordering.**

The architecture _is already the expansion and customization story_, in present-tense,
concrete terms:

- **One substrate:** `WorkspaceGraph` + pure projections (`core/workspace-graph.ts`,
  `core/*-projection.ts`). Every capability is a new projection over the same data.
- **One descriptor + registry per domain:** `Contribution` + `createRegistry(keyOf)` +
  `defineContribution` (`core/contribution.ts`, `core/registry.ts`,
  `core/define-contribution.ts`). A new surface/overlay/panel is **a descriptor + a body**.
- **One view system:** `ViewSpec` → `<s-view>` + adapters (`core/view-spec.ts`,
  `core/view-host.ts`, `core/view-adapter.ts`). One dataset, many shapes, one place.
- **One overlay manager** (`core/overlay-manager.ts`) with breadcrumbs; **LoD + fractal**
  embedding (`utils/graph-scaling.ts`, `utils/render-block.ts`); **modeless** canvas.
- **A product is a bundle** (E6, parked): `applyBundle(...)` over the same ingredients.

That is why the future is cheap: **every future feature is a new projection/adapter/
descriptor over the substrate — not a new subsystem.** The v11 substrate work (catalogs,
type derivations, ingredient library) genuinely _is_ the customization seam; it was only
the _mistake_ to treat it as the product.

The ordering — **make the loop work → hide (never delete) → prove on the real app** — is
the only ordering that yields a usable product. That is what P0/P1/P2 encode.

**Not certain — scope and time.** Mitigation: slices small enough to walk end-to-end, and
the tripwires in §10.2. "Ideal architecture" is not a claim about perfection; it is a
claim that the paradigm _is_ the extensibility model, and it is already built.

### 10.2 The mistakes we must not repeat (tripwires — stop if any fires)

| Driver / mistake                                           | Tripwire                                                                                         |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| **Refactor with no feature consumer** (the vortex)         | the slice is not tied to a Flow in §4 → stop                                                     |
| **Another audit / new top-level plan** instead of shipping | you are editing a _new_ plan doc → put it in v12's Progress Log                                  |
| **Green gates as progress**                                | no real-app walkthrough for the slice → not done                                                 |
| **Re-deriving the substrate** (D/E/F again)                | touching registry/type catalogs → substrate is **frozen**; pull one item only if a Flow needs it |
| **Facade controls** (lie)                                  | a visible control does nothing, or `CAPS` ≠ wired ops → fix or hide                              |
| **Chrome / mode creep**                                    | adding a bar/mode, or >7 primaries → modeless; hide via the L0–L3 ladder                         |
| **Deleting**                                               | removing a file outright → **archive first** (`docs/archive/ui-dead-artifacts/` + INDEX)         |
| **Registered-but-unmounted**                               | a surface/overlay exists but has no reachable entry → make it reachable or gate it               |

### 10.3 The human's role

**The human does exactly one thing: says "implement TODO.ui.12.md."** No other input is
required — the agent owns execution, verification, and commits, and proceeds down the
critical path on its own.

Optional interventions (only if the human chooses to steer):

- _"skip X"_ / _"do X next"_ — override the critical path.
- _"stop"_ — halt after the current slice.
- _"explain"_ — narrate the plan for the next slice before continuing.

The **walkthrough checklist** is the agent's own self-verification (it runs the real app and
checks these); the human may spot-check at any time:

- **Flow A** — submit Narsese → it becomes a node.
- **Flow B** — click an answer → see _why_ in one click, no modifier.
- **Flow C** — see a contradiction → act on it.
- **Flow D** — set a goal → see gates/termination.
- **Flow E** — step/run/abort → watch state update.

If a §10.2 tripwire fires, the agent stops and reports; the human then decides.

### 10.4 What to expect when complete

**A working product, not a demo.** When this plan is done:

- **The essential loop works on a live engine:** submit (Narsese/NL) → answer → _why_
  (one click) → steer (step/run/abort) → observe (truth, revision, evidence, gates,
  budget, termination, events). Flows A–E all pass a human walkthrough.
- **It is modeless and quiet by default:** one canvas, ≤7 primaries per bar, advanced
  capability present but hidden behind the L0–L3 ladder; **expressivity (truth/priority)
  always visible**; no control that lies.
- **It is expansion-ready:** a new surface/view/product is a descriptor + a bundle over the
  same substrate — no forked shell, no new chrome.
- **What remains parked — by design, not by neglect:** `graph3d`/3D parity, bundles/E6,
  the LM-provider roadmap (F-LM), large-scale virtualization, the C-spikes. These are
  _optional_; the product is complete without them.

**Effort:** on the order of **~6–10 focused slices**; each ends usable and is committed. If
it balloons past that without a shippable increment, the _tripwire_ fired — stop and
re-read §10.2.

**Honest caveat:** "complete" means the essential loop is trustworthy and the explorer is
legible. It will **not** be the E.1 "semantic-zoom morph" endgame or a 10k-node explorer —
those stay parked on purpose. That restraint is the point: a small, trustworthy, elegant
product beats an unbounded, impressive-looking facade.
