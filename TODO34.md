# TODO34.md — SeNARS UI: The Truth Instrument (Mission Control v2)

**Thesis (revised after re-think, 2026-12-30):** SeNARS is not a chatbot with a graph
attached. It is a truth machine: every claim carries frequency + confidence, every
conclusion carries a replayable derivation, every mutation passes a gate and lands in an
append-only log. No mainstream UI shows any of that. **The opportunity at stake is to make
truth *visible and tangible* — belief strength you can see move, proofs you can step
through and verify, proposals caught at the gate before they become beliefs.** Color and
glyphs are not decoration here; they are the epistemic semiotics of the system. If a hue
or glyph encodes no truth, it does not ship.

**Decisions locked (owner, 2026-12-30) — kept, reinterpreted through the thesis:**
- **Color: expressive everywhere** — because in SeNARS the *data is everywhere*: every
  node, block, chip, and badge carries truth/provenance/state. Chrome takes the hue of
  the data it presents. Monochrome was the bug; undisciplined color would be the next one.
- **Emoji: system-wide mnemonic glyphs** — a rigorous epistemic alphabet (one glyph per
  kind/source/status), registered as data, screen-reader labelled, tested. Not stickers.
- **First screen: mission-control canvas** — redefined: not a dashboard of gauges, but the
  instrument bench. Graph full-bleed, composer one glance away, timeline as backbone.
- **Typography: no brand display face.** Classic stack, mono Narsese treated as typeset
  mathematics, tabular numerals for truth values. The instrument looks inevitable, not branded.
- **Scope: flagship v2, phased**, each phase shippable on the current shell via
  presets/tokens/registries. No big-bang rewrite.
- **Presets: by purpose** (the jobs below), count flexible.

## 1. What the UI must make obvious (the whole game)

Three verbs. Everything else is progressive disclosure behind them:

1. **✍️ Assert** — say a belief/goal/question; watch it get admitted (or caught at the gate).
2. **❓ Ask** — get an answer *with its truth values and its proof attached*.
3. **🧮 Audit** — step the derivation, verify it independently, scrub its revision history.

If a first-time user can't do these three in one screen, the design failed — no matter how
pretty the gauges are. (This is `AGENTS.ui.md` acceptance Q1, sharpened.)

**The epistemic semiotics (P0's core invention — every visual variable means one thing):**

| Channel | Encodes | Rule |
|---|---|---|
| Hue | Truth frequency (beliefs) / desire (goals) | amber→green truth scale; goals magenta family |
| Opacity/thickness | Confidence | low-confidence claims literally fade; never hidden |
| Size | Priority (attention economy) | important = large, boring = small |
| Glyph badge | Kind + source | 🐦 belief · 🎯 goal · ❓ question · ⚡ contradiction · 🧮 derived · 🤖 LM-proposed · 📥 perceived · 👤 human · 👥 peer |
| Shape | Axis | belief vs goal differ by shape *and* hue *and* glyph — never color alone |
| Dash/pulse | Contradiction / pending-at-gate | ⚡ contested claims pulse (reduced-motion: static badge) |
| Motion | Derivation landing | a proof arriving animates along its edges, once, then rests |

Removed from the channel list on purpose: chrome decoration. A panel's accent hue is the
hue of the *kind of thing it shows* (knowledge = belief hue, goals view = magenta), so
color is always load-bearing.

## 2. Current state (baseline)

| Asset | State |
|---|---|
| Unified modeless Workspace at `/`, docking, 10 presets | Done (TODO32/33) |
| Per-view graph scopes + twin-graph, wrapping toolbars | Done (TODO33) |
| 90 visual baselines + coverage gate; design/a11y/craft; golden E2E | Done |
| Tokens single-source; Plex Sans/Mono stacks | Done — renders monochrome, hierarchy flat |
| `AGENTS.ui.md` §2 neutral-chrome doctrine | Superseded by §7 amendment (P0) |
| Derivation traces, verifier, gates, budgets, manifold heads | Exist server-side (README) — barely surfaced in UI |

## 3. Phases

### P0 — Epistemic semiotics: glyph registry + truth color system
- [ ] **Amend `AGENTS.ui.md` §2**: neutral-chrome is replaced by *expressive color with
      epistemic discipline* — every hue/glyph must trace to a registry entry encoding
      kind/source/truth/status. Contrast gates stay hard rules.
- [ ] **Glyph registry as data** (one module, unit-tested): kind/source/status/action →
      emoji + token hue + sr-label + one-line meaning. Consumed by notebook gutter,
      knowledge, graph legend/badges, palette, status rail, empty states. No ad-hoc emoji.
- [ ] **Token v2**: truth scale, lens hues (belief/goal/contradiction), source hues,
      per-surface-kind accents (hue of what the pane shows); light+dark parity;
      contrast test gate.
- [ ] **Typography**: token-level hierarchy only (weights/sizes/tabular figures);
      Narsese rendered as typeset mono-math (term-kind glyphs inline: `-->` `==>` `&` …).
      No webfont/display face — bundle budget untouched.
- Verify: design suite + new glyph/token-contrast tests + learnability spot-check
  (legend card alone must teach the alphabet).

### P1 — The instrument bench: canvas + composer + timeline (new default)
- [ ] Default preset `workspace-mission-control` at `/`: full-bleed scoped graph,
      floating composer (✍️ Assert / ❓ Ask modes visible, not buried), top status rail
      (connection · cycles · budget · ⚡ count), left glyph rail for kind/lens jumps,
      right inspector drawer, **bottom timeline as backbone** (below).
- [ ] **Timeline = the event log made scrubbable**: cycle cursor over append-only history;
      graph, notebook, and inspector time-travel together; play/step; "now" button.
      This is the feature no chatbot has — it is a headline, not a footer accessory.
      (Cycle-accurate via checkpoint+replay machinery; degrade to checkpoint steps
      honestly if exact cursor proves costly — label which.)
- [ ] Old default preset remains one ⌘K command away; zero capability removed.
- Verify: golden E2E acceptance flow in the new shell (assert → admitted & drawn →
  ask → answered with truth + proof); visual cells wide/narrow.

### P2 — Audit loop: proofs you can step through and verify (the differentiator)
- [ ] **Proof stepper** on every answer/claim: premises → rule (named, e.g. `nal.deduction`)
      → conclusion, per-step truth values, evidence lineage DAG, independence flags
      (evidence-laundering made visible: shared-evidence premises marked, not double-counted).
- [ ] **Verify proof** action: runs the standalone verifier (`verifyRecord`) client-side;
      ✅ verified / ❌ invalid badge with errors listed. Honest or absent — never decorative.
- [ ] **Revision history**: per-concept sparkline of f/c over cycles (from timeline data);
      contradicting evidence shown as a fork, both branches retained (paraconsistency
      made visible — the UI must never silently overwrite).
- [ ] `Trace in graph` focuses exact premise/conclusion nodes in the scoped pane
      (extends P9.1 through the one derivation-record parser on all surfaces).
- Verify: golden E2E (ask → step proof → verify ✅ → scrub timeline → truth moves);
  craft tests for claim/proof cards.

### P3 — The gate made visible: proposals before beliefs
- [ ] **Proposals inbox**: System-1 candidates (🤖 LM formalizations, manifold-scored)
      shown *pending* with per-head scores (ambiguity, injection risk, source quality,
      feasibility), shadow-validation verdicts, and admit/reject — the epistemic firewall
      as an interactive surface, not a log line.
- [ ] **Gate verdict chips** on everything admitted: source-quality ceiling, budget
      charged (which AIKR dimension), termination reason when refused.
- [ ] 👤 reaction affordances (accept/correct/reject) feeding the Dialogue Flywheel —
      the system's self-improvement loop becomes user-steerable, undoable.
- Verify: golden flow (propose → inspect scores → admit → belief appears with provenance).

### P4 — Steered cognition: budgets & drives as instruments
- [ ] AIKR budget gauges (cycles / LM calls / ops / memory per `BUDGET_RESOURCES`) with
      burn-rate sparklines; focus-weight sliders per focus (steer attention live);
      drives display (curiosity/competence/coherence/social) tied to what the system
      will do next ("curious → generating scenarios" as a legible state, not a log).
- [ ] Manifold health card: per-head ECE/abstain/calibration-fitted state for the
      curious; one line for everyone else. (Progressive disclosure is the simplification.)
- Verify: design gates; no new server surface if atoms already exist — else minimal
  read-model additions, called out per-item.

### P5 — Purpose presets & simplification
- [ ] Regroup by job (three verbs + explore + configure):
      🛰️ **Operate** (mission control, default) · 🧮 **Audit** (proofs, timeline,
      proposals, replay) · 📖 **Read/Write** (notebook + composer + knowledge) ·
      🕸️ **Explore** (single/twin/3D graph) · 🎛️ **Configure** (customize).
      Instrument/Debug/Authoring fold into Audit/Configure as palette-launched
      compositions. Switcher shows five glyph groups, not ten flat presets.
- [ ] Every removed-from-switcher arrangement stays reachable in ≤2 gestures (⌘K).
      Simplification = fewer concepts on screen, never less capability.
- Verify: preset-switch golden flows; workspace-app tests updated to the taxonomy.

### P6 — Delight & hardening
- [ ] Motion with meaning only: derivation pulses, contradiction ⚡ resolution flash,
      focus fly-to. Reduced-motion parity tested (static equivalents, never silent).
- [ ] Share cards: export a claim/proof/graph-selection as PNG (glyph header, truth
      chips, provenance footer) — publication-grade output for docs/issues.
- [ ] Full verification: typecheck, unit (incl. glyph/contrast gates), design, a11y,
      craft, golden, full visual compare (expect broad refresh — regen by absolute
      path, compare pass, crop-inspect hero cells). Bundle budget gate (glyphs are
      Unicode; typography is token-only → should not move).
- [ ] `AGENTS.ui.md` updated (palette contract, glyph rules, registration points);
      acceptance questions answered for the new default (§1's three verbs).

## 4. What makes this path right (and what would make it wrong)

- **Right**: the moat is auditability. Every phase spends its budget exposing truth,
  proof, gates, or time — capabilities SeNARS uniquely has. Color/glyphs serve that
  exposure; mission control is redefined as an instrument, not a dashboard.
- **Wrong if**: gauges/proposals sprawl into a second cockpit UI (P4 stays one card +
  rail gauges); emoji drift from the registry (tests fail the build); the timeline
  degrades to decoration (it must actually move the graph).
- **Opportunity cost acknowledged**: P1–P3 are the value; P4–P6 are polish. If time
  forces cuts, cut from the bottom — never from auditability.

## 5. Non-goals

- No new reasoning features; no second shell; no modal-first flows.
- No brand display type, no logo theater, no sound.
- No glyph/color without a registry entry and a meaning.
- No modifications to `ui/spacegraphjs7/`; encoding flows through the view spec/adapter.

## 6. File map

| Phase | Lands in |
|---|---|
| P0 | `ui/design-tokens.json`, glyph registry module + tests, `AGENTS.ui.md` §2, notebook/knowledge/palette glyph pass |
| P1 | new preset in `workspace-app.ts`, status rail, floating composer, timeline scrubber surface |
| P2 | derivation-record parser surfaces, verifier wiring, revision sparklines, trace-in-graph |
| P3 | proposals inbox surface, manifold score read-model, reaction actions |
| P4 | budget/drive/focus read-models + shared chart primitive |
| P5 | preset switcher/palette grouping, empty states |
| P6 | adapter transitions, share-card export, verification |

## 7. Verification (from `ui/`)

```bash
pnpm typecheck && pnpm test:unit && pnpm test:design && pnpm test:a11y && pnpm test:craft
pnpm test:e2e:golden
VISUAL_PIXEL=1 pnpm exec playwright test --config tests/visual/playwright.config.ts --update-snapshots
pnpm verify
```

## 8. Open questions (non-blocking; defaults in plan)

- Timeline fidelity: cycle-accurate cursor vs checkpoint steps (P1 labels honestly).
- Proposal inbox prominence: default-visible card vs rail badge + drawer (default: badge+drawer).
- Share-card formats: PNG first; SVG/Narsese sidecar later if wanted.

---
**Next session starts here:** P0 — doctrine amendment + glyph registry + token v2 with
contrast tests. The registry is the constitution of the visual language; build it first,
build everything on it.
