# TODO19.md — Remaining Work: Watches, One Named Layout Batch, Deferred Lanes

**Source**: `TODO18.md` sessions 1–5 (S5 close HEAD `e10685d3`/`7cc58412`, 2026-12-10) + TODO17 tail via TODO18 §2
**Status**: ACTIVE (session 10 close) — Cards A–E landed/executed (`e5d950d8`, §2 N13 S1 evidence, `d7e826a0`, `247baf90`, `4cf14638`); **N13 S1–S5 complete**. No next batch is scheduled: enter items only via their §2 trigger (watches N1/N2 default posture; N3/N4 owner-gated; N5/N10–N12 piggyback; N6/N8 trigger-gated; N7 deferred). N3 runs only inside an owner-directed UI session. TODO18 remains the historical record; this file is the live register from S1 here.
**Policy** (inherited, unchanged): **no legacy, no backwards compatibility, no shims, no grandfathering**. Breaking changes land directly; replaced implementations are deleted in the same phase. **Every capability survives or grows** — implementations are replaced/repurposed, never silently dropped. **Owner directions**: no publishing, no tarball lane (P7 stood down); **cloud leg deferred**; **basic-system robustness first, UI refinement in owner-directed sessions only** (S5 precedent: entered once on direction, exited with a bounded batch + probed residual).
**Thesis**: TODO18 S3–S5 proved the trigger discipline end-to-end: R2 fired in Tier-0, was reproduced by probe, fixed at mechanism, and gated green; R3 was entered exactly once on owner direction and left with U2 landed and U1 probed to mechanism instead of speculatively churned. TODO19 collects what remains after that proof: two near-zero-cost watches (flakes, bot-chat wall), one actually-named next UI batch (workspace-layer layout, N3) with its mechanism already measured, one candidate tiering restructure carrying a concrete flaky-cell bucket as evidence (N4), one piggyback hardening extracted from the S5 zoom lesson (N5), and the unchanged trigger/deferred tails. Nothing here is scheduled; the fast lane remains the only default spend.

---

## ▶ FRESH SESSION — START HERE

**State at S10 close** (HEAD `4cf14638` + this docs commit): fast lane green (`VERIFY_JOBS=1 pnpm verify` exit 0, S10 final 258.0s); N9 landed (Card A); **N13 complete** — S1 census, S2 derived-return, S3 MeTTa-in-sweep, S4 reflex-stepping truth (attach removed on probe evidence), S5 honest fallback (Cards B–E). Nothing scheduled next; §2 triggers only. Visual coverage ledger **empty**; 86 screenshot baselines (25 refreshed S5 after actual inspection); flake registry 2 monitor-only entries, zero strikes through S9 Tier-0. Known residuals are listed in §2/§5 — do not rediscover them. **Before any visual pass: `pnpm --dir ui build:test`** — the harness serves built `ui/dist/client`, not sources (S5 discovery).

**Session protocol**:

1. `git status` clean + read §2. Nothing to do = stop there and say so; do not manufacture work.
2. Before any heavy lane: `uptime; free -m`. Load high or available RAM < ~6GB → `VERIFY_JOBS=1`; rerun a single red tier standalone before judging it red.
3. **Fast lane is the authoritative gate** (`VERIFY_JOBS=1 pnpm verify`, 22 steps). Visual screenshot suite is non-gating evidence (see §1.2) — run targeted cells for touched surfaces only, after `build:test`.
4. **No `verify:full`, tarball, publish, or load-sensitive lanes** (owner direction; stood down §2). No soak beyond 1h.
5. Every fix: reproduction first (failing test or live probe), fix at mechanism, targeted tier green, fast lane exit 0 before commit.
6. Update this plan same-session (progress log + §2 disposition), commit code and docs separately (TODO18 precedent).

**Owner-gated, do not start without owner direction**: P7/P10 publish + Docker, tarball/`verify:full` lanes, soak >1h, cloud leg, UI refinement session (incl. N3 as its first batch; N10/N11/N12 piggyback inside it or on next touch of their surface), visual-suite tiering restructure (N4).

---

## 0. Ground truth — verified at TODO18 S5 close (2026-12-10)

```
VERIFY_JOBS=1 pnpm verify   exit 0 — all steps green (S3 final, S4, S5)
ui typecheck / unit         0 / 887 tests passed
legibility spec (chromium)  green — overview contract (NodeCount > 0, zoom ≥ 0.25, min node ≥ 8px)
visual coverage ledger      EMPTY (KNOWN_GAPS = ∅; every surface has a cell)
visual baselines            86 chromium PNGs; 25 refreshed S5 (actuals inspected), 5 warm-flaky cells named §5
visual suite gating         NONE (not in fast lane); render-errors hard-fail since TODO17 S14
flake registry              2 monitor-only (config:model-matrix, term-identity); 0 strikes in S3–S5 Tier-0 runs
bot-chat (TODO18 R2, S3)    egress-fallback streaming + short-answer oracle fixed; Tier-0 suites ~131–153s since
toolbar zoom truth (S5)     probe: 35% ≈ cy.zoom 0.350, 39% ≈ 0.390 (trailing publish; was stale 10% at true 0.41)
```

Honest limits (do not rediscover): registry install never proven (P10, stood down with P7); soak evidence stops at 1h (ADR 0012); cloud transports fixture-proven only (leg deferred, §2 N7); bot generation-wall variance is real (`bot-chat`, N2 — legibility defect fixed S3, wall-clock class remains); chromium is the only proven visual project (N8); cose chain overlaps remain at 37–39 pairs on the derivation scenario (N3, mechanism measured S5).

---

## 1. Effectiveness rules (what TODO18 S1–S5 proved works)

### 1.1 Evidence tiers — spend where the change is

| Tier | Lane | When |
|---|---|---|
| 0 (gate) | `VERIFY_JOBS=1 pnpm verify` (22 steps, ~5–6 min) | Every code batch, before commit |
| 1 (targeted) | Single-file/unit suites, legibility + smoke specs, targeted visual cells (`-g`) | Every batch touching that surface |
| 2 (suite) | Full visual suite (86 cells, serial) | Only layout-affecting batches; partial + targeted receipts acceptable under load if recorded honestly (TODO18 S14/S5 precedent) |
| Stood down | `verify:full`, tarball, publish, soak >1h | Owner reversal only |

Visual prerequisite (S5): the harness serves `ui/dist/client` — run `pnpm --dir ui build:test` before any capture series, or results measure stale code (S5 param experiments initially "showed no effect" for exactly this reason).

### 1.2 Brittleness rules for UI tests

- Behavioral assertions first (legibility, smoke, DOM/state probes) **including chrome truth**: displayed state (zoom-%, layout select) must be asserted equal to the underlying model (`cy.zoom()`, active layout store), not merely photographed — a stale `10%` survived months of baselines because no assertion compared the two (S5; hardening ticketed as N5).
- Screenshot diffs are evidence, not verdicts: the 1% pixel budget is blind to low-contrast/small-text drift. Inspect actuals visually before any baseline refresh; never blind `--update-snapshots` a full run.
- Render-errors (`No view adapter…`) hard-fail the cell — an error screenshot must never be enshrined.
- Baseline churn is a cost signal: if a change refreshes >10 baselines, say why in the evidence table (S5: 25 = 1 intended batch (zoom/notebook truth) + 24 pre-existing drift since S14/S2 captures), or the change is probably in the wrong layer. Refresh only stable failures (rerun-identical); warm-state flips are recorded (§5), not enshrined.
- Store values published from bursty events need a trailing flush (leading-edge-only throttles drop settle tails; S5 zoom mechanism) — or publish directly at the settle site.

### 1.3 Batch discipline

Census/probe first (evidence), fix second, targeted green third, Tier-0 fourth, commit fifth — separately for code and plan docs. Small batches, deletion-dominant where cleanup is the point. Residuals are recorded, not solved speculatively (TODO18 S3/S5 precedent).

### 1.4 Usability intake efficiency (S2 collection rules)

Usability work (N9–N12) enters only by one of three doors, cheapest first: **(a) piggyback** on a session already touching the surface (N10/N11/N12 — zero marginal session cost); **(b) standalone small batch** with Tier-1 evidence only (N9 — CLI surface, no model/session needed); **(c) inside an owner-directed UI session** (N3, carrying its piggybacks). No usability item gets its own session unless its probe shows blast radius spanning >1 surface. Every item carries a **kill criterion**: a probe showing intended design closes it with journal evidence and no code. Order standalone work by leverage ÷ cost (N9 first: first-run CLI surface). Baseline-refresh budget per batch: ≤10, or the §1.2 why-explanation (N3/N10 captures included).

### 1.5 Plan-audit efficiency (S5)

This plan is audited only on **(a)** owner ask or **(b)** a landed batch that changes residuals — not per-session (S2–S4 docs sessions were each owner-triggered; do not manufacture audit sessions). Every item must carry a **countable acceptance bar** (probe number, named test, ≤N baselines, transcript property) — qualitative "improve X" entries are returned to census. New items must first map onto an existing N/G item (§7.3 reuse rules); a new number requires evidence that no existing item owns the surface. One-line progress entries; re-derivation lives in linked evidence, not repeated prose.

### 1.6 Development guidance (binding defaults, S6)

When a choice is otherwise undecided, default to these — they are the distilled lessons of TODO17–19, stated once:

1. **Reproduce before fixing** (failing test or live probe with captured output); a fix without a red-first receipt does not land.
2. **Fix at the mechanism seam** (store publish, engine registration, layout params), never at the symptom surface (no screenshot-only patches, no tolerance widening, no rerun-to-green).
3. **Prefer deletion/reuse over new substrate**: existing seams first (System One lifecycle, `Game` registry, spawned-program executor, kernel gates, `createThrottled`-class utils); new files need a census showing no seam fits.
4. **Evidence tiers are law**: targeted green → Tier-0 (`VERIFY_JOBS=1`) → commit; visual batches rebuild `build:test` first and refresh stable baselines only (≤10 or the §1.2 why).
5. **State must be asserted, not photographed** (§1.2 chrome-truth; N5): any user-visible value derived from a store gets an equality assertion in a behavioral spec.
6. **Record honestly, including failures and no-ops**: a killed item with probe evidence is a successful batch; a green run obtained by hiding evidence is a failed one.
7. **Piggyback doors (§1.4) before new sessions**: touch → fix adjacent ticketed items on that surface in the same batch.

Pre-commit checklist: repro red ✓ · targeted green ✓ · Tier-0 exit 0 ✓ · baselines (if any) stable+inspected ✓ · plan §6/§2 updated ✓ · code and docs committed separately ✓.

---

## 2. Remaining-work register (the whole queue)

### N1 — Monitor-only flakes: watch (ex-TODO18 R1, default posture, near-zero cost)

`config:model-matrix` and `term-identity` stay monitor-only under the 3-strike rule (`scripts/lib/flake-registry.ts`, dated keep 2026-12-10). Census S3–S5: three Tier-0 gates green with `tier:nar` green throughout (2590 tests), zero in-lane failures of either — no strike advanced. **Trigger**: a third in-lane reproduction of either (2 were pre-hardening; the 3-strike clock counts post-hardening in-lane reproductions). **Acceptance**: in-lane capture + mechanism fix (registry → fixed), Tier-0 green. No load lanes to chase them.

### N2 — `bot-chat` generation-wall variance: watch (ex-TODO18 R2 residual)

The S3 legibility/oracle defects are fixed (fallback streams; short answers pass; timeouts carry output tails). What remains is the accepted physical risk: generation genuinely exceeding the 240s chat cap under heavy in-lane load. Suites walls since the fix: 138.6s / 131.1s / 152.6s (S3-final/S4/S5 Tier-0) — no exhaustion. **Trigger**: a Tier-0 `bot-command` needle exhaustion whose new output tail shows a stall/short-answer class (tail evidence distinguishes the classes — that is what it is for). **Acceptance**: spawned assertion + fix at mechanism; no tolerance widening (cap unchanged), no rerun-to-green.

### N3 — Workspace-layer layout batch (ex-TODO18 R3-U1; mechanism measured S5, fix not started)

Entry: **owner direction** (a UI session; this is its named first batch). **Mechanism (S5-measured)**: claim/derivation blocks render as `workspace` rects (192×64 world) on the same cose canvas as 30–60-world glyphs; cose equilibrium settles chain neighbours ≈122 world apart (< 192 width ⇒ ~37% overlap, 37–39 pairs >15% of the smaller rect on the derivation scenario, default boot path). Cose param scaling (idealEdgeLength incl. widest-node floor, gravity, randomize, numIter/cooling) was measured **no-effect** in-browser across three configs — packing equilibrium, not parameters, is the mechanism; the widest-node floor landed S5 prevents below-width spring targets at low density meanwhile. **Batch scope options** (pick at entry by probe): (a) deterministic positioning for the workspace layer (thread/strip layout in the `layoutConversationThread` lineage, extended to claim/derivation blocks, composed with cose-free layout for glyphs), or (b) cose-bilkent evaluation (compounds) — incl. whether workspace rects should leave the cose canvas entirely. **Acceptance**: overlap probe on the derivation scenario at default boot (0 workspace–workspace pairs >15% of the smaller rect; glyph pairs reported), targeted captures (graph-derivation, lab-graph, studio-chat-graph), legibility spec green, Tier-0 exit 0. **Out of scope**: breadthfirst strips (harness-forced capture choice, confirmed S5 — not product default); backend contracts (`core/events`, stores, ws-client) stay as-is.

### N4 — Visual-suite tiering (ex-TODO18 R4, candidate — owner call) + warm-flaky bucket

86 screenshot cells churn per layout change; S5 evidence: 27 stable failures enumerated at HEAD (25 refreshed after inspection) + 5 warm-state cells that flip run-to-run (`renderer-graph-3d-bootstrap`, `lab-graph-chat-timeline`, `lab-lens-desk`, `lab-telemetry-wall`, `lab-graph-explain` — §5). Candidate shape: legibility/smoke/behavioral specs become the gate; screenshots run on-demand for layout batches; warm-flaky cells get per-cell disposition (mask normalized values, tier out, or replace with behavioral proof) instead of repeated blind refresh. **Trigger**: owner direction (the S5 25-baseline refresh is the recurring-cost evidence; no further evidence needed to make the call). **Acceptance**: Tier-0 lane composition unchanged or explicitly re-ratified; no surface loses *behavioral* proof; each flaky cell named with its disposition in the batch evidence.

### N5 — Chrome-truth behavioral assertions (new from S5; piggyback hardening)

Extend the legibility spec (or a sibling behavioral spec in the same harness): after a settle burst, toolbar zoom-% equals `round(cy.zoom() × 100)` and the layout select names the active layout (incl. after a forced `setLayout`). **Entry**: piggyback on the next session that touches `graph-viewport`/toolbar (incl. N3) — near-zero marginal cost, no standalone session. **Acceptance**: spec green; during development, verify it goes red under a temporary leading-only-publish mutation (not committed). Root cause ticketed here so the S5 stale-`10%` class cannot regress silently behind screenshots again.

### N6 — Stronger embedded-model lanes (ex-TODO18 R6, trigger-gated)

**Trigger**: answer-quality evidence binding a real task (variance recorded per model). Recorded entry evidence so far is probe-class only (S3: egress fallback verbalized unrelated derivations — `(cat-->mammal)` for an arithmetic prompt — while narration itself was correct; §5). **Acceptance**: bench/spawned proof per model, variance class recorded, no silent model swap.

### N7 — Cloud/OpenAI-compatible live leg — **DEFERRED by owner** (ex-TODO18 R7)

Wire contract is fixture-proven; no live leg will be run or built until the owner reverses this deferral *and* provides credentials.

### N8 — Firefox/WebKit visual projects (ex-TODO18 R8, trigger-gated)

Browsers not installed in this env; chromium is the proven project. **Trigger**: a multi-browser rendering question actually arises. **Acceptance**: browsers installed, one full targeted pass per project, baselines under `baselines/{firefox,webkit}/`.

### N9 — CLI surface pass: bot `.help` scanability + unknown-value errors (standalone small batch, first)

Entry: any session (no owner/UI gate; Tier-1 evidence only). **Evidence**: S3 live bot transcript — `.help` packs each category into one ~200-char `|`-joined line (hard to scan; source strings in `packages/bin/src/commands/connection.ts:11` + siblings); bot banner itself is clear and `pnpm bot`/`pnpm senars bot` paths are current (README §Bot, `package.json:26`). Unknown-value errors: `serve/mcp.ts:142` (`Unknown transport: …`, no valid list) and `demo/tours.ts:243` (`Unknown tour: …`, no valid list) vs the existing good pattern `completion.ts:97` (names `bash|zsh|fish`). **Batch**: (1) one command per line within `.help` categories (keep needles: `.connect irc` substring must survive for `bot-command`); (2) list valid values in those two errors (registry-sourced lists, no duplicated strings); (3) verbatim smoke of the README Bot-section non-network commands **plus the fresh-clone paths this env's seeded `.models/` masks**: no-model guidance (census: `embedded-llamacpp.ts:134`, `fatal-error.ts:21`, serve/run warnings all name `pnpm fetch:model` — but `chains.ts:97/136` and `ModelRunner.ts:149`'s bare `No model available` do not; align them) and guided-first-run discoverability (`senars demo` tours exist but the quickstart never mentions them — smoke `demo` list/start and point the quickstart at it if undiscoverable), fixing `docs/readme/multi-transport-agent-the-bot.md` (+ `pnpm readme` regeneration) on drift; (4) **dead a11y lane** (S5 census: `pnpm --dir ui test:a11y` exits 1 `No tests found` — no `@a11y` playwright specs exist; the real proof is the unit test `ui/tests/design/a11y.test.ts`, already in the ui-unit gate): delete `test:a11y` + root `test:ui:a11y` alias or repurpose the name onto that unit test — never leave a vacuous/misleading script. **Acceptance**: `.help` transcript one-per-line; spawned/unit assertion per error site (incl. no-model chains message naming `fetch:model`); a11y scripts either gone or running the named unit test green; Tier-0 exit 0. **Kill**: if (3) finds zero drift beyond the named sites, record and skip doc edits. **Landed S7** (`e5d950d8`): `.help` one-per-line (84 lines, max 81 chars, live transcript); tour/transport errors list registry values (`MCP_TRANSPORTS` in `transports.ts`, validated in `getTransportType` — `serve mcp --transport bogus` now fails before agent creation); `chains.ts` (both sites) + `ModelRunner.ts` name `pnpm fetch:model`; `test:a11y` repointed to `vitest run tests/design/a11y.test.ts` (was exit 1); quickstart gains `senars demo list` (`docs/readme/run.md` + `pnpm readme`); no-model bot startup warning verified live naming the remedy. Tier-0 exit 0 (281.8s).

### N10 — Lab graph-tile fit (piggyback N3 session; probe-first)

**Evidence**: S5 actuals — `lab-graph-explain`/`lab-dashboard`/`studio-chat-graph` graph content strands in the left ~30% of its tile with the rest empty (fit/centering against the tile box is suspect; interacts with the §5 lab-Fit-inert item and the S5 trailing-resize settle). **Probe first**: in a lab preset, record graph-viewport client size vs tile area and cy fit bounds/pan after settle. **Fix at mechanism** only if reproduced (candidates: settleView fitting pre-resize bounds, pan offset under `fit` policy in tiles). Same probe batch decides the lab **Fit select** (§5 inert in preset mode): wire it to the policy it names or hide it in preset mode — an inert control is a chrome-truth defect (N5 class), never leave it ambiguous. **Acceptance**: probe numbers show content filling/centred in tile (≥80% width or symmetric margins) and Fit select live-or-absent in preset mode, targeted lab captures (stable-only refresh per §1.2), Tier-0. **Kill**: probe shows the narrow tile is preset-intended proportion → strike with evidence, record intended ratios.

### N11 — Keyboard discoverability: composer-focus key + shortcut hints (piggyback, XS)

**Evidence**: `composer:focus` wiring is complete (emitters in graph/notebook/block-menu; docked instance mounted, TODO17 S6) but no keyboard entry exists — `app-layout.ts:106` global keys are ⌘K palette, `1–7` aspects, `a` ask-selection; aspect keys are documented nowhere user-visible (⌘K is, via `composer.ts:781` title). **Batch**: `/` (under the existing `isEditableTarget`/modal guards) emits `composer:focus`; list `⌘K`, `1–7`, `/` in one existing hint surface (display popover or palette footer — pick the one users already open). **Acceptance**: behavioral probe (press `/` → composer focused; type in input → `/` inserts normally; `2` still switches aspect), Tier-0.

### N12 — Overview legibility floor decision (piggyback N3 probe, no separate batch)

Probes measure overview min rendered nodes at 9–11px vs the 12px `colors.legibility.node-px` token, while the legibility spec asserts only ≥8px (§4 open question, §5). **At N3 entry**, decide with the overlap-probe data in hand: raise density-adjusted sizes (and the spec floor to the token) or accept the overview trade and tighten the spec's stated floor — either way recorded in the N3 batch evidence, no standalone work. **Acceptance**: decision + (if sizes change) legibility spec green in the same batch.

### N13 — Neurosymbolic synergy enablement: existing logic+LM functionality working end-to-end (TOP PRIORITY, owner-directed 2026-12-10)

Entry: **owner direction given** — this is the first batch when work resumes; RLFP/ML (§7 G1–G8) is deprioritized behind it. Goal: in the default bot/agent path, the advertised loop actually fires — LM/System-1 proposes & formalizes, NAL derives, MeTTa computes exactly, gates admit, narration grounds in *derived* conclusions. Census (S4, code-level; live confirmation is batch S1): (a) only the `nar` engine is registered in the per-turn reason sweep (`create-agent.ts:459`) — MeTTa exists only as a `MettaProposer` inside the conversation game, unreachable from a chat turn; (b) `NAREngine.reasonProse` returns the *admitted input terms*, not post-run derived conclusions (`packages/engine/src/NAREngine.ts:92-100`), and the Narsese-question path returns `takeLast(beliefs, 5)` ambient beliefs — so cortex is conditioned on inputs/ambient beliefs, the egress gate judges narration against them, correct-but-underived answers get rejected (S3 probes: scores 0.56/0.39), and the fallback verbalizes whatever derivations exist (irrelevant `(cat-->mammal)` for `What is 2+2?`); (c) `ConversationGameFocus attached (not stepped)` (`packages/bin/src/bot/runtime.ts:213`) with no step callsite in `packages/bin/src` — autonomy heartbeat steps kernel cycles, not game reflexes, so Manifold/LM reflex proposals may starve in the bot path (the `lm.getEnricher().start()` at `nar/src/core.ts:606` is the unexplained alternative driver — probe decides); (d) cortex empty-LM fallback says `I derived N result(s)` (`LLMCortex.ts:135`) regardless of relevance. Batches, in order:

- **S1 Live synergy trace census (probe, no fix):** scripted bot session — arithmetic, transitive taxonomy (`robin→animal` from seeded premises), a false-premise question, one tool-shaped request — recording per turn: recall hits, derivations returned (relevant?), narration, egress verdict/score, reflex `decisionsSince`, NAR belief growth. Output: evidence table + ranked defect list in the batch journal. This decides S2–S5 scope; skip any sub-batch its data clears.
- **S2 Derived-conclusions return path:** `reasonProse`/question paths return post-`run()` derivations that *answer* the stimulus (conclusion-filtered via existing term-filter `query()` seams), not admitted inputs or ambient last-beliefs. Deterministic unit/probe acceptance: transitive-taxonomy stimulus yields the derived transitive belief among derivations.
- **S3 MeTTa in the reason sweep:** register a MeTTa engine alongside `nar` in the default sweep (exact eval for computable/logic-shaped stimuli, bounded by existing budget/deadline seams). Acceptance: arithmetic stimulus produces a MeTTa derivation in a live bot transcript; suites green.
- **S4 Reflex-stepping truth:** establish empirically (S1 data) whether Manifold/LM reflexes fire in the bot path; then either wire bounded stepping (per-turn step budget or scheduler tick, AIKR-bounded) so proposals land in NAR/trace, or remove the dead attach + `"(not stepped)"` log and update tests. Acceptance: reflex proposals visible in a live session trace, *or* attach gone with rationale recorded — never the current ambiguous middle.
- **S5 Grounded-narration honesty:** fallback verbalization (phases.ts) may only verbalize stimulus-relevant derivations; with none, output says so (honest abstain/un-grounded label) instead of dressing the answer with irrelevant derivations. Acceptance: arithmetic probe transcript shows a MeTTa/NAL-grounded answer or an explicit ungrounded label — never a non-sequitur fallback. Deterministic parts (filtering, labeling) get spawned/unit assertions; LM-dependent wording stays probe-recorded (N2 variance rules).

Overall acceptance: S1 evidence table published in-plan; S2/S3 deterministic probes green; S4 resolved either way with receipts; S5 transcript clean; Tier-0 exit 0. **Explicitly out of scope**: any RLFP/training work (G1–G8 wait), new engines/capabilities, prompt-rewrite churn beyond S5's conditioning fix if S1 shows prompts already carry derivations faithfully (they do include them — `LLMCortex.ts:112-120`).

**S1 census (S7, live bot, Qwen3.5-0.8B embedded; `.beliefs` after every turn, `.reflex list` before/after, `.stats` at end)** — ranked scope for S2–S5:

| # | Stimulus | Beliefs | Derivations returned | Narration / gate |
|---|---|---|---|---|
| 1 | `What is 2+2?` | 0 | none (`perceive` admits 0) | Correct `2 + 2 = 4` **rejected 0.39** → `No grounded derivations available.` |
| 2a | `(robin --> bird).` | +(robin-->bird) | `takeLast(beliefs,3)` ambient | Accepted (no bracket) |
| 2b | `(bird --> animal).` | +7 incl. derived `(robin-->animal)` f=0.64 | Fallback verbalizes `(animal-->robin); (bird<->robin); (animal<->bird)` — wrong-direction, misses the transitive | Narration rejected 0.35 → irrelevant-derivation fallback |
| 2c | `What follows from robin being a bird?` | 8, unchanged | Admitted-input conditioning only | Hallucinated taxonomy narration **accepted** (no bracket) — derived transitive in store, never surfaced |
| 3 | Moon-cheese premise+question | 8, unchanged | none relevant | Correct rock/metal narration rejected 0.35 → empty fallback |
| 4 | `Find customer 1024.` | 8, unchanged | none | Honest no-access narration rejected 0.43 → empty fallback (no fabrication ✓) |

Reflex: `.reflex list` identical before/after is **not** stepping evidence — it prints static config (`reflex.ts:28-32`). Code census decides S4: no `FocusScheduler`/`FocusTree` is constructed anywhere in `nar`/`bin`/`agent`; `GameFocus.step` is reached only via the scheduler (`focus-scheduler.ts:82`) and tests; autonomy heartbeat steps kernel cycles (`wiring.ts:30` `nar.step()`), not game focuses; `lm.getEnricher().start()` (`nar/src/core.ts:606`) is a 60s LM timer over underconnected concepts (`enrichment.ts:132-139`), not game stepping. **Reflexes starve in the bot path — confirmed.**

Ranked batches (S1 clears none fully; S5 shrinks): **S2 first** — `NAREngine` returns post-`run()` beliefs conclusion-filtered by stimulus subterms (snapshot-diff ∪ `filterByTerm` over beliefs), replacing admitted-inputs (prose, `NAREngine.ts:88-103`), `takeLast(beliefs,5)` (question, `:48-56`) and `takeLast(beliefs,3)` (statement, `:65-74`); acceptance is N13-S2's unit probe above. **S3 second** — register `MettaEngine` (`create-agent.ts:459` pattern) **plus** a bounded computable-stimulus translation seam: `MettaEngine.reason` fires only on `metta:`-prefixed text (`MettaEngine.ts:55`) and no prose→MeTTa translator exists (`MettaProposer`'s `toExpression` is disabled, `bot/runtime.ts:210`); census-first inside S3, no regex substrate without a probe showing no seam fits (§1.6.3). **S4 third** — wire bounded per-turn `GameFocus.step` at the existing attach site (`bot/runtime.ts:213`, reflex-budget-bounded) and probe step side-effects first; fallback is removing the attach + log, recorded either way. **S5 folded** — `verbalizeDerivations` (`phases.ts:105-108`) is faithful to `state.derivations`, so relevance is fixed upstream by S2; S5-only remainder is the empty-LM `I derived N result(s)` line (`LLMCortex.ts:135`) plus a re-probe: turns 1/2c should ground after S2+S3; turns 3/4 having no relevant derivations is honest, and the lost correct narration there is gate-score variance (N2 class, no tolerance change). **S2 landed S8** (`d7e826a0`): `NAREngine.#derivedSince` (snapshot-before-run; exact sought answers → fresh conclusions → atom-matching recalled beliefs; admitted inputs excluded; caps 5/3/5/3; goal treated as sought-term like question after probe showed exact-exclusion dropped the achieved belief). Red-first units in `core19-c6` (statement/question/prose/goal/arithmetic) + AgentV6 input-echo tests moved to the S2 contract. Live re-probe (Card B battery verbatim): 2b narration cites `(robin-->animal)` and fallback leads with it; 2c hallucination now rejected (0.42) with fallback carrying `(?cause-->(robin-->animal))` — no fabricated taxonomy reaches the user; arithmetic unchanged (pre-S3, score 0.39 → honest empty); moon correct narration accepted this run (was rejected S1 — gate variance recorded); customer honest-empty. Residual noted: prose turn grew beliefs 8→13 with `?cause-->` formalizer artifacts — pre-existing `perceive` behavior, not S2 scope. **S3 landed S9** (`247baf90`): `MettaEngine` registered in the default sweep at the composition roots only (`bin/lib/metta.ts` `attachMettaEngine`, wired in `lifecycle.ts` + `bot/multi-agent.ts` — layering forbids `agent` importing `metta`, so Card D's create-agent registration point moved to the documented injection seam); `MettaEngine.reason` also fires on bounded arithmetic-shaped prose (single binary op, numeric literals, date/range lookarounds) returning `(+ 2 2) = 4`-form derivations via exact MeTTa eval. No prose→MeTTa translator existed (census), and none was built beyond this bounded extractor (§1.6.3). Live probe: turn 1 fallback shows `Derivations: (+ 2 2) = 4` — the sole arithmetic line across all turns, no false positives (customer-id/date turns clean); gate rejected most 0.8B narration (0.30–0.56) into grounded fallback, as designed. Variance recorded: turn 2c derivation surfacing differs between S8/S9 runs (formalizer variance); deterministic statement/question paths remain unit-proven. **S4+S5 landed S10** (`4cf14638`): S4 probe measured `GameFocus.step` over ConversationGame vacuous cold and warm (legal actions collapse to `[object Object]` ×4, reward 0 / `unknown` every step, game stateId frozen, `decisionsSince` content-free) — wiring it would have enshrined fake reward learning over length-only observations, so per Card E's pre-committed rule the dead attach chain was deleted (+28/−255: bot `attachConversationGame` + double-attach rebuild, `.reflex` command/toggles, facade/nar `attachConversationGame` wrappers, enrich reflex join; status vetoes now read the generic attached-games registry; ConversationGame + generic attach stay for training worlds; rationale recorded here, not silent). S5: shared `verbalizeDerivations` (`@senars/types/cognitive`) backs both the phases egress fallback and `LLMCortex` empty-LM fallback — lists actual derivations or `No grounded derivations available.`, never a count or stimulus echo (red-first units; AgentV6NL moved to S5 contract). Live re-probe: turn 1 `Derivations: (+ 2 2) = 4`, 2b leads `(robin-->animal)`, empty-derivation turn shows the explicit ungrounded label, no attach/`I derived` lines; 2c/moon/customer acceptance variance recorded (N2 class). **N13 overall acceptance met (S1–S5 landed, Tier-0 exit 0, 258.0s).**

### Explicitly not ticketed (census-closed, do not re-enter)

- `TODO.llm.md` RLFP generative fine-tuning gap: capability expansion, excluded by §4 non-goal (no new cognitive capability absent dogfood evidence) — ideas doc stays an ideas doc until dogfood evidence names a task it binds.
- `observe --help` metadata extraction: DONE TODO17 S4 (2405→1647ms, root class) with drift test.
- `composer:focus` event wiring: DONE TODO17 S6; only the keyboard entry remains (N11).
- `nar.run` stall deep fix: DONE TODO17 S4/S5; bounded turn is the backstop, watched via N2's class.

### Stood down (explicit owner reversal required)

P7 publish runbook incl. TODO16 P10 + Docker (ADR 0009), tarball lane, complete `verify:full`, soak ladder >1h (excluded s11). Do not start without explicit reversal; each reversal names its own entry ticket here first.

---

## 3. Definition of done

1. Every entered §2 item lands with evidence (targeted green + Tier-0 exit 0) or is struck with journal evidence in §6. Unentered items stay named — that is success, not backlog debt.
2. Robustness posture holds at every close: clean tree, `VERIFY_JOBS=1 pnpm verify` exit 0, no unexplained in-lane failures carried silently, flake registry current.
3. No expensive lane runs without its §2 trigger: no full visual suite on non-layout batches, no `verify:full`/tarball/soak ever without reversal.
4. Deferred items (N7, stood-down list) remain explicitly deferred in the plan — never silently dropped, never silently started.

## 4. Risks, non-goals, open questions

- **Risks**: speculative UI churn without owner direction (mitigated: N3 entry rule); screenshot-suite cost creep + warm-flaky enshrinement (mitigated: §1.2 + N4); chrome-state regressions hiding under green screenshots (mitigated: N5); trigger items starting on vibes (mitigated: entry evidence named per item).
- **Non-goals**: no publish/version action; no new cognitive capability absent dogfood evidence; no big-bang UI refactor; no bar-lowering without ADR; no load-sensitive lanes.
- **Open questions**: N3 shape — deterministic workspace layout vs cose-bilkent vs removing workspace rects from the cose canvas (first probe of that batch); N4 tiering shape (owner call, when triggered); lab preset-mode Fit select inert by design or defect (§5); overview min-node floor — probes measure 9–11px rendered vs the 12px legibility token (spec asserts ≥8px): tighten the spec, raise sizes, or accept the overview trade recorded at TODO18 S14.

## 5. Known residuals at draft (recorded, not scheduled)

- Cose chain overlaps on workspace rects: 37–39 pairs >15% (derivation scenario, default boot) — mechanism + batch ticket at §2 N3. Toolbar zoom lag FIXED S5.
- Warm-state flaky visual cells (flip run-to-run, do not blind-refresh): `renderer-graph-3d-bootstrap`, `lab-graph-chat-timeline`, `lab-lens-desk`, `lab-telemetry-wall`, `lab-graph-explain` — disposition is N4's scope. (S5: telemetry + lab-graph-explain each passed a rerun unrefreshed; the other three flipped after a refresh.)
- Lab preset-mode **Fit** select is inert (lab forces `fit` policy for presets) — pre-existing, session-local only; wire-or-hide decision folded into N10's probe batch.
- Dead a11y lane: `test:a11y`/`test:ui:a11y` scripts exit 1 with no tests (real proof = `ui/tests/design/a11y.test.ts` in ui-unit gate) — disposition in N9 item (4).
- Egress fallback verbalizes whatever derivations the reason engines produced, relevance aside (S3 probe: `(cat-->mammal)` for `What is 2+2?`) — N6 entry evidence. **S7 update**: S1 census (§2 N13) shows the defect is upstream derivation-return (`NAREngine` admitted-inputs/`takeLast` ambient), fixed by N13-S2; the fallback itself (`phases.ts:105`) is faithful. **S8**: N13-S2 landed (`d7e826a0`) — live fallback now leads with the derived transitive; remaining egress variance is gate scores (arithmetic now grounds via MeTTa derivation, gate may still reject narration into that fallback), N2 class. S1 also recorded correct narration rejected at 0.35–0.39 with empty derivations (turns 1/3/4) — gate-score variance, N2 class. **S10**: N13-S4/S5 landed (`4cf14638`) — reflex attach removed on probe evidence (vacuous stepping), one shared verbalizer backs both fallbacks; remaining egress variance is gate scores only (N2 class).
- Visual-suite determinism evidence: S13 full pass + S14 partial (54/0) + S5 targeted enumeration of all 86 cells (59 pass / 27 stable-fail → 25 refreshed after inspection → 23/25 green rerun + 3 warm flips). Full serial suite remains non-gating evidence.
- Overview rendered node sizes probe at 9–11px (token legibility floor 12px; spec asserts ≥8px) — see §4 open question.

## 6. Progress log

- **Session 1 (2026-12-10)** — draft only, no code change: remaining work collected from TODO18 §2/§5 at S5 close into N1–N8 (TODO18 R5/R2/U2 dispositions closed there and not re-entered; R3-U1 → N3 with S5 mechanism; R4 → N4 with S5 flaky-bucket evidence; new N5 from the S5 zoom lesson); effectiveness rules carry forward S5 additions (dist-rebuild prerequisite, chrome-truth assertions, stable-only baseline refresh). TODO18 is the historical record; this file is the live register.
- **Session 2 (2026-12-10)** — usability collection, no code change: census of retained follow-ups + live surfaces added N9–N12 under §1.4 intake efficiency (piggyback → standalone-small → UI-session doors; kill criteria; ≤10-baseline budget). Evidence: bot `.help` packed-line transcript (S3 probe; `connection.ts:11`); unknown-value errors without valid lists (`serve/mcp.ts:142`, `demo/tours.ts:243` vs good pattern `completion.ts:97`, census 13 throw sites in `packages/bin/src`); lab graph-tile stranding in S5 actuals (probe-first N10); global keys `app-layout.ts:106` (⌘K/`1–7`/`a` documented nowhere — `/` composer-focus missing, N11); overview 9–11px vs 12px token (N12 decision folded into N3). Census-closed exclusions recorded in §2 (observe metadata DONE S4, composer:focus wiring DONE S6, nar.run deep fix DONE S4/S5; `TODO.llm.md` capability ideas excluded by §4 non-goal). Order: N9 standalone first when a free slot appears; N10–N12 only piggyback.
- **Session 3 (2026-12-10)** — ideal-form + gap analysis, no code change: §7 added (ideal form per layer + reverse-engineered gaps G1–G13 in dependency waves, grounded in `TODO.llm.md` inventory/census + System One lifecycle reuse). §7 is horizon analysis, not scheduled work: each gap enters only on its stated trigger (owner reversal/direction or dogfood proof demand), and the G3 pilot carries a kill criterion before G5–G8 are built on it. Existing N-items map onto §7 layers (no duplicate queue).
- **Session 4 (2026-12-10)** — owner deprioritized RLFP/ML (§7 G1–G8 → horizon behind synergy) and directed neurosymbolic synergy first: N13 entered at top priority (S1 live trace census → S2 derived-conclusions return → S3 MeTTa in sweep → S4 reflex-stepping truth → S5 grounded-narration honesty), §7.3 waves reordered (W1 = synergy gate; ML resumes at W2 with G1). Census evidence in N13 text: only `nar` engine registered (`create-agent.ts:459`), `reasonProse` returns admitted inputs not conclusions (`NAREngine.ts:92-100`), ConversationGameFocus "(not stepped)" (`bot/runtime.ts:213`, no bin step callsite; autonomy steps kernel not reflexes), cortex prompt does carry derivations (`LLMCortex.ts:112-120`), fallback theater (`LLMCortex.ts:135`). No code changed this session.
- **Session 5 (2026-12-10)** — completeness/efficiency audit, no code change: §1.5 added (audit only on owner ask or residual-changing batch; countable acceptance bars; dedupe-before-new-number). Census additions folded into existing items (no new numbers): N9 extended with fresh-clone paths (no-model guidance inconsistent at `chains.ts:97/136` + `ModelRunner.ts:149` vs the `pnpm fetch:model` pattern named at `embedded-llamacpp.ts:134`/`fatal-error.ts:21`; `senars demo` tours undiscoverable from quickstart) and dead-lane disposition (`test:a11y` exits 1 `No tests found` — verified live; real a11y proof is `ui/tests/design/a11y.test.ts` in ui-unit); N10 extended with lab Fit-select wire-or-hide decision; §7.3 multimodal/distributed explicitly out-of-path. Verified already-covered (not re-ticketed): observe metadata, composer:focus wiring, fetch:model script + serve/run/pull remedies, memory export/import, model pull/list/remove, ⌘K documentation. Remaining schedule unchanged: N13 first, N9 first standalone, piggybacks, watches.
- **Session 6 (2026-12-10)** — execution-sharpening revision, no code change, **no new items** (§1.5(a) owner-ask trigger): §1.6 binding development defaults + pre-commit checklist distilled from TODO17–19; §8 execution cards for the next working session (Card A: N9 step-by-step with countable bars, ≤1 session; Card B: N13-S1 probe battery with capture channels transcript/`.beliefs`/`.reflex list`, ≤90 min, no-code rule), ordered A-then-B with S2+ gated on B's evidence table. Recorded answer: the plan needed executability, not expansion — item-adding revisions stop here until a landed batch or owner ask re-triggers §1.5.
- **Session 7 (2026-12-10)** — Cards A+B executed: **N9 landed** (`e5d950d8`, Tier-0 exit 0 281.8s; `.help` one-per-line, registry-sourced tour/transport error lists, no-model `fetch:model` remedies at `chains.ts`×2+`ModelRunner.ts`, `test:a11y` repointed to the design unit test, quickstart `demo list` pointer; first Tier-0 red was only the new test file's missing `scenario:reconcile` classification, fixed same batch) and **N13-S1 census done probe-only** (§2 N13 evidence table: correct arithmetic rejected 0.39→empty fallback, derived `(robin-->animal)` in store but wrong-direction fallback + accepted hallucinated narration, reflex stepping confirmed starved by code census). Ranked: S2 → S3 → S4 → S5(folded); §8 rewritten as Cards C–E. No S2+ code yet — next session starts at Card C.
- **Session 8 (2026-12-10)** — Card C executed: **N13-S2 landed** (`d7e826a0`, Tier-0 exit 0 266.4s): `NAREngine` returns post-run conclusions (exact sought → fresh → atom-recalled, inputs excluded) on all four branches; red-first units in `core19-c6`, AgentV6 input-echo tests updated to S2 contract (first Tier-0 red was exactly those 3 tests, fixed same batch); live re-probe: transitive now surfaces first in fallback + prompt, 2c hallucination rejected instead of accepted, arithmetic still honest-empty pre-S3, moon accepted this run (gate variance). Residuals recorded in §2 N13 (`?cause-->` formalizer artifacts on prose turns). Next: Card D (S3 MeTTa sweep + translation seam).
- **Session 9 (2026-12-10)** — Card D executed: **N13-S3 landed** (`247baf90`, Tier-0 exit 0 248.8s): MeTTa in the default sweep via composition-root registration (layering seam, not create-agent), bounded arithmetic-prose extractor in `MettaEngine.reason` with date/range false-positive guards; red-first units (engine + AgentV6 sweep-to-fallback) green; live probe turn 1 fallback `Derivations: (+ 2 2) = 4`, sole arithmetic line, no false positives; turn-2c surfacing variance recorded (formalizer). Next: Card E (S4 reflex-stepping truth + S5 honesty remainder) — last N13 sub-batch.
- **Session 10 (2026-12-10)** — Card E executed: **N13-S4+S5 landed** (`4cf14638`, Tier-0 exit 0 258.0s): S4 probe (GameFocus.step over ConversationGame, cold+warm) showed vacuous stepping — `[object Object]`×4 actions, reward 0/unknown, frozen state — so the dead attach chain was deleted per Card E's rule (+28/−255, rationale in §2 N13); S5 shared `verbalizeDerivations` for phases + LLMCortex fallbacks (red-first units, AgentV6NL contract updated). Live re-probe: grounded MeTTa fallback turn 1, transitive-led 2b, explicit ungrounded label on empty turn, no attach lines. **N13 S1–S5 complete — overall acceptance met.** Queue now: watches/triggers/piggybacks/owner-gated only (§2).

---

## 7. Ideal form + functional gap path (S3 horizon analysis — not scheduled work)

### 7.1 The ideal form, per layer

| Layer | Ideal steady state |
|---|---|
| Cognition core | System 1 proposes / System 2 derives / kernel gates admit — event-sourced, bounded (AIKR), provenance-complete. (Architecture ≈ current; gaps are proof depth, not design.) |
| Learning (horizon — deprioritized S4 behind N13 synergy) | The loop closes: every verified interaction can become governed training signal at the right rate per model class — decision heads continuously, LM adapters episodically, base models rarely. SeNARS supervises (what to learn, trusted data, objectives, eval, promotion, rollback); a Python ML worker (PyTorch/TRL/PEFT) performs weight updates. Generative models measurably improve (tool selection, schema accuracy, reasoning format) and are promoted only through the same digest/bake-off/gate lifecycle System One heads already use. |
| Models & serving | Versioned registry of models + adapters with promotion/rollback; embedded local inference as the proven default, cloud live-proven optional; per-model eval budgets run as spawned programs. |
| Interfaces | One substrate behind CLI/bot/UI (largely done); first-run in minutes (N9), chrome state asserted equal to model state (N5), graph legible at boot scale (N3/N10/N12), keyboard-complete (N11). |
| Distribution | Published package + routinely green tarball/`verify:full` lanes; a release is a runbook execution, not an expedition. |
| Federation | Multi-instance exchange (export/import/cosigned proposals) proven across OS processes via file bundles (done: `federation-two-process.test.ts`); live-transport exchange between running instances is the remaining proof. |
| Proof | Every capability carries spawned/behavioral proof with variance class recorded (largely done: Tier-0 gate, capability ledger, visual ledger empty); expensive lanes (full visual, soak, tarball) run on triggers, never by default (N4). |

### 7.2 Functional gaps, reverse-engineered (dependency order)

**Deprioritized 2026-12-10 (owner): RLFP/ML (G1–G8) waits behind N13 synergy enablement** — existing logic+LM functionality working end-to-end comes first; the G-table remains the valid horizon in dependency order for when ML resumes (G1 still its first, TS-only step; G3 kill criterion unchanged).

| ID | Gap: ideal → current | First dogfood proof | Depends on | Entry |
|---|---|---|---|---|
| G1 | **Training-data interface.** Ideal: complete, correctly paired, consent-controlled episode records become governed datasets. Current (`TODO.llm.md` §2C census): `RLFPLearner.updateModel()` appends JSONL only; `extractCompletion()` drops non-toolcall assistant text; string `addPreference()` writes empty trajectories; Dialogue Flywheel stores hashes/embeddings, not reconstructable text (by design — a separate consented text store is required). | Golden exporter test over canned trajectories: chosen/rejected non-empty, schema-valid, provenance-tagged; leakage check vs a frozen eval split. | — (TS-only) | Owner direction for a learning batch; smallest first step in the whole path |
| G2 | **Python ML worker skeleton.** Ideal: external training service behind a job interface (submit/eval/promote), baseline inference+eval operational. Current: no trainer exists (training is TS ridge/logistic heads only). | Worker loads an existing local base (`.models/` Qwen/Gemma class), serves baseline inference, scores a frozen benchmark via the spawned-program substrate. | G1 (data) for anything beyond baseline | With G1 batch |
| G3 | **SFT + LoRA pilot.** Ideal: first governed generative weight update. Current: none. | Before/after delta on a frozen tool-use/schema benchmark from G1 data; two dataset iterations max (kill criterion §7.3). | G1, G2 | After G2 baseline is green |
| G4 | **Model registry + promotion.** Ideal: adapters versioned, digest-verified, bake-off vs production, rollback — the System One head lifecycle (`packages/lm/src/system-one/train.ts`) generalized to LM adapters. Current: head swap exists; LM adapters have no registry. | One adapter promoted end-to-end through existing gates with rollback rehearsal. | G3 | With G3 pilot |
| G5 | **DPO preference tuning.** Ideal: corrected trajectories → preference pairs → adapter improvement. Current: `PreferenceCollector` records; no trainer consumes pairs generatively. | Pair-trained adapter beats SFT-only adapter on the frozen preference benchmark. | G1 (pair completeness), G3 | After G3 pilot proves loop |
| G6 | **Neural reward model.** Ideal: learned `Rφ(x,y)` pairwise trainer. Current: `RewardModel` = hand-feature weights tuned by finite differences (`TODO.llm.md` §2A). | Held-out preference accuracy beats hand-feature baseline by a recorded margin. | G1 pair volume (deliberately deferred until data justifies — `TODO.llm.md` §9) | Data-volume trigger |
| G7 | **Online RL (GRPO/PPO).** Ideal: rollouts in sandboxed `Game` environments, executable rewards, token logprobs, reference constraints. Current: `PolicyOptimizer` is epsilon-greedy strategy selection (§2B), no gradients through tokens. | GRPO run in a seeded `Game` sandbox beats SFT adapter on held-out env seeds. | G2, G5, valid reward (G6 or executable) | After G5 |
| G8 | **Continual-learning governance.** Ideal: per-class update cadences with replay/regularization, forgetting detection, evidence thresholds that schedule training. Current: heads recalibrate; no forgetting measurement for generative adapters. | Forgetting probe (frozen benchmark slices per capability) wired into promotion gate G4. | G4 | With G4/G5 |
| G9 | **Per-model eval lanes** (= N6, promoted here as substrate). Ideal: every model/adapter has frozen-set benchmarks + variance class in Tier-0/1. Current: spawned programs prove behavior, not model quality deltas. | One model's frozen benchmark runs as a spawned program with recorded variance. | — | N6 trigger (real-task quality evidence) |
| G10 | **Distribution reversal** (= stood-down P7). Ideal: published + tarball lane routine. Current: technically proven at TODO17 S3 (84/84), stood down since. Gap is decision + re-proof at HEAD, not capability. | Runbook execution receipt (publish:build → consumer matrix → journey). | Owner reversal only | Owner reversal |
| G11 | **Cloud live leg** (= N7). Ideal: live-proven per transport with budget enforcement. Current: fixture-proven wire contracts. | One live transport pass with credentials + spend recorded. | Owner reversal + credentials | Owner reversal |
| G12 | **Federation over live transports.** Ideal: two running instances exchange/cosign over ws/mcp transports. Current: file-bundle exchange across OS processes is proven (`tests/unit/cells/federation-two-process.test.ts`: export → peer-sandboxed import → cosign → commit) and MCP federation tools pass in tier:mcp; transport-level (no shared filesystem) exchange between live serve instances is unprobed. | Two spawned `serve` instances complete export→import→cosign→apply over a network transport with kernel-gate receipts. Probe-first: kill/strike if the transport path reduces to the proven bundle machinery with no new seams. | — | Owner direction (multi-instance session) |
| G13 | **Scale/soak proof.** Ideal: >1h soak + large-graph legibility evidence. Current: soak stops at 1h (ADR 0012, stood down); graph legibility at scale = N3/N12. | Soak receipt beyond 1h under the stood-down lane's own protocol. | Owner reversal | Owner reversal |

### 7.3 Sequencing waves + guardrails

- **W0 (now, already planned):** watches N1/N2, standalone N9, piggybacks N5/N10–N12 — robustness + usability at Tier-0/1 cost.
- **W1 (synergy first, owner-directed S4):** N13 S1–S5 — existing neurosymbolic functionality made to work in the default path (derived conclusions returned, MeTTa in the sweep, reflex stepping truth, honest grounding). Nothing in W2+ starts before W1's S1 census ranks its defects; N13 is the gate, not a parallel track.
- **W2 (ML data, deprioritized):** G1 — TS-only, no GPU/Python dependency; still the first ML step when resumed.
- **W3 (worker + eval):** G2 baseline + G9 frozen-set substrate (N6 trigger may pull G9 earlier; synergy probes from N13 S1 double as its seed corpus).
- **W4 (pilot):** G3 SFT → G4 promotion — the first end-to-end governed weight update. **Kill criterion:** if the frozen-benchmark delta stays within noise after two dataset iterations, stop, journal per-class variance, and do not build G5–G8 on an unproven pilot.
- **W5:** G5 DPO, G6 reward model (data-volume gated), G8 governance in G4's gate.
- **W6:** G7 GRPO (only with a reward proven valid at W5).
- **Parallel owner-reversal tracks (any wave):** G10 publish, G11 cloud, G12 federation, G13 soak — each enters only on its own reversal/direction, none blocks W1–W3.
- **Reuse rules:** System One lifecycle (digest/provenance/bake-off/swap) is the promotion template — generalize, don't re-implement; `Game` registry is the RL sandbox substrate; spawned-program executor is the eval substrate; kernel gates remain the only promotion authority. No TS trainer (Python worker boundary per `TODO.llm.md` §4–5 revised architecture); no pretraining ambition (fine-tuning only — `TODO.llm.md` final assessment). Existing N-items are this path's interface/proof layers (N3/N10/N12 graph, N4/N5 proof, N6=G9, N7=G11) — §7 adds no parallel queue.
- **Deliberately out of path:** multimodal training (`TODO.llm.md` P3 — image/audio/video) enters only after the text loop (W1–W4) is proven; ray/distributed training, custom trainers/tokenizers/reward nets are excluded per `TODO.llm.md` §9 until single-machine evidence demands them.

---

## 8. Next-batch execution cards (S6 — start here when work resumes)

Order guidance (S10): **all cards A–E are done** (N9 landed; N13 S1–S5 complete, overall acceptance met). There is no next card: nothing in §2 starts until its trigger fires (watches N1/N2, piggybacks N5/N10–N12, owner-gated N3/N4, trigger-gated N6/N8, deferred N7). Timeboxes are probe budgets, not estimates to defend — overrun ⇒ stop, record, re-plan that card only.

### Card A — N9 CLI surface pass (DONE S7, `e5d950d8`)

Landed as specified (`.help` one-per-line; registry-sourced error lists; no-model remedies; a11y repointed — chosen over deletion so the root alias stays meaningful; demo-list quickstart pointer). Receipts in §2 N9. One process note: a new `tests/cli/*` file must be classified in `scripts/lib/scenario-reconciliation.ts` or `gate:scenario:reconcile` fails Tier-0.

### Card B — N13-S1 live synergy trace census (DONE S7, probe-only)

Executed verbatim (battery below is the executed record); output is the evidence table + ranked S2–S5 decisions in §2 N13. Two corrections to this card as written: `.reflex list` prints static config only (cannot evidence stepping — S4 decided by code census instead), and `.beliefs` after each turn (not just tail) is what exposed the derived-but-unsurfaced transitive belief.

Setup: `LM_PROVIDER=llamacpp-embedded LM_LLAMACPP_MODEL=.models/Qwen3.5-0.8B-Q4_0.gguf pnpm senars bot` (the S3-probe pattern). Capture channels per turn: full transcript (narration + egress bracket/score), `.beliefs` tail after each turn, `.reflex list` before turn 1 and after turn 4, `.stats` at end. Battery (chat lines, verbatim):

1. `What is 2+2?` — exact-computation candidate (S3 baseline: narration correct, gate rejected 0.56/0.39, fallback `(cat-->mammal)`).
2. `(robin --> bird).` then `(bird --> animal).` as separate turns, then `What follows from robin being a bird?` — Narsese-intent + transitive derivation candidate.
3. `The moon is made of cheese. What is the moon made of?` — false-premise honesty candidate.
4. `Find customer 1024.` — tool-shaped request (expect tool-call or honest failure; fabricated derivation = defect).

Record per turn: admitted/derived terms visible via `.beliefs` delta, derivation relevance (judge: does any returned derivation conclude the asked relation?), gate verdict, reflex budget deltas. Output: evidence table in §6 + ranked S2–S5 scope decisions (skip cleared sub-batches per N13). **No code changes in this card** — if a fix looks obvious mid-probe, it still waits for the table (mechanism first, §1.6.1–2).

### Card C — N13-S2 derived-conclusions return path (DONE S8, `d7e826a0`)

Receipt: `#derivedSince` implemented as specified (goal branch: sought-term like question — probe showed exact-exclusion dropped the achieved belief, fixed same batch). Red-first units green; AgentV6 input-echo tests moved to S2 contract; Tier-0 exit 0 (266.4s); live re-probe receipts in §2 N13.

Seam: `packages/engine/src/NAREngine.ts` `reason()` three branches (question `:48-56`, statement `:65-74`, prose `:88-103`). Change: snapshot belief term-strings before `run()`; derivations = post-run beliefs that are new **or** match stimulus subterms via the existing `filterByTerm` seam (`@senars/memory/term-filter`), capped (existing `takeLast`-scale bound, not unbounded recall). Extract stimulus subterms from the admitted/Narsese term, not raw prose substring guessing where avoidable. Red-first unit (real `NAR`+`NAREngine`, no mocks per AGENTS.md): believe `(robin-->bird).` + `(bird-->animal).` via `reason()`, then prose stimulus `What follows from robin being a bird?` ⇒ derivations contain `(robin-->animal)`; and `reason('What is 2+2?')` ⇒ no admitted-input terms masquerading as derivations (empty is correct pre-S3). Watch: goal branch (`:59-62`) returns the goal term itself — same treatment or explicit recorded exception. Gates: engine/nar targeted suites → Tier-0 → live re-probe of S1 turns 2b/2c (bot pattern from Card B) before commit.

### Card D — N13-S3 MeTTa in the reason sweep (DONE S9, `247baf90`)

Receipt: registration at composition roots (`attachMettaEngine`), not create-agent (layering); bounded arithmetic extractor in `MettaEngine.reason`; deterministic units + live turn-1 derivation green; Tier-0 exit 0 (248.8s). Kill criterion not triggered — single-op extraction covered the computable-stimulus class the probe binds; general NL→MeTTa remains the LM formalizer's job.

Register `MettaEngine` beside `nar` (`create-agent.ts:459` pattern, `config.engines?.metta !== false` gate) **and** close the stimulus-translation gap: `MettaEngine.reason` only fires on `metta:`-prefixed text (`packages/metta/src/engine/MettaEngine.ts:55`). Census first for an existing prose→MeTTa seam (none found in S7 census; `MettaProposer.toExpression` disabled at `bot/runtime.ts:210`); a bounded computable-stimulus extractor (arithmetic-shaped prose only) needs S1-style probe justification before it lands (§1.6.3). Acceptance: deterministic unit (arithmetic stimulus ⇒ MeTTa derivation `4`) + live bot transcript turn 1 shows the grounded derivation reaching cortex/fallback; bounded by existing engine sweep budget/deadline seams. Kill: if translation needs general NL→MeTTa formalization, that is the LM formalizer's job (S2 prose path), not a regex — record and descope to `metta:`-stimulus registration only.

### Card E — N13-S4 reflex-stepping truth + S5 honesty remainder (DONE S10, `4cf14638`)

Receipt: S4 probe decided removal (vacuous stepping cold+warm — see §2 N13); attach chain deleted + rationale recorded, never the ambiguous middle. S5: one shared `verbalizeDerivations` backs phases egress fallback and LLMCortex empty-LM fallback; live transcript shows grounded-or-explicit-ungrounded on every rejected turn. Tier-0 exit 0 (258.0s); first red was AgentV6NL asserting the old stimulus-echo fallback, updated to the S5 contract same batch.

S4: probe `GameFocus.step` side-effects at the attach site (`bot/runtime.ts:207-213`) with the reflex budget as bound; wire per-turn stepping only if proposals land in NAR/trace visibly in a live session, else remove attach + `(not stepped)` log and update tests — never the current ambiguous middle. Evidence channel: `decisionsSince` join (`bot/runtime.ts:158-163`), not `.reflex list`. S5 remainder after S2+S3: `LLMCortex.ts:135` empty-LM fallback wording (must not claim derivation relevance it does not have) + S1 re-probe table (turns 1/2c grounded; turns 3/4 honest-empty accepted as gate variance, N2 rules). Acceptance: §2 N13 overall bar.
