# TODO35.md — SeNARS UI: component-by-component polish (handoff from TODO34)

**Goal:** Continue TODO34's truth-made-visible program one surface at a time:
perfect the top dock (done, see below), then each component — graph toolbar,
knowledge inspector, composer, notebook/chat — with progressive disclosure,
space efficiency, and mnemonic color/glyph encoding. No decorative pixels:
every hue encodes kind/quantity/source/gate-state, every badge is earned by
computation, unknown is never rendered as false. (Full north-star text,
decisions locked, and non-goals live in `TODO34.md` §§0–4 — they still bind.
Notably: **no dashed strokes** (owner veto, 2026-12-31) — encoding uses hue,
opacity, glyph, label, and shape only.)

## 1. Current state (shipped, through commit `ade632e65`)

| Asset | State |
|---|---|
| Default screen `/` = `workspace-mission-control` ("Overview", id unchanged) | Pinwheel grid: status rail (40px), 44px popup glyph rail, full-bleed scoped graph, floating composer over reserved cell (176px row), knowledge inspector (340px, rows 1–2), trace timeline strip (112px) |
| Top dock (app-chrome header) | Minimal: `Model: None/<label> ⚙` · `Agent ▾` menu (Backend select, Panels/Runs/Approvals/Activity inside; approvals count on summary) · preset switcher (purpose optgroups, glyph-prefixed) · `Commands` · appearance gear menu (Theme/Density). Header connection dot hidden on presets with a status rail. No branding, no globals strip on custom grids |
| Status rail (`s-status-rail`) | Connection, cycles, budget (bar; error-red >80% pressure; ◌ unknown until a source reports), contradictions count — over live atoms only |
| Glyph registry + tokens v2 | `utils/glyph-registry.ts` (30 entries incl. `invalid` ❌); `surfaceKind/source/epistemic` token scales; contrast + registry gates in `tests/craft/` |
| Knowledge panel | Provenance glyphs per claim/source (`sourceGlyphId`, unknown fallback), color bars: claims = `truthColor(f)` × confidence opacity, contradictions amber, audit by action; claim detail has **Verify proof** (in-browser standalone verifier, ✅/❌ earned) |
| Chat history | Derivation proof card (`Trace in graph` + `Verify proof`, ✅/❌ with errors) |
| Graph encoding honesty | Truth-less nodes = epistemic unknown gray (never f=0.5); missing confidence → 0.3 opacity floor; contradiction lens = orange only (no dash) |
| Copy link | `view.copy-permalink` palette command (focus/layout/camera/drawer) |
| Visual baselines | 93 cells in `gallery/baselines/chromium/`, regenerated + compare-green at every step (see §3 hygiene lesson!) |

**Golden flows:** mission-control admission (`<robin --> bird>.` → node, floating
composer), adaptive-workspaces demo (via palette `demo.start`), p8-craft
(opens appearance menu to measure targets). `adaptive-exceedance` is
`test.skip` upstream (menu-open steps updated for when it's un-skipped).

## 2. Screen-space audit — wastes ranked (address in this order)

Evidence: `gallery/baselines/chromium/app-mission-control-linux.png` (1440×900)
and the components below. Heights are the *visible* cost at 1440×900.

1. **Graph pane toolbar wraps to two rows (~64px inside the graph pane).**
   Zoom/Fit/Layout/Lens/Layer/Shape/Mode/Aspect/Filter all inline; second row
   (Aspect, Filter) appears whenever the pane narrows. It also *duplicates*
   Lens/Layer state owned by the popup glyph rail and the URL globals.
   → P2: primary controls inline (zoom, fit, layout, lens), the rest behind
   an overflow `⋯` menu; decide one owner per control (pane toolbar vs popup
   rail vs URL) and delete the duplicates.
2. **Timeline strip is 112px to show one quiet line** when the trace backend
   is absent (`◌ Trace backend unavailable…` + Refresh/Seed buttons).
   → P1/P4: collapse to a single-line strip (~32px) while unavailable/empty;
   full controls only once events exist.
3. **Composer reserved cell (176px) is empty black** behind the floating card;
   the card itself (~600×210) covers graph nodes bottom-center. Docked was
   implemented twice and measured correct live (900px textarea, both envs);
   captures were poisoned by stale servers (see §3). → P0: retry docked with
   clean captures; keep floating only if docked capture still collapses.
4. **Knowledge inspector always renders empty sections** (`GATE REFUSALS` →
   "No refused or errored outcomes.", `CONTRADICTIONS` → "No contradiction
   candidates.") — permanent headers + filler lines in a 340px column.
   → P3: hide/collapse empty sections (counts belong on the tab/section
   header when non-zero).
5. **44px glyph rail is mostly empty column** (one toggle button at top).
   Deleting it is geometry-coupled: the pinwheel needs a left region or the
   AST degrades to dock splits (proportions distort — proven). Options:
   keep slim rail; or move toggle+actions into status rail and re-pinwheel
   with a different left occupant. Decide in P2 with before/after shots.
6. **Top chrome = header 44px + status rail 40px (+0px context row).**
   ~84px (~9%). Further squeeze candidates: merge status rail into the
   header row (badges right of Commands) — saves 40px but couples the rail
   to app-chrome and non-mission apps; or accept. Decide in P1, don't churn
   without a screenshot comparison.
7. **Floating composer noise:** `~0/4096 tokens` at zero, nine mode pills.
   → P4: hide token count at 0 (or until composing); evaluate mode pills vs
   current-mode dropdown. Modes are primary interaction — pills likely stay.
8. **Graph whitespace:** at 55% "legible" fit, nodes occupy the left ~40% of
   the canvas in hero shots. This may be the legibility fit policy working
   as designed — verify intent (seed `fit` for `mission-graph`) before
   "fixing"; do not chase fill for its own sake.

Not wastes (checked, keep): header row (4 controls, audited), claims bars +
f/c text (redundant encoding, keep), inspector tabs, status rail badges
(each is a live atom; labels retained per never-color-alone).

## 3. Capture hygiene — READ FIRST (hard-won lesson)

The agent server binds `:3456` with `SO_REUSEPORT`. Surviving servers from
earlier runs keep serving **stale transforms** into visual captures
(baselines froze at old pixels while live DOM measured correct — burned a
full session). Rules, no exceptions:

- Before **every** visual run: `lsof -ti:3456 | xargs -r kill -9; sleep 2`.
- After any "screenshot doesn't match live layout" mystery: delete the
  baseline PNG first (`rm` by absolute path), re-shoot, and check the file
  mtime/md5 actually changed. `maxDiffPixelRatio: 0.01` can also silently
  pass near-identical frames — pixel-scan the PNG (PIL) when in doubt.
- Full regen: delete `gallery/baselines/chromium/*.png` (absolute paths),
  then `--update-snapshots`, then a clean compare pass. Serial, ~9 min each.

## 4. Phases

### P0 — Capture hygiene + docked composer retry
- [ ] Encode §3 in the visual spec itself if cheap (e.g. fail fast when a
      second server answers on :3456), else keep the kill-port ritual in
      the verification commands below.
- [ ] Retry `placement="docked"` for `mission-composer` with a clean port:
      hero shot must show the full-width textarea bar above the timeline.
      If capture still collapses the textarea, keep floating and record why
      in code (current comment already explains).

### P1 — Top dock leftovers (small, decision-gated)
- [ ] Decide status-rail merge (§2.6) with before/after hero shots; merge
      only if the single-row header stays ≤48px and readable at 390px.
- [ ] Remove the now-dead `.context-row` slot wrapper for custom-grid
      presets if it still occupies space anywhere (verify 0px in shots).

### P2 — Graph pane toolbar + rail ownership
- [ ] No-wrap toolbar: inline primary set + overflow `⋯` menu for the rest;
      28px targets preserved (gate: p8-craft + design suite).
- [ ] Single owner per control: Lens/Layer live in exactly one place
      (pane toolbar / popup rail / URL) — delete duplicates, keep others
      as read-only echoes if needed.
- [ ] Decide the 44px rail's fate (§2.5) with geometry proven by screenshot.

### P3 — Knowledge inspector
- [ ] Collapse/hide empty GATE REFUSALS and CONTRADICTIONS sections (§2.4);
      non-zero counts stay visible in section headers.
- [ ] Reaction affordances on claims (👤 accept / ✏️ correct / 🚫 reject
      feeding the Dialogue Flywheel undoable curation — audit already
      records actions; wire only if the flywheel atoms exist client-side).

### P4 — Composer
- [ ] Token count hidden at 0; mode-pill evaluation (§2.7).
- [ ] Admission moment polish: formalization candidates with ambiguity
      flags + gate-verdict chip in the floating/docked composer
      (parser proposal confirm UI already exists — surface confidence and
      alternatives explicitly; verdict from the outcome record, never faked).

### P5 — Remaining TODO34 backlog (unchanged, still valid)
- [ ] P2: gate inbox surface beyond the refusals list; drives/calibration
      charts (need client atoms — none exist yet; do not fabricate);
      counterfactual source ablation; evidence-independence braid;
      minimap heat mode.
- [ ] P3: notebook claim-card verify (same helper as chat/knowledge);
      claim cards in chat answers beyond the derivation card.
- [ ] P4: per-purpose empty states; copy-link preserving per-pane
      focus/camera (helpers exist: `currentPermalink`, `serializeState`).
- [ ] P5: node birth/death + derivation pulse (reduced-motion gated);
      share-card PNG export. Sound: none.
- [ ] P6: final full verification (typecheck/unit/design/a11y/craft/golden/
      visual compare + bundle budget) and `pnpm readme` if generated
      sections changed.

## 5. File map (where each phase lands)

| Area | Files |
|---|---|
| Capture hygiene (P0) | `ui/tests/visual/playwright.config.ts`, `ui/tests/visual/visual.spec.ts` |
| Top dock (P1) | `ui/src/client/apps/shared/app-chrome.ts`, `ui/src/client/components/status-rail.ts`, `ui/src/client/components/s-app-shell.ts` |
| Graph toolbar/rail (P2) | `ui/src/client/components/graph-toolbar.ts`, `ui/src/client/components/glyph-rail.ts`, `ui/src/client/apps/workspace/workspace-app.ts` (geometry) |
| Knowledge (P3) | `ui/src/client/components/knowledge-panel.ts` |
| Composer (P4) | `ui/src/client/components/composer.ts`, `ui/src/client/components/composer/input.ts`, `ui/src/client/apps/workspace/workspace-app.ts` (`mission-composer`) |
| Verify/reuse | `ui/src/client/core/derivation.ts` (`verifyDerivationRecord`, lazy `@senars/verification`) |

## 6. Verification commands (from `ui/`)

```bash
lsof -ti:3456 | xargs -r kill -9; sleep 2   # ALWAYS before visual runs (§3)
pnpm typecheck
pnpm test:unit
pnpm test:design
pnpm test:a11y
pnpm test:craft
pnpm exec playwright test --config tests/playwright.config.ts \
  tests/scenarios/golden-path/mission-control.spec.ts --workers=1
# screenshots: delete PNGs by absolute path first, shoot, then compare
VISUAL_PIXEL=1 pnpm exec playwright test --config tests/visual/playwright.config.ts --update-snapshots
VISUAL_PIXEL=1 pnpm exec playwright test --config tests/visual/playwright.config.ts
pnpm build   # bundle budget gate (postbuild)
```

## 7. Open questions (non-blocking; defaults chosen above)

- Status rail merged into header, or kept as its own strip? (Default: keep
  separate until a screenshot proves the merge cleaner.)
- Docked composer retry outcome (P0 decides; floating is the fallback).
- Graph fit whitespace: legibility policy working as designed, or seed the
  mission view with `fit`? (Default: leave `legible`; revisit with users.)
- Lens/Layer single owner: pane toolbar (recommended) vs popup rail.

---
**Next session starts here:** P0 — kill :3456, retry the docked mission
composer with clean captures (hero shot is the judge), then P1 top-dock
leftovers. Judge every addition by the TODO34 north-star test: *does it help
someone tell what is true, how well it is known, and why — or is it theater?*
And remember: no dashed strokes.
