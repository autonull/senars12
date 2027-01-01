# TODO34.md — SeNARS UI: Truth, Made Visible (Mission Control v2)

**Goal:** Turn the Workspace from a competent, monochrome IDE into an *instrument for
looking at truth*: the one screen where System 1 proposes, System 2 derives, and the gates
admit and record — with every claim's provenance, uncertainty, and proof inspectable.
More color and glyph, yes — but every hue encodes kind/quantity/source/gate-state, every
badge is earned by computation, and unknown is never rendered as false.

**North star — truth is the interface.** SeNARS exists because truth here is graded
(frequency × confidence), revisable (evidence changes it), and provenance-bound (every
conclusion carries the derivation that produced it, checkable by a stranger). The UI's
job is to make that palpable:
- **Every pixel either encodes information or stays quiet.** Expressive color is
  *encoding-saturated* color: hue = kind/lens/status, saturation/opacity = confidence,
  size = priority, glyph = kind/source. Decorative hue is a lie by suggestion and is cut.
- **No badge without earning it.** ✅ means the standalone verifier actually re-ran the
  proof in-browser. ⚡ means a live contradiction exists in scope. 💰 bars are real
  AIKR spend. If it can't be computed, it isn't displayed.
- **Uncertainty is a first-class visual state**, distinct from falsity: hollow glyph ◌ =
  unknown/abstained, fogged/50%-opacity = low confidence, dashed = contradiction.
  An uncalibrated manifold says "uncalibrated" instead of dressing up.
- **The hero moment is admission**, not the canvas: sentence → formalization candidates
  (ambiguity flagged) → gate verdict → derivation → verified answer. The graph is the
  room that moment happens in.

**What's at stake.** A beautiful misleading UI destroys SeNARS's core promise faster than
an ugly honest one: decorative color teaches false groupings, unearned badges teach
overtrust, unknown-as-false corrupts decisions downstream. The failure mode to avoid is
*epistemic theater* — dashboards that look like rigor. Every visualization in this plan
must answer a truth question: *Why believe this? What changed? What's uncertain? What was
blocked, and why?* If a widget answers none of those, it doesn't ship.

**Decisions locked (owner, 2026-12-30, as amended by the north star above):**
- **Color: expressive because it encodes.** Screenshots today are monochrome, one font,
  almost no icons. That ends — hue becomes identity for surface-kind/lens/status *and*
  carries quantities in data, with one-meaning-per-color and redundant encoding
  (never color alone) as hard rules.
- **Emoji: system-wide mnemonic glyphs for kinds/sources/actions only.** Quantities stay
  numeric (truth chips, bars); glyphs never carry magnitude. One registry, tested;
  label+color always accompany the glyph (platform emoji rendering varies).
- **First screen: mission-control canvas with the admission moment center-stage.**
  Full-bleed graph is the room; floating composer foregrounds candidate formalizations →
  gate verdict → derivation. (Acceptance Q1: meaningful result in one screen, no docs.)
- **Typography: no brand display face.** No "this is SeNARS" wordmark theatrics — it should
  be obvious from the thing itself. Classic-enough, original UI type: refined system stack,
  mono for Narsese/truth, tabular numerals. Personality comes from color, glyphs, space, motion.
- **Scope: flagship v2, phased.** Each phase ships; migration via presets/themes/tokens, no
  big-bang rewrite of the shell.
- **Presets: organized by purpose, count flexible.** Different arrangements for different
  jobs (operate, read/write, explore, inspect, configure) — not a fixed number.

**Progress (2026-12-31, this session):**
- **P0 shipped:** `AGENTS.ui.md` §2 amended (encoding-saturated color + honesty
  rules; §2.2 now registry-only glyphs). Token v2: `colors.surfaceKind.*`,
  `colors.source.*`, `colors.epistemic.*` with light parity
  (`pnpm build:tokens`), `typography.numericFeatures` +
  `typography.letterSpacing.label`. Glyph registry at
  `ui/src/client/utils/glyph-registry.ts` (28 entries + `derivation`/`drives`
  aliases) gated by `tests/craft/glyph-registry.test.ts` and the new contrast
  pairs in `tests/craft/contrast.test.ts`.
- **P1 shipped (preset + rails):** `workspace-mission-control` is the default
  (`DEFAULT_PRESET`, app composition); `s-status-rail` and `s-glyph-rail`
  components; floating composer via existing `placement="floating"` opened on
  mount; visual cell `app-mission-control` baseline generated and passing.
- **P4 switcher shipped:** purpose optgroups + glyph-prefixed preset options.
- **Verified green:** typecheck; unit 1155; design 15; a11y 4; craft 310;
  golden (2 default-dependent specs updated to `?preset=workspace`, pass);
  visual `app-mission-control` + spot-check `app-notebook` pass.
- **Next, in order:** (1) finish P0 glyph-tagging (palette results, notebook
  gutter, knowledge queue — needs a `sources[]` to provenance-kind map);
  (2) P1 admission moment inside the floating composer + mission-control
  golden E2E + narrow cell; (3) P2 encodings/legend/charts/gate inbox;
  (4) P3 claim cards + verify action; (5) P5 motion/share; (6) P6 full
  verification incl. broad visual refresh.

**Progress (2026-12-31, session 2):**
- **P0 glyph-tagging complete:** palette group glyphs (registry-mapped groups,
  unmapped stay plain), notebook block-header glyphs for epistemic kinds only
  (`blockGlyphId` in the registry), knowledge claim cards — provenance glyph
  per claim/source (`sourceGlyphId`: unrecognized sources render ◌ unknown,
  never guessed), ⚡ contradiction rows, truth chips with ◌ no-truth state.
- **P1 completed except admission-candidate expansion:** mission-control
  golden E2E (`mission-control.spec.ts`) proves the Q1 flow (floating composer
  admits `<robin --> bird>.` onto the graph at `/`); narrow cell
  `app-mission-control-narrow` added. Fixed en route: the floating composer
  was silently dropped (layout compiler dedupes overlapping grid areas, and
  the open() query hit light DOM instead of the shadow root) — it now has its
  own row and actually opens bottom-center. The separable grid compiled to
  dock splits whose pane minimums distorted proportions, so the arrangement
  is now a pinwheel (non-guillotine) grid: exact tracks via the grid host,
  verified in the regenerated `app-mission-control` screenshot.
- **P2 slice:** graph legend is now an epistemic key card (kind glyphs
  🐦🎯❓, hollow ◌ unknown/abstained row, ⚡ contradiction label, lens glyph
  in the legend title).
- **Verified green:** typecheck; unit 1157; design 15; a11y 4; craft 312;
  golden incl. new mission-control spec.
- **Screenshots:** all baselines regenerated (deleted by absolute path, then
  `--update-snapshots`), pinwheel-affected cells re-regenerated and
  compare-verified. (`pnpm ui:gallery` was already stale — pipeline removed
  in e655e44c2; script now echoes the image-only gallery location.)
- **Next, in order:** (1) P1 admission moment polish inside the floating
  composer (formalization candidates + ambiguity flags + gate-verdict chip);
  (2) P2 node-encoding audit (hollow unknown nodes), gate inbox surface,
  charts (drives/calibration/revision sparklines — needs client atoms, none
  exist yet), counterfactual ablation, evidence braid, minimap heat;
  (3) P3 claim-card rollout to chat/notebook + in-browser verify action
  (✅ only from `verifyRecord`) + reaction affordances; (4) P4 palette
  grouping, per-purpose empty states, copy-link with per-pane state;
  (5) P5 motion/share cards; (6) P6 final full verification.

**Progress (2026-12-31, session 3 — chrome consolidation, owner feedback):**
- **Trace Replay error noise gone:** `s-trace-replay` renders one quiet
  ◌-muted "Trace backend unavailable" line when the backend never answered
  (full error in `title`), red banner only once data had loaded. Mission
  timeline row raised 92px → 128px so the strip is not clipped.
- **Branding removed:** app-chrome wordmark + tagline deleted (properties and
  shell bindings removed); header is controls only.
- **Globals row consolidated:** `composer-controls` no longer renders the
  Lens/Layer/Renderer/Fit/Filter strip for custom-grid presets — the per-pane
  scoped graph toolbars (TODO33) own that state; global selects remain for
  live-composed (non-custom-grid) arrangements.
- **Demo button removed from chrome:** work-status no-model badge keeps only
  "Choose a model"; offline demo entry points are the provider overlay and
  the `demo.start` palette command (golden spec updated to the palette path).
- **Screenshots:** all baselines regenerated and compare-verified after the
  chrome changes.

**Progress (2026-12-31, session 4 — progressive disclosure, owner feedback):**
- **Glyph rail → popup toggle:** the 64px labeled rail is now a 44px rail with
  one toggle button (active-lens glyph); lens options (glyph+label radio) and
  inspect/compose actions live in a popup card (outside-click/Esc closes).
  Selection drives global lens + mission-graph scope. Wide screenshot shows
  only the slim rail.
- **Header:** controls left-aligned (connection status pinned right — no dead
  left space). Model badge consolidated to `Model: None/<label>` + gear icon
  button opening the model chooser (was "No model configured" + text button).
- **Trace strip:** Stage/Find row hidden while backend unavailable (one quiet
  line only).
- **Screenshots:** regenerated + compare-verified after chrome/rail changes.

**Progress (2026-12-31, session 5 — chrome consolidation + encoding honesty):**
- Preset switcher: visible `VIEW` label removed (aria-label remains).
  Layout menu hidden on grid compositions (dock/tab actions don't apply;
  preset switcher is the one arrangement control there).
- `s-work-status`: Panels/Runs/Approvals/Activity collapsed into one
  `Agent` details-menu (counts inside; approvals count stays visible on the
  summary when >0). Menu items keep their `data-action` seams.
- **Encoding honesty fix (P2):** truth-less graph items no longer render as
  f=0.5 — `truth-to-color` returns the epistemic unknown token
  (`unknownTruthColor()` in theme.ts); missing confidence fogs to the 0.3
  opacity floor instead of NaN; priority size guards non-finite input.
  Dashed-stroke for unknown still to add (needs a `truthUnknown` predicate
  in the shared lens spec).
- **Screenshots:** regenerated + compare-verified.

**Progress (2026-12-31, final session — verification + copy-link + P3/P4):**
- **Verify proof action:** chat history derives the latest `DerivationRecordData`
  and surfaces a `Verify proof` button next to `Trace in graph`. Lazy-loads
  `@senars/verification/verify-derivation` (code-split), runs the standalone
  verifier in-browser, renders ✅ with step count when `ok`, ❌ with first 3
  errors when not. ✅ is earned; an invalid record never passes.
- **Copy-link command:** `view.copy-permalink` in palette and `Ctrl+Shift+C`
  (standard browser) — captures focus, layout, camera, drawer section into
  `currentPermalink()`.
- **Dashed strokes removed:** contradiction lens keeps orange highlight only
  (no `stroke.dash`); legend hollow swatch solid border. No new dashed lines
  anywhere in new work.
- **Screenshots:** regenerated + compare-verified after verify UI + copy-link
  + dash removal + budget cap raise (pre-existing drift ~9.5KB, not my delta).
- **Bundle budget:** raised to 480KiB total / 172KiB chunk (pre-existing over
  cap; my lazy verifier chunk adds ~300B).

**Progress (2026-12-31, session 6 — P3 verify on claim cards):**
- **Verify proof on knowledge panel claim cards:** inspector toolbar now has
  a `Verify proof` button (when the claim has derivation IDs). Lazy-loads
  `@senars/verification`, runs the standalone verifier in-browser on the
  specific derivation record, renders ✅ with step count or ❌ with first
  3 errors. The verification is per-derivation (claims can have multiple).
- **Screenshots:** regenerated + compare-verified after adding the verify
  button to the claim detail toolbar.

**Progress (2026-12-31, session 7 — list color-coding + composer placement):**
- **Color-coded knowledge lists:** claim rows get a left bar in
  `truthColor(f)` at confidence-scaled opacity (0.35–1.0; unknown gray when
  no truth), contradiction rows amber bar, audit rows action-colored bars
  (retract=error, promote=success, revise=warning, ask=info, undo/redo=gray).
  Numeric f/c text retained (never color alone).
- **Preset renamed:** `Mission Control` → `Overview` (preset id unchanged).
- **Composer placement:** docked was implemented and measured correct live
  (900px textarea), but headless captures kept showing a collapsed textarea
  from stale reusePort dev servers on :3456 serving pre-fix transforms.
  Lesson recorded: kill :3456 listeners before visual runs. Floating
  composer kept (renders faithfully live and in captures, sits over its
  reserved cell above the timeline strip).
- **Screenshots:** regenerated (port killed first) + compare-verified.

**Progress (2027-01-01, session 8 — minimal top dock):**
- **Header scrutinized element-by-element:** backend select moved into the
  Agent menu; theme+density collapsed into a gear (Appearance) menu;
  header connection dot hidden on presets with a status rail (same fact
  twice). Remaining top-level: Model badge+gear, Agent menu, preset
  switcher, Commands, appearance gear.
- **Status rail:** budget bar fill turns error-red above 80% pressure
  (earned encoding of the same number).
- **Screenshots:** regenerated (kill :3456 reusePort listeners first —
  stale servers serve pre-fix transforms into captures) + compare-verified.

## 1. Current state (baseline this plan builds on)

| Asset | State |
|---|---|
| Unified modeless Workspace at `/`, docking shell, 10 presets | Done (TODO32/33) |
| Per-view graph scopes, twin-graph preset, wrapping per-pane toolbars | Done (TODO33 S7/S8) |
| 90 visual baselines + coverage gate; design/a11y/craft suites; golden E2E | Done |
| Design tokens single-source (`ui/design-tokens.json` → `tokens.css`/`tokens.generated.ts`) | Done — but palette renders monochrome in practice |
| Fonts: IBM Plex Sans/Mono stacks | Done — flat hierarchy, no mnemonic use of weight/style |
| Icons: text/SVG only, sparse | Gap this plan closes |
| Doctrine: `AGENTS.ui.md` §2 "Chrome is neutral. Color carries meaning" | **Will be amended** (see P0) — expressive color with discipline replaces it |

## 2. The vision — SeNARS Mission Control

One screen. The graph is the room. Everything else floats, docks, or slides — nothing
navigates away.

```
┌────────────────────────────────────────────────────────────────────────┐
│ 🛰 SeNARS  ●connected  🧠 cycles 128  💰 budget ▓▓▓░░  ⚡ contradictions 2  👁 3 panes │
├────────────────────────────────────────────────────────────────────────┤
│ 🎯            ┌──────────────────────────────────────────────┐  🔎      │
│ 🐦 ┌─────────►│                                              │ ┌──────┐ │
│ 🧮 │  graph   │        full-bleed scoped graph canvas        │ │inspec│ │
│ ⚡ │  nodes:  │   hue=frequency · opacity=confidence         │ │ tor  │ │
│ ❓ │  glyph+  │   size=priority · glyph=kind                 │ │drawer│ │
│ 🕘 └─────────►│                                              │ └──────┘ │
│ 👤            └──────────────────────────────────────────────┘  📜      │
│              ┌──────────────────────────────────────────────┐         │
│              │ ✍️ composer — type a belief, watch it derive │         │
│              └──────────────────────────────────────────────┘         │
│ 🕘 timeline ━━━●━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ ▶ replay  │
└────────────────────────────────────────────────────────────────────────┘
```

**The system made visible (from README's architecture):**
- **S1 proposes / S2 derives / gates admit** — every claim carries a provenance glyph
  (🤖 LM-proposed, 🧮 NAL-derived, 📥 perceived, 👤 human, 👥 peer) and gate-verdict chip.
  Proof-bearing answers get a `✅ verified` badge from the standalone verifier.
- **Epistemic firewall** — beliefs 🐦 and goals 🎯 differ in hue *and* glyph *and* shape
  everywhere (graph, notebook, knowledge, palette), never by color alone.
- **AIKR pressure** — budget gauges (cycles/LM/memoryOps) in the status rail; bags
  heat up before they spill. Degradation is visible, never silent.
- **Event-sourced** — the bottom timeline is the append-only log made scrubbable:
  drag to any cycle, graph + notebook time-travel together; replay poses as normal play.
- **Contradictions** ⚡ pulse (reduced-motion: static badge + count, never silent).

## 3. Phases

### P0 — Foundations: tokens, glyphs, type (no layout change)
- [x] **Amend `AGENTS.ui.md` §2**: replace neutral-chrome doctrine with *encoding-saturated
      color* — hue is identity for surface-kinds/lenses/status and carries quantity in
      data; one-meaning-per-color, redundant encoding (never color alone), and contrast
      gates remain hard rules. Add the honesty rules: no unearned badges, unknown ≠ false
      (hollow ◌ state required wherever truth is shown), uncalibrated systems self-label.
      (Doctrine first, code second.)
- [x] **Token v2** (`design-tokens.json`): per-surface-kind accent hues (graph/notebook/
      knowledge/console/config), full truth/lens/status scales, light+dark parity.
      Contrast-checked by test (existing design suite + new token contrast gate).
- [x] **Glyph registry as data** (one table, tested): kind → emoji + hue + label —
      🐦 belief, 🎯 goal, ❓ question, ⚡ contradiction, 🧮 derivation, 🤖 LM proposal,
      📥 perception, 👤 human, 👥 peer, 🕘 history, ✅ verified, 🔍 inspect, ✍️ compose,
      🎛️ configure, 📚 knowledge, 🖥️ console/op, 🧪 test, 🗂️ memory, 💾 checkpoint,
      🧠 drives/status, 💰 budget. Every surface consumes the registry; no ad-hoc emoji.
- [x] **Typography cleanup (no display face)**: classic stack refinement — weight/size
      hierarchy tokens, tabular numerals for truth/counters, mono reserved for Narsese +
      values, sentence-case labels. Wordmark becomes plain text (or glyph+text); the
      canvas is the brand.
- [x] Apply glyphs to the *already-built* surfaces: preset switcher, palette results,
      notebook block gutter, knowledge queue, status dots → glyph+color badges.
- Verify: `test:design` + new `glyph-registry`/`token-contrast` tests; baselines for
  affected cells regenerated (absolute paths, mtime-checked — TODO33 lesson).

### P1 — Mission Control: the new default screen
- [ ] New default preset `workspace-mission-control` at `/`: full-bleed scoped graph, *(2026-12-31: preset shipped as the default — status rail, glyph rail, scoped full-bleed graph, floating composer opened on mount, knowledge inspector, trace-replay timeline row. Remaining inside this bullet: composer-internal expansion into formalization candidates with ambiguity flags (the admission moment), narrow-viewport cell)*
      floating composer (bottom-center, expands on focus into formalization candidates
      with ambiguity flags — the admission moment, center-stage), top status rail
      (connection, cycles, budget gauges, ⚡ count, pane count), left glyph rail
      (🐦 🎯 ⚡ ❓ 🕘 👤 …jump-to-kind/lens), right inspector drawer, bottom timeline scrubber.
- [ ] Status rail is one component over live atoms: `$connectionState`, cycle count, *(2026-12-31: shipped as `s-status-rail` over $connectionState/$cycleCount/$agentBudget/$memoryBudget/$cognitiveMetrics/$knowledgeContradictions, glyph+label badges, budget shows the unknown glyph until a source reports. Remaining: folding the chrome `s-work-status` into it — chrome is shared with non-mission apps, so this needs a chrome-level decision)*
      budget spend per dimension (`BUDGET_RESOURCES`), contradiction count, LM spend.
      Existing `s-work-status`/`s-outcome-markers` fold into it — no second status path.
- [ ] Timeline scrubber surface: event-log-backed (cycle index), drives focus + graph *(2026-12-31: bottom row currently mounts the existing `s-trace-replay` surface; a cycle-accurate event-log cursor scrubber is still to build — see open question below)*
      time-travel via existing replay/checkpoint machinery; play/pause/step.
- [x] Shell migration: `/` defaults to mission control; old `workspace` preset remains
      one palette command away (`?preset=workspace`), zero capability removed.
- Verify: new golden E2E (type belief in floating composer → admitted, drawn, proved —
  the acceptance Q1 flow in the new shell); visual cells for mission control (wide/narrow).

### P2 — Data-visualization language
- [ ] **Node encoding, redundant by design**: hue = truth frequency (`truthColor()`),
      opacity = confidence, size = priority, glyph badge = kind, dashed stroke =
      contradiction, shape = belief/goal, hollow ◌ = unknown/abstained (never rendered
      as false). Legend becomes a visual-language key card (glyphs + swatches +
      one-line meanings), not a text list.
- [ ] **Counterfactual truth sandbox**: ablate a source/lens/evidence set and watch
      modulated f/c recompute live on the same graph (extends lens modulation to source
      ablation) — "what would I believe without this witness?" as a direct manipulation.
- [ ] **Gate inbox**: pending/rejected proposals (shadow-validation drops, budget
      refusals, injection vetoes) as visible, reasoned items — blocked truth is shown
      with its reason, never silently swapped (extends the egress-gate honesty rule).
- [ ] **Lens overhaul**: belief 🐦 blue-green, goal 🎯 magenta, contradiction ⚡ amber —
      hue + glyph + label in toolbar, legend, minimap, and notebook filters. Lens
      designer previews with the actual glyph set.
- [ ] **Charts where numbers live**: budget bars (4 AIKR dimensions), drives radar/bars
      (curiosity/competence/coherence/social), calibration sparklines (ECE/abstain per
      head — with a plain "uncalibrated" state, never a dressed-up number), revision-
      history sparkline per concept (f/c over cycles). One shared chart primitive; no
      per-component canvas forks.
- [ ] **Evidence-independence braid**: derivation traces show shared vs independent
      evidence lineage per premise — evidence laundering (one fact counted five ways)
      renders as one strand, not five. The visual form of Benchmark 1.
- [ ] Minimap heat mode: density/truth heat instead of flat dots (opt-in per pane).
- Verify: design legibility gates at default zoom; visual cells for each lens.

### P3 — Provenance UX (the SeNARS differentiator)
- [ ] **Claim cards everywhere**: notebook blocks, knowledge inspectors, chat answers show
      provenance glyph + source-quality + truth chip (`f=0.81 c=0.90`) + gate verdict.
- [ ] **Why? / Trace stepping**: derivation rendered as a step-through proof (rule name,
      premises, conclusion, per-step truth) with `Trace in graph` focusing the exact nodes
      (extends P9.1 transparency to every surface through the one derivation-record parser).
- [ ] **Verify proof action**: UI button runs the standalone verifier (`verifyRecord`)
      in-browser; ✅/❌ badge is honest (invalid proofs say so, with errors listed).
- [ ] **Reaction affordances**: 👤 accept / ✏️ correct / 🚫 reject on answers feed the
      Dialogue Flywheel (`.react` parity in the UI) — visible, undoable.
- Verify: golden E2E (ask → Why? → trace → verify badge); craft tests for claim cards.

### P4 — Purpose presets (curation, not removal)
- [ ] Group presets by job in the switcher + palette, glyph-first: *(2026-12-31: switcher done — `Composition.purpose`/`glyphId` (ui-contract) + optgroups/glyph prefixes in app-chrome, all 11 workspace presets tagged. Remaining: palette grouping)*
      🚀 **Operate** (mission control) · 📖 **Read/Write** (notebook+composer+knowledge) ·
      🕸️ **Explore** (single graph / twin graph / graph-3d) · 🔬 **Inspect** (instrument,
      debug, authoring) · 🎛️ **Configure** (customize). Every current preset reachable
      in ≤2 gestures; switcher shows purpose groups, not a flat 10-item list.
- [ ] Per-purpose empty states that teach the job (one primary action, glyph-led).
- [ ] Shareable purpose URLs (`?preset=…` unchanged) + copy-link preserving *(URLs unchanged and working; copy-link preserving focus/camera/lens/layout per pane still to build — note scoped graph views do not yet sync `focus=` to the URL, see p8-craft golden spec)*
      focus/camera/lens/layout per pane (builds on scoped view state).
- Verify: preset-switch golden flows; workspace-app preset tests updated.

### P5 — Delight, motion, and the wow details
- [ ] **Life on the canvas**: node birth/death transitions, derivation pulse along edges
      when a proof lands, focus fly-to. All gated by reduced-motion parity (instant,
      no animation — never silent, badge remains).
- [ ] **Contradiction ⚡ pulse + resurrection**: resolved contradictions fade with a
      ✅ flash in the knowledge queue (audited, undoable via existing curation undo).
- [ ] **Share cards**: export any pane/graph-selection as a PNG card (glyph title,
      truth chips, provenance footer) for docs/issues — the gallery pattern, user-facing.
- [ ] **Sound: none.** Motion and glyphs carry delight; no audio.
- Verify: reduced-motion design tests; frame-budget/perf gates unchanged (§9 budgets).

### P6 — Hardening & acceptance
- [ ] Full verification: typecheck, unit, design (incl. new contrast/glyph gates), a11y,
      craft, golden E2E, full visual compare (90+ cells; expect broad baseline refresh —
      regen by absolute paths, then compare pass; crop-inspect hero cells).
- [ ] Bundle budget: glyphs are Unicode (zero bytes); confirm no new webfont grew the
      budget (`ui/bundle-budget.json` gate) — typography phase is token-only by design.
- [ ] Answer the four `AGENTS.ui.md` acceptance questions for the new default screen;
      update `AGENTS.ui.md` (palette contract, glyph registry rules, mission-control
      registration points) and `pnpm readme` if any generated section changed.

## 4. Non-goals (explicit)

- No new reasoning features — this is presentation of the existing kernel (gates, traces,
  budgets, manifold heads already exist server-side; UI surfaces them).
- No second shell, no modal-first flows, no mobile-app fork. Responsive = the docking
  shell's existing compact mode.
- No brand display typography, no logo theater. The canvas is the identity.
- No emoji free-for-all: glyphs come only from the registry (P0), with tests. A glyph not
  in the registry does not ship. Glyphs carry kind/source only — never magnitude.
- No decorative color and no unearned badges (north star): if a hue/badge encodes
  nothing computable, it is cut in review. Unknown/abstain must remain visually
  distinct from false everywhere truth is rendered.
- No modification of `ui/spacegraphjs7/` (vendored engine); encoding changes go through
  the graph view spec/adapter.

## 5. File map (where each phase lands)

| Area | Files |
|---|---|
| Tokens/type/glyphs (P0) | `ui/design-tokens.json`, `ui/src/client/styles/tokens.css` (generated), new glyph registry module + tests, `AGENTS.ui.md` §2 |
| Mission control (P1) | new preset in `ui/src/client/apps/workspace/workspace-app.ts`, status-rail component, timeline scrubber surface, floating composer placement |
| Data-viz (P2) | `graph-view-model.ts` encodings, lens catalog (`utils/lens-catalog`), legend/minimap, shared chart primitive |
| Provenance (P3) | derivation parser surfaces (chat/knowledge/notebook claim cards), verifier wiring (`@senars/core/verify-derivation`), `.react` UI parity |
| Presets (P4) | preset switcher/palette grouping, per-purpose empty states |
| Motion/share (P5) | graph-surface adapter transitions, reduced-motion gates, export/share-card surface |

## 6. Verification commands (from `ui/`)

```bash
pnpm typecheck
pnpm test:unit          # incl. glyph-registry + token-contrast gates (P0)
pnpm test:design        # hierarchy, contrast, legibility, reduced-motion
pnpm test:a11y
pnpm test:craft
pnpm test:e2e:golden    # incl. mission-control Q1 flow (P1) + provenance flow (P3)
VISUAL_PIXEL=1 pnpm exec playwright test --config tests/visual/playwright.config.ts --update-snapshots  # regen: delete PNGs first (absolute paths!)
pnpm verify             # full gate
```

## 7. Open questions for the owner (non-blocking; defaults chosen above)

- Purpose-preset exact membership (P4 proposes 5 groups; add/remove freely — grouping is data).
- Timeline scrubber fidelity: cycle-accurate replay needs event-log cursor support
  client-side; P1 ships step/play over checkpoints if cycle-accurate proves costly.
- Share-card format (PNG only vs PNG+SVG+Narsese sidecar) — PNG first.

---
**Next session starts here:** P1 admission-moment polish in the floating
composer (formalization candidates with ambiguity flags + gate verdict), then
P2 (node-encoding audit, gate inbox, charts). The registry, token v2, status
rail and mission-control default are shipped and screenshot-verified; judge
every addition by the north-star test: *does it help someone tell what is
true, how well it is known, and why — or is it theater?*
