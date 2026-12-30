# TODO34.md — SeNARS UI: Mission Control (flagship v2)

**Goal:** Turn the Workspace from a competent, monochrome IDE into the ultimate SeNARS
interface: a mission-control canvas where the system's actual ideas — System 1 proposes,
System 2 derives, the gates admit and record — are *visible at a glance*. More color with
meaning, a learnable emoji-glyph mnemonic language, classic typography executed originally,
and radically simpler navigation — with zero capability loss.

**Decisions locked (owner, 2026-12-30):**
- **Color: expressive everywhere.** The current screenshots are mostly monochrome, one font,
  almost no icons. That ends. Hue becomes identity (per surface-kind, per lens, per status)
  while keeping one-meaning-per-color discipline *inside* data encoding.
- **Emoji: system-wide mnemonic glyphs.** One glyph per concept kind / status / action,
  used consistently in notebook, knowledge, graph legend, palette, and empty states — a
  learnable visual language, not decoration.
- **First screen: mission-control canvas.** Full-bleed graph is the room; composer floats;
  status rail on top; typing is one glance away. (Acceptance Q1: meaningful result in one
  screen, no docs.)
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
- [ ] **Amend `AGENTS.ui.md` §2**: replace neutral-chrome doctrine with *expressive color
      with discipline* — hue is identity for surface-kinds/lenses/status and for data;
      one-meaning-per-color and contrast gates remain hard rules. (Doctrine first, code second.)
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
      floating composer (bottom-center, expands on focus), top status rail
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
      contradiction, shape = belief/goal. Legend becomes a visual-language key card
      (glyphs + swatches + one-line meanings), not a text list.
- [ ] **Lens overhaul**: belief 🐦 blue-green, goal 🎯 magenta, contradiction ⚡ amber —
      hue + glyph + label in toolbar, legend, minimap, and notebook filters. Lens
      designer previews with the actual glyph set.
- [ ] **Charts where numbers live**: budget bars (4 AIKR dimensions), drives radar/bars
      (curiosity/competence/coherence/social), calibration sparklines (ECE/abstain per
      head), revision-history sparkline per concept (f/c over cycles). One shared
      chart primitive; no per-component canvas forks.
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
  in the registry does not ship.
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
**Next session starts here:** P0 — amend `AGENTS.ui.md` §2, ship token v2 + the glyph
registry with contrast tests, and glyph-tag the existing surfaces. Everything else builds
on the registry; no phase jumps ahead of it.
