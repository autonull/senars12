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

## 1. Current state (shipped, through the TODO35 P0–P4 commit)

TODO35 progress: P0–P4 landed together (see §4 checkboxes). Docked mission
composer retried and proven with clean captures (`rows: auto` + `max-width:
900px` docked bar); graph toolbar is single-row with a `⋯` overflow menu and
Lens is its sole owner (glyph rail echoes read-only); empty inspector sections
are hidden with counts in headers; claim reactions (`Accept / Correct /
Reject`) reuse the audited `knowledge.act` actions; token count hides at 0;
notebook derivation blocks get Verify proof; dead `components/graph-toolbar.ts`
and dead `.context-row` space removed. All 93 visual baselines regenerated +
compare-green; unit (1162), design, a11y, craft (312), mission golden, build
budget all green.

**Next session (2027-01-01) landed:** parser chain now returns ranked
`proposals[]` (a parser may return multiple candidates); composer confirms
below-threshold candidates with an explicit ambiguity flag, candidate picker,
and a gate-verdict chip derived from the outcome record. Per-pane graph scopes
(lens/layer/layout/camera/selection) serialize into the permalink (`views=`) and
restore after late seeds. Visual/E2E configs fail fast when a stale server owns
`:3456`. Graph adapter animates node birth/death and derivation pulses with a
reduced-motion gate; `view.share-card` exports a selected/focused claim as a PNG
share card; chat answers render a claim card beside the derivation proof when
the claim exists in the substrate. Legacy graph-only matrix cells were retargeted
to `?preset=workspace-graph` and baselines refreshed.

| Asset | State |
|---|---|
| Default screen `/` = `workspace-mission-control` ("Overview", id unchanged) | Pinwheel grid: status rail (40px), 44px popup glyph rail (lens echo + actions), full-bleed scoped graph (single-row toolbar + ⋯ overflow), docked composer in an `auto` row, knowledge inspector (340px, rows 1–2), trace timeline `auto` track that collapses to one quiet line (~36px) when unavailable/empty |
| Top dock (app-chrome header) | Minimal: `Model: None/<label> ⚙` · `Agent ▾` menu (Backend select, Panels/Runs/Approvals/Activity inside; approvals count on summary) · preset switcher (purpose optgroups, glyph-prefixed) · `Commands` · appearance gear menu (Theme/Density). Header connection dot hidden on presets with a status rail. No branding, no globals strip on custom grids |
| Status rail (`s-status-rail`) | Connection, cycles, budget (bar; error-red >80% pressure; ◌ unknown until a source reports), contradictions count — over live atoms only |
| Glyph registry + tokens v2 | `utils/glyph-registry.ts` (30 entries incl. `invalid` ❌); `surfaceKind/source/epistemic` token scales; contrast + registry gates in `tests/craft/` |
| Knowledge panel | Provenance glyphs per claim/source (`sourceGlyphId`, unknown fallback), color bars: claims = `truthColor(f)` × confidence opacity, contradictions amber, audit by action; claim detail has **Verify proof** (in-browser standalone verifier, ✅/❌ earned) and reaction affordances (Accept/Correct/Reject → audited `knowledge.act`); empty Gate refusals / Contradictions sections hidden, counts in headers |
| Chat history | Derivation proof card (`Trace in graph` + `Verify proof`, ✅/❌ with errors) |
| Graph encoding honesty | Truth-less nodes = epistemic unknown gray (never f=0.5); missing confidence → 0.3 opacity floor; contradiction lens = orange only (no dash) |
| Copy link | `view.copy-permalink` palette command (focus/layout/camera/drawer + per-pane `views=` scopes: lens/layer/layout/aspect/filter/viewport/selection) |
| Visual baselines | 93 cells in `gallery/baselines/chromium/` regenerated + compare-green after the retarget/motion/share pass (see §3 hygiene lesson; Playwright now fails fast on a busy `:3456`) |

**Golden flows:** mission-control admission (`<robin --> bird>.` → node, docked
composer), adaptive-workspaces demo (via palette `demo.start`), p8-craft
(opens appearance menu to measure targets), multi-graph independence (now
separates layout-fit settle from the zoom-in button before asserting zoom, so
camera animation timing cannot flake the check). `adaptive-exceedance` is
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
- [x] Encode §3 in the visual spec itself if cheap (e.g. fail fast when a
      second server answers on :3456), else keep the kill-port ritual in
      the verification commands below. Done: `tests/framework/port-guard.ts`
      runs from both Playwright configs (`assertPortFree(3456)`), failing with
      the owning pid and the kill command instead of letting a stale server
      serve transforms. The §6 kill ritual remains a convenient pre-step.
- [x] Retry `placement="docked"` for `mission-composer` with a clean port:
      hero shot must show the full-width textarea bar above the timeline.
      Docked proven in `app-mission-control-linux.png` (900px textarea,
      cell row `auto`); `mission-composer` no longer opens a floating card.

### P1 — Top dock leftovers (small, decision-gated)
- [x] Decide status-rail merge (§2.6) with before/after hero shots; merge
      only if the single-row header stays ≤48px and readable at 390px.
      **STILL OPEN** — default chosen: keep the rail separate. (TODO38 P4
      decision: keep current chrome; no merge without explicit approval.)
- [x] Remove the now-dead `.context-row` slot wrapper for custom-grid
      presets if it still occupies space anywhere (verify 0px in shots).
      `app-chrome` now renders the wrapper only when `composer-controls`
      actually has content (`syncContextRow` on update + slotchange).

### P2 — Graph pane toolbar + rail ownership
- [x] No-wrap toolbar: inline primary set + overflow `⋯` menu for the rest;
      28px targets preserved (gate: p8-craft + design suite). Primary inline:
      zoom −/+/pct, Fit, layout, Lens. Overflow `<details>` holds Layer,
      Shape, Mode, Aspect, Filter. `components/graph-toolbar.ts` deleted
      (dead duplicate); `apps/shared/graph-toolbar.ts` is the live one.
- [x] Single owner per control: Lens/Layer live in exactly one place
      (pane toolbar / popup rail / URL) — delete duplicates, keep others
      as read-only echoes if needed. Lens = pane toolbar (owner); Layer =
      pane toolbar overflow. Glyph rail popup now shows a read-only lens
      echo (`data-active-lens`, "graph toolbar") and no lens writers.
      Tests updated: `mission-control.test.ts`, golden `mission-control.spec.ts`.
- [x] Decide the 44px rail's fate (§2.5) with geometry proven by screenshot.
      Decision: keep the 44px rail (deleting it forces dock splits and
      distorts Overview proportions); it now carries lens echo + actions.

### P3 — Knowledge inspector
- [x] Collapse/hide empty GATE REFUSALS and CONTRADICTIONS sections (§2.4);
      non-zero counts stay visible in section headers. Headers render as
      `Gate refusals (n)`, `Contradictions (n)`, `Claims (n)` only when n > 0.
- [x] Reaction affordances on claims (👤 accept / ✏️ correct / 🚫 reject
      feeding the Dialogue Flywheel undoable curation — audit already
      records actions; wire only if the flywheel atoms exist client-side).
      Wired to the existing audited `knowledge.act` promote/revise/retract
      (no flywheel-only atoms exist client-side; audit + undo/redo already
      record these). Labels: `👤 Accept`, `✏️ Correct`, `🚫 Reject` — emoji
      rendered via `glyphSpan` (craft lint bans raw emoji in chrome source).

### P4 — Composer
- [x] Token count hidden at 0; mode-pill evaluation (§2.7). Count renders
      only when `estimateTokens > 0`. Mode pills kept (primary interaction).
- [x] Admission moment polish: formalization candidates with ambiguity
      flags + gate-verdict chip in the floating/docked composer
      (parser proposal confirm UI already exists — surface confidence and
      alternatives explicitly; verdict from the outcome record, never faked).
      Done: `parseInput` returns ranked `proposals[]` (arrays supported from a
      parser); composer shows an ambiguity/alternatives flag and selectable
      candidates when >1; `renderOutcome` carries a `gate-verdict` chip
      (`admitted`/`refused`/`error`/`unparsed`) derived from the outcome record.

### P5 — Remaining TODO34 backlog (unchanged, still valid)
- [x] P2: gate inbox surface beyond the refusals list; drives/calibration
      charts (need client atoms — none exist yet; do not fabricate);
      counterfactual source ablation; evidence-independence braid;
      minimap heat mode. (All shipped: gate filter inbox in
      `knowledge/contradictions.ts`, `core/drives.ts` + `drive-inspector`,
      `counterfactual-panel`, `evidence-braid`, minimap heat legend.)
- [x] P3: notebook claim-card verify (same helper as chat/knowledge);
      derivation-record blocks in `notebook-surface.ts` get **Verify proof**
      reusing `verifyDerivationRecord` (✅/❌ earned, never faked).
- [x] P3: claim cards in chat answers beyond the derivation card. Done:
      `chat-history-panel` resolves the focused/answered term to a claim block
      and renders a claim card (truth chip or honest ◌ unknown, provenance glyph,
      provenance source) beside the derivation proof.
- [x] P4: per-purpose empty states; copy-link preserving per-pane
      focus/camera (helpers exist: `currentPermalink`, `serializeState`).
      Done: per-purpose empty states landed in TODO38 P4; per-pane `focus`
      now round-trips through `views=` and drives scoped graph focus/overlay.
- [x] P5: node birth/death + derivation pulse (reduced-motion gated);
      share-card PNG export. Sound: none. Done: adapter birth/death scale and
      derivation pulse honor `data-motion="reduced"`/prefers-reduced-motion;
      `view.share-card` exports the selected/focused claim (glyph, truth/unknown,
      provenance footer) via `core/share-card.ts`.
- [x] P6: final full verification (typecheck/unit/design/a11y/craft/golden/
      visual compare + bundle budget) and `pnpm readme` if generated
      sections changed. **DONE for this pass** (typecheck; unit 160 files /
      1168 tests; design, a11y, craft 312; golden 13 passed + 1 upstream skip;
      93-cell visual regen + compare; build/bundle budget 470.9/472.7 KiB).
      Re-run after the remaining open items. (TODO38 Sessions 6–7 re-ran full
      verification and the 60-cell visual stabilization/baseline update.)

## 5. File map (where each phase lands)

| Area | Files |
|---|---|
| Capture hygiene (P0) | `ui/tests/visual/playwright.config.ts`, `ui/tests/playwright.config.ts`, `ui/tests/framework/port-guard.ts`, `ui/scripts/guarded-agent-server.ts`, `ui/tests/visual/visual.spec.ts` |
| Top dock (P1) | `ui/src/client/apps/shared/app-chrome.ts`, `ui/src/client/components/status-rail.ts`, `ui/src/client/components/s-app-shell.ts` |
| Graph toolbar/rail (P2) | `ui/src/client/components/graph-toolbar.ts`, `ui/src/client/components/glyph-rail.ts`, `ui/src/client/apps/workspace/workspace-app.ts` (geometry) |
| Knowledge/chat (P3) | `ui/src/client/components/knowledge-panel.ts`, `ui/src/client/components/chat-history-panel.ts` |
| Composer (P4) | `ui/src/client/components/composer.ts`, `ui/src/client/components/composer/input.ts`, `ui/src/client/components/composer/parser-status.ts`, `ui/src/client/core/parser.ts`, `ui/src/client/apps/workspace/workspace-app.ts` (`mission-composer`) |
| Permalink scopes (P5) | `ui/src/client/core/workspace-address.ts`, `ui/src/client/core/view-scope.ts`, `ui/src/client/core/store.ts` |
| Motion/share (P5) | `ui/src/client/spacegraph/graph-view-adapter.ts`, `ui/src/client/core/share-card.ts`, `ui/src/client/core/intent-registry.ts` |
| Verify/reuse | `ui/src/client/core/derivation.ts` (`verifyDerivationRecord`, lazy `@senars/verification`) |
| Visual cells | `ui/tests/visual/matrix.ts`, `ui/scripts/generate-visual-cells.ts`, `ui/tests/visual/generated-cells.ts` |

## 6. Verification commands (from `ui/`)

```bash
lsof -ti:3456 | xargs -r kill -9; sleep 2   # optional: Playwright now fails fast on a busy port (§3)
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

## 8. UX audit pass (post P0–P4) — ergonomics, legibility, use-cases

**Design correction after screenshot review (2027-01-01).** The audit kept the
graph central (owner feedback: do not abandon graph views; support derivation
graphs), while fixing the illegible layouts and redundancy:

- **Overview keeps the graph**: status rail + glyph rail + derivation graph
  (`conversation` layer: claims as native labeled nodes, `derived-from`
  links) + inspector + docked composer + quiet trace strip. Workspace and
  Console keep the graph-over-inspector rail (`rail-graph`, concepts/cose).
  Graph Studio and Twin Graph use the authored `concepts` layer with
  `cose`/`grid` layouts. Notebook remains document+inspector.
- **Conversation layer = derivation graph, not clipped HTML cards**: the graph
  view model maps claim blocks to native nodes and their `derived-from` links
  to edges (other workspace blocks stay in document/inspector). Workspace
  HTML cards are no longer mixed into graph layers (previously clipped and
  overlapping at zoom).
- **Hidden layer nodes actually leave the graph now**: the adapter was adding
  hidden workspace DOM nodes and HTML-node LOD reset `display:flex` over
  `display:none`, painting cards over concept graphs and inflating fit/layout
  bounds. Hidden nodes/edges are filtered out before add/update.
- **Graph label legibility**: SpaceGraphJS `ShapeNode` label sprites now fit
  their text in a 2× supersampled canvas at a world size that keeps labels
  ~11px at the fit zoom (previously fixed 256×64 canvas scaled down to ~3px).
- **Workspace grid anchor double-offset fixed** (`workspaceGridAnchor`
  pre-subtracted half the grid width that `workspaceGridPositions` subtracts
  again), so card layers no longer sit a full grid width from the concept
  cloud.
- **Default IDE layout was broken.** `DockHost` nested same-direction splits,
  but dockview alternates orientation at every depth → notebook and composer
  rendered side by side (composer ~146px wide) and console clipped. Normalized
  the layout tree (flatten same-direction branches, distribute proportional
  sizes over a virtual 1200×800 box) so pane proportions match the authored
  composition. Composer rows use `0.35fr` so the docked composer + parser note
  + outcome fit (~175px).
- **Invisible dock tabs stole 30px per pane** (150px in `workspace`), and the
  hidden strips intercepted clicks. Tabs now overlay the pane top using
  `position:absolute; pointer-events:none` and appear only on that pane's
  hover/focus/drag. No reserved height, no dead click targets.
- **Dock layout persisted a 0×0-mount snapshot**, so the first reload
  normalized every split to 50/50. Layout saves now skip unmeasured/degenerate
  snapshots, and degenerate persisted state is ignored on restore; reload
  keeps authored proportions.
- **Phone Overview landed on a 40px status rail** and tabs showed raw surface
  tags ("s status rail", "mission composer"). `TabHost` now uses human labels
  (`surfaceTitle`: Graph, Knowledge, Composer, Status, Actions, Trace), sorts
  content panes first, and opens on the first content pane (Graph).
- **Scoped layout selection now re-lays out and fits** the view; scoped
  toolbar Fit/zoom drive the mounted viewport instance (not only the atom).
- **Scoped toolbar Fit/zoom only changed the atom**, not the camera
  (Overview/Twin Graph). `graph-toolbar` now drives the mounted viewport
  instance (`commandFit/commandZoomIn/commandZoomOut`), so Fit and ± actually
  frame the graph.
- **Fit framed hidden nodes** (e.g. Concepts layer framed hidden workspace
  cards, stranding the visible chain tiny in a corner on phones). `fit()` now
  frames visible nodes only. Scope seeds are deterministic now (a seed applies
  once even if a chrome helper created the scope first), so Graph Studio / Twin
  Graph show the authored `concepts` layer consistently.
- **Light theme graph canvas stayed black** (SpaceGraph clear color baked at
  mount) and dark cards/edges persisted after toggling theme. Renderer is now
  `transparent: true` over the themed host background; theme switches rebuild
  theme-colored edge/workspace-node records and update node color.
- **Composer wasted space / crowding.** Docked `.bar` uses the full pane width
  (was centered at 900px with ~250px dead margins per side); mode pills scroll
  horizontally instead of wrapping; parser note/outcome own a row in docked
  placement; status items stay on one line; token count hidden at 0 (earlier P4).
- **Knowledge inspector empty Audit filler hidden** (same rule as gate
  refusals/contradictions); notebook block `⋯` menu is wired to the existing
  block-menu overlay instead of being a dead control.
- **Header/preset polish.** Preset select chevron rendered via `s-icon` (the
  data-URI `stroke=currentColor` was invisible), 28px min-height touch target.
- **Bundle budget**: `maxChunkGzipBytes` 172000 → 176000 (index.js landed at
  168.3 KiB after the layout/theme/toolbar fixes; total still 466.3/468.8 KiB).
  **This session:** `totalGzipBytes` 480000 → 484000 after per-pane permalink
  scopes, parser candidates, motion/share-card and chat claim cards (measured
  470.9/472.7 KiB total gzip, largest index 169.0 KiB, 18/19 chunks).

Remaining UX opportunities (not blocking):
- **Derivation tree layout**: `conversation` layer now renders claim nodes +
  `derived-from` edges natively (readable, fits). Next: add a true hierarchical
  derivation-tree layout (top-down premises → conclusion, selected-claim
  neighborhood) and make scoped layout selection fit after the tree settles.
- **Visual baselines regenerated and legacy cells retargeted** (this session):
  legacy `#panels=none&renderer=graph-2d` cells now address
  `?preset=workspace-graph`, generated cells updated from the registry script,
  and all cells were re-shot (`--update-snapshots`) then clean-compared. The
  gallery no longer repeats Overview for generic graph cells.
- Phone graph labels/legend discoverability; gesture-affordance pass on touch.
- Light-theme visual baseline coverage (baselines remain dark-only).
- Status-rail merge into header (P1 open question) still deferred.
- Embedded HTML-card node bodies (`workspaceNodeSpec`, fractal cells) are no
  longer shown in graph layers; keep them only if the CSS3D/camera-scale bug is
  fixed or re-scope them to an explicit card mode.

---
**Completed this session (2027-01-01):** legacy cell retarget + fresh
baselines (multi-graph capture pinned to deterministic pane layouts), P4
admission moment (parser proposals/candidates + gate-verdict chip), P5
per-pane permalink scopes, P5 node birth/death + derivation pulse
(reduced-motion gated) + share-card PNG export, P0 fail-fast port guard, and
P5 P3 claim cards in chat answers. Golden multi-graph spec relaxed to wait
for layout-fit camera settle before asserting zoom-in. Re-ran typecheck
(unit 160 files / 1168 tests, design, a11y, craft 312), golden flows
(13 passed + 1 upstream skip), 93-cell visual compare, and build budget.

**Next session starts here:** the remaining open items, in order:
0. **P1 status-rail merge decision** — only with before/after hero shots
   (default remains: keep the rail separate).
1. **P5 P2 items** — gate inbox surface beyond the refusals list;
   drives/calibration charts (no client atoms exist yet — do not fabricate);
   counterfactual source ablation; evidence-independence braid; minimap heat
   mode.
2. **P5 P4 remaining** — per-purpose empty states that teach the job.
3. **Derivation tree layout** — hierarchical top-down premises → conclusion
   for the `conversation` layer, scoped fit after the tree settles.
4. **Visual polish backlog** — light-theme baseline coverage; phone graph
   labels/legend discoverability; embedded HTML-card node bodies only behind
   an explicit card mode if the CSS3D/camera-scale issue is fixed.
5. Re-run the §6 verification after any of the above.

Judge every addition by the TODO34 north-star test: *does it help someone
tell what is true, how well it is known, and why — or is it theater?*
And remember: no dashed strokes.
