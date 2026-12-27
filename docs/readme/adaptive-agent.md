## Adaptive Agent

SeNARS can run an Iter-class adaptive agent as a native, capability-gated backend beside the NAR engine. The web UI is one unified system: a full-bleed SpaceGraphJS 3D canvas, one docked composer, one top status rail, and one tool drawer (Chat · Knowledge · Agent · Operate) with URL-addressable shared focus; no second runtime, database or provider SDK is required.

### Unified UI craft (P8)

- **Clarity:** symmetric canvas framing and focus-dimming stops with a legible floor; `$focusStack` breadcrumbs, Back/Backspace and a Copy link permalink that restores focus, layout, camera center/zoom and drawer section on reload.
- **Discoverability:** the drawer's searchable capability index (`Index`) and `⌘K` share one intent catalog; resizable drawer with Pin/Pop out behind a More disclosure, plus a mobile sheet with drag/keyboard detents (35/70/92%); modeless section launchers activate from Arrow/Home/End keys, and panel/minimap/telemetry commands recover or expose their surface on demand in every preset.
- **Zero-LM onboarding:** one primary demo action, a contextual 3-step tour (ask → Why? → drawer), and a `senars setup` remedy from provider dead ends.
- **Craft and accessibility:** theme facade ↔ 3D canvas repaint parity, explicit reduced-motion parity, keyboard mirror of canvas nodes/edges, aria-live announcements for runs/approvals/errors, always-visible answer actions and ≥28px targets.
- **Power:** audited curation undo/redo (`⌘Z` / `⌘⇧Z`), bounded audit/activity lists, instanced glyphs above 1000 nodes with a 1000-node frame budget, dense-link `BundledEdge`/`FlowEdge` rendering, kind-grouped clustering on both renderers, and an opt-in live telemetry overlay (off by default).
- **Reasoning transparency (P9.1):** chat answers carry truth chips and the current derivation proof (rule, premises, conclusion, step truth) with **Trace in graph**; Knowledge → **Proofs** browses projected derivation records with Focus goal and Trace. Ask, chat and overlay surfaces share one derivation-record parser.

### Configurable interface shell (P8.6)

The unified layout is composed of light-DOM region components (`s-shell-topbar`, `s-shell-toolbar`, `s-shell-panels`, `s-shell-canvas`, `s-shell-drawer`, `s-shell-composer`) driven by validated `shell*` config fields. Named presets keep the current unified layout as the default and make the earlier workspace/toolbar UX available for comparison:

| Preset | Layout |
| --- | --- |
| `unified` (default) | Full wordmark/status bar, floating HUD, manual minimap, right-hand tool drawer and docked composer |
| `classic` | Original-style toolbar-first chrome with Work · Knowledge · Agent · Operate section launchers, side panel dock, no HUD and no tour |
| `focus` | Compact status bar, no toolbar/minimap/panels, HUD and floating overlay composer |
| `chat` | Conversation-first: tool drawer open on the left at start, compact top bar |
| `canvas` | Full-bleed canvas with hidden top bar, HUD and overlay composer |

Switch live from `⌘K` (`Shell: …`), **Settings → Interface**, or a permalink `#shell=classic`; every field (`shellTopbar`, `shellToolbar`, `shellHud`, `shellMinimap`, `shellDrawerSide`, `shellDrawerOpen`, `shellPanels`, `shellComposer`, `shellTour`, `shellEmptyState`, `shellWorkspaceTabs`) is individually editable and durable across reloads.

### Offline demo and flows

Without credentials, open the UI and choose **Try offline demo** (labeled `Offline demo · scripted`, with **Exit**). It attaches Why? provenance to a scripted answer and links the shared focus into Knowledge. `pnpm demo` serves the agent UI; `pnpm ui:verify` runs the golden flows and gallery.

- **Work:** composer with pending/steer, Why? on answers, runs board, approvals inbox, activity and backend selector (`agent.select`).
- **Knowledge:** review queue (contradictions and claims), claim inspector with audited `ask`/`revise`/`retract`/`promote`, undo and redo, memory editor, context inspector, MeTTa space browse/eval, notebook brief export (Markdown/Mermaid/Narsese) and shareable focus links.
- **Operate:** components (source/diff/capabilities/sandbox test/enable/rollback, `agent.bootstrap` for `send`/`nop`/`shell`), provider resilience (watchdogs, backup, tool choice), checkpoints/replay/state diff, and connections.

### Capability model and configuration

`adaptive.enabled` is off by default; `adaptive.preset` (`conservative | default | autonomous`) and `adaptive.*` fields share one schema in `@senars/config`, `.env.example`, `config.schema` and the settings catalog. Layered precedence is defaults → `senars.config.json` → env → CLI → UI `config.set`. Tools/channels/transformations run in a bounded `node:vm` worker with explicit capabilities (`callTool`, `now`, `readFile`, `writeFile`, `send`, `exec`); `exec` requires an approval verdict. This is capability-scoped isolation, not an OS security boundary.

### Optional exceedance (P7)

`adaptive.learning.enabled`, `adaptive.delegation.enabled`, `adaptive.cognition.enabled` and `adaptive.governance.enabled` are all off by default and independently toggleable via config, `SENARS_ADAPTIVE_*` env vars, or UI `config.set`. When enabled they add capability-gated frames and an **Exceed** tab in the runs panel:

- **Learning:** feedback capture (`learning.feedback`) produces bounded improvement proposals (`learning.proposals`, `learning.decide`); applying a proposal requires an approval verdict.
- **Delegation:** role-based child runs (`researcher | critic | executor`) with depth/child/step limits (`delegation.dispatch`, `delegation.list`), parent `children` links and budget usage on run rows.
- **Cognition:** optional bounded MeTTa evaluation (`cognition.metta.eval`) and deterministic NAL evidence deduction/revision (`cognition.nal.transform`), with separate `mettaTool` and `nalTransformation` switches.
- **Governance:** per-run step/token budgets and audited `budget.allow`/`budget.warn`/`budget.deny` decisions (`governance.budget`, `governance.decisions`); pressure stops the loop non-fatally.
- **Provider spend:** cumulative calls, tokens, latency and backup/failure counts appear in `AgentStatus.spend` and in the provider overlay and settings Provider section.
- **Bounded self-modification (opt-in):** when `adaptive.learning.enabled` and a `ShadowCiRunner` is injected, `selfmod.status`/`selfmod.propose` validate a `.ts` patch inside configured source roots through a shadow worktree + CI (`vitest`, typecheck, lint) and attach diff/verdict to the proposal; `learning.decide` lands it only after a `high`-risk approval and passing CI. The offline golden F3 flow uses a scripted shadow CI runner with the real approval gate.

### Architecture decisions

ADRs 0014–0022 cover the backend port, transpiler, loop/runs, provider resilience, curation/selector, P6 knowledge/replay/bootstrap, stream reconstruction/config precedence, P7 optional exceedance, and provider spend/shadow-CI self-modification. See `docs/iter/substitutions.md` for the upstream divergence register and scenario coverage.
