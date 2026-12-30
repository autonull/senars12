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
- [ ] **Amend `AGENTS.ui.md` §2**: replace neutral-chrome doctrine with *encoding-saturated
      color* — hue is identity for surface-kinds/lenses/status and carries quantity in
      data; one-meaning-per-color, redundant encoding (never color alone), and contrast
      gates remain hard rules. Add the honesty rules: no unearned badges, unknown ≠ false
      (hollow ◌ state required wherever truth is shown), uncalibrated systems self-label.
      (Doctrine first, code second.)
- [ ] **Token v2** (`design-tokens.json`): per-surface-kind accent hues (graph/notebook/
      knowledge/console/config), full truth/lens/status scales, light+dark parity.
      Contrast-checked by test (existing design suite + new token contrast gate).
- [ ] **Glyph registry as data** (one table, tested): kind → emoji + hue + label —
      🐦 belief, 🎯 goal, ❓ question, ⚡ contradiction, 🧮 derivation, 🤖 LM proposal,
      📥 perception, 👤 human, 👥 peer, 🕘 history, ✅ verified, 🔍 inspect, ✍️ compose,
      🎛️ configure, 📚 knowledge, 🖥️ console/op, 🧪 test, 🗂️ memory, 💾 checkpoint,
      🧠 drives/status, 💰 budget. Every surface consumes the registry; no ad-hoc emoji.
- [ ] **Typography cleanup (no display face)**: classic stack refinement — weight/size
      hierarchy tokens, tabular numerals for truth/counters, mono reserved for Narsese +
      values, sentence-case labels. Wordmark becomes plain text (or glyph+text); the
      canvas is the brand.
- [ ] Apply glyphs to the *already-built* surfaces: preset switcher, palette results,
      notebook block gutter, knowledge queue, status dots → glyph+color badges.
- Verify: `test:design` + new `glyph-registry`/`token-contrast` tests; baselines for
  affected cells regenerated (absolute paths, mtime-checked — TODO33 lesson).

### P1 — Mission Control: the new default screen
- [ ] New default preset `workspace-mission-control` at `/`: full-bleed scoped graph,
      floating composer (bottom-center, expands on focus into formalization candidates
      with ambiguity flags — the admission moment, center-stage), top status rail
      (connection, cycles, budget gauges, ⚡ count, pane count), left glyph rail
      (🐦 🎯 ⚡ ❓ 🕘 👤 …jump-to-kind/lens), right inspector drawer, bottom timeline scrubber.
- [ ] Status rail is one component over live atoms: `$connectionState`, cycle count,
      budget spend per dimension (`BUDGET_RESOURCES`), contradiction count, LM spend.
      Existing `s-work-status`/`s-outcome-markers` fold into it — no second status path.
- [ ] Timeline scrubber surface: event-log-backed (cycle index), drives focus + graph
      time-travel via existing replay/checkpoint machinery; play/pause/step.
- [ ] Shell migration: `/` defaults to mission control; old `workspace` preset remains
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
- [ ] Group presets by job in the switcher + palette, glyph-first:
      🚀 **Operate** (mission control) · 📖 **Read/Write** (notebook+composer+knowledge) ·
      🕸️ **Explore** (single graph / twin graph / graph-3d) · 🔬 **Inspect** (instrument,
      debug, authoring) · 🎛️ **Configure** (customize). Every current preset reachable
      in ≤2 gestures; switcher shows purpose groups, not a flat 10-item list.
- [ ] Per-purpose empty states that teach the job (one primary action, glyph-led).
- [ ] Shareable purpose URLs (`?preset=…` unchanged) + copy-link preserving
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
**Next session starts here:** P0 — amend `AGENTS.ui.md` §2 (encoding-saturated color +
honesty rules), ship token v2 + the glyph registry with contrast tests, and glyph-tag the
existing surfaces. Everything else builds on the registry; no phase jumps ahead of it.
Judge every later addition by the north-star test: *does it help someone tell what is
true, how well it is known, and why — or is it theater?*
