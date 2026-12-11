# TODO18.md — Robustness First, Refinement Deferred (remaining-work collector)

**Source**: `TODO17.md` sessions 1–14 (COMPLETE except owner-stood-down P7; §8 tail collected here 2026-12-10)
**Status**: ACTIVE (session 5 close, HEAD `e10685d3` + this docs commit) — no scheduled work. Enter items only via their §2 trigger. R5 DONE S2; R2 executed S3; S4 census clean; S5 entered R3 on owner direction (U2 DONE, U1 probed — see §2/§6). All other items unchanged: watch, deferred, candidate, or trigger-gated.
**Policy** (inherited, unchanged): **no legacy, no backwards compatibility, no shims, no grandfathering**. Breaking changes land directly; replaced implementations are deleted in the same phase. **Every capability survives or grows** — implementations are replaced/repurposed, never silently dropped. **Owner directions (2026-12-10)**: no publishing, no tarball lane (P7 stood down); **cloud leg deferred**; **basic-system robustness first, UI refinement later**.
**Thesis**: TODO17 ended with zero scheduled work — only triggers, candidates, and stood-down lanes. TODO18 collects exactly those, with sharper entry rules so precedent does not turn into speculative work: robustness is watched continuously at Tier-0 cost, UI refinement waits for an owner-directed session with a bounded batch list, and every other item needs a named trigger before code. Effectiveness comes from *not* running expensive lanes by default: the fast lane is the gate, targeted behavioral/screenshot evidence covers touched surfaces, and full visual/publish/soak lanes stay stood down until an owner reversal names them.

---

## ▶ FRESH SESSION — START HERE

**State at S5 close** (HEAD `e10685d3` + docs commit): fast lane green (`VERIFY_JOBS=1 pnpm verify` exit 0, all steps, S5 347.1s at load 8.4); ui typecheck 0, ui unit 887/887, legibility spec green; visual baselines 86 PNGs (25 refreshed S5 with actuals inspected; 5 warm-state flaky cells named §5). S5 entered R3 on owner direction ("ready the system + improve Web UI"): U2 landed, U1 probed to mechanism (fix deferred to a bounded workspace-layout batch, §2 R3). Known residuals are listed in §2/§5 — do not rediscover them. **No scheduled remaining work**: next session starts from a §2 trigger firing, or a fresh owner direction. **Successor drafted S6**: `TODO19.md` is the live register (N1–N8: watches, named workspace-layout batch, tiering candidate + flaky bucket, chrome-truth piggyback); this file remains the historical record.

**Session protocol**:

1. `git status` clean + read §2. Nothing to do = stop there and say so; do not manufacture work.
2. Before any heavy lane: `uptime; free -m`. Load high or available RAM < ~6GB → `VERIFY_JOBS=1`; rerun a single red tier standalone before judging it red.
3. **Fast lane is the authoritative gate** (`VERIFY_JOBS=1 pnpm verify`, 22 steps). Visual screenshot suite is non-gating evidence (see §1.3) — run targeted cells for touched surfaces only.
4. **No `verify:full`, tarball, publish, or load-sensitive lanes** (owner direction; stood down §2). No soak beyond 1h.
5. Every fix: reproduction first (failing test or live probe), fix at mechanism, targeted tier green, fast lane exit 0 before commit.
6. Update this plan same-session (progress log + §2 disposition), commit code and docs separately (TODO17 precedent).

**Owner-gated, do not start without owner direction**: P7/P10 publish + Docker, tarball/`verify:full` lanes, soak >1h, cloud leg, UI refinement session, visual-suite tiering restructure.

---

## 0. Ground truth — verified at S14 close (2026-12-10), S3 additions inline

```
VERIFY_JOBS=1 pnpm verify   exit 0 — 22 steps, all tiers green (S14 baseline + final; S3 final 318.8s, tier:suites 138.6s)
bot-chat (R2, S3)           trigger fired in Tier-0 S3 run 1 (240s chat-cap exhaustion, tier:suites 317.1s); mechanism fixed + spawned assertion landed; standalone PASS 94.4s at load 8.7; live probe post-fix shows fallback streamed
ui typecheck / lint         exit 0
legibility spec (chromium)  green — overview contract (fit zoom 0.31, min node 9.3px)
visual coverage ledger      EMPTY (KNOWN_GAPS = ∅; every surface has a cell)
visual baselines            86 chromium PNGs; 8 stale-error refreshed S14, 25 refreshed S5 (actuals inspected; 5 warm-flaky named §5)
visual suite gating         NONE (not in fast lane); render-errors hard-fail since S14
flake registry              2 monitor-only entries (config:model-matrix, term-identity)
```

Honest limits (do not rediscover): registry install never proven (P10, stood down with P7); soak evidence stops at 1h (ADR 0012); cloud transports fixture-proven only (leg deferred, §2 R7); small-model variance is real (`bot-chat`, R2); firefox/webkit browsers not installed in this env (chromium only, R8).

---

## 1. Effectiveness rules (what S1–S14 proved works)

### 1.1 Evidence tiers — spend where the change is

| Tier | Lane | When |
|---|---|---|
| 0 (gate) | `VERIFY_JOBS=1 pnpm verify` (22 steps, ~5 min) | Every code batch, before commit |
| 1 (targeted) | Single-file/unit suites, legibility + smoke specs, targeted visual cells (`-g`) | Every batch touching that surface |
| 2 (suite) | Full visual suite (86 cells, serial) | Only layout-affecting batches; partial + targeted receipts acceptable under load if recorded honestly (S14 precedent) |
| Stood down | `verify:full`, tarball, publish, soak >1h | Owner reversal only |

### 1.2 Brittleness rules for UI tests

- Behavioral assertions first (legibility, smoke, DOM/state probes); a screenshot cell only where **layout itself** is the contract.
- Screenshot diffs are evidence, not verdicts: the 1% pixel budget is blind to low-contrast drift (S14: error baselines passed masked for months; pre/post-redesign graph cells passed unchanged). Inspect actuals visually before any baseline refresh; never blind `--update-snapshots` a full run.
- The visual harness serves the built `ui/dist/client`, not sources (S5 discovery: param experiments measured zero effect until `pnpm --dir ui build:test`). Rebuild `build:test` before any screenshot pass or the captures measure stale code; `ui/dist` is gitignored build output, never commit it.
- Render-errors (`No view adapter…`) hard-fail the cell (S14) — an error screenshot must never be enshrined again.
- Baseline churn is a cost signal: if a change refreshes >10 baselines, say why in the evidence table (S13/S14 pattern), or the change is probably in the wrong layer.

### 1.3 Batch discipline

Census/probe first (evidence), fix second, targeted green third, Tier-0 fourth, commit fifth — separately for code and plan docs. Small batches, deletion-dominant where cleanup is the point. Residuals are recorded, not solved speculatively (S14 graph residuals, §2 R3).

---

## 2. Remaining-work register (the whole queue)

### R1 — Monitor-only flakes: watch (default posture, near-zero cost)

`config:model-matrix` and `term-identity` stay monitor-only under the 3-strike rule (`scripts/lib/flake-registry.ts`, dated keep 2026-12-10). **Trigger**: a third in-lane reproduction of either. **Acceptance**: in-lane capture + mechanism fix (registry → fixed), Tier-0 green. No load lanes to chase them. **S3 census**: two Tier-0 runs (S3 run 1 FAIL was bot-command only, run 2 all green); `tier:nar` green throughout (272 files / 2590 tests) — no strike advanced for either entry; dated keep stands unmodified.

### R2 — `bot-chat` variance: trigger fired + executed S3; generation-wall variance remains accepted risk, watch

Was: small-model variance is real (S10 ×3 PASS 55–72s, no legibility defect reproduced). **Trigger fired S3**: Tier-0 run 1 FAIL — `bot-command.test.ts` burned the full 240s chat cap (`timeout waiting for chat completion`, test 246s) while a live probe answered in ~30s standalone. Probe + code census proved two legibility/oracle defects producing exactly this shape: (1) **product** — on egress-gate rejection, `narrateStreaming` (`packages/agent/src/phases.ts`) replaced `narrativeText` with the grounded verbalization but never streamed it; the user saw the rejected narration with a glued-on `[egress gate rejected … — falling back to grounded verbalization]` note announcing a fallback that never arrived; (2) **test oracle** — `hasReplyLine` demanded ≥4 words/line, but the probe answer `2+2 equals 4.` is 3 words and the bot-chat program contract (`response_answers: ["4"]`) expects answers as short as one word; an accepted short answer therefore exhausted the needle despite arriving. The test also discarded captured output on timeout, so the failure named neither cause nor remedy. **Landed S3** (`5b6541bd`): fallback now streams after a newline-separated bracket note (symmetric with the no-cortex path); deterministic unit reproduction in `tests/unit/core/agent-phases.test.ts` (red → green); bot test oracle corrected to presence-of-content (prompt/log/bracket lines excluded — not a cap/tolerance widening: 240s cap unchanged), timeout errors now carry the output tail, and a spawned conditional assertion requires the fallback after any egress bracket in the transcript. Evidence: unit 8/8, spawned standalone PASS 2/2 94.4s at load 8.7, live probe post-fix (`2 + 2 = 4` → bracket line → `Derivations: …` streamed), Tier-0 exit 0 (suites 317.1s → 138.6s: waits end at reply, not at cap). **Remaining watch**: pure generation-wall variance (reply genuinely >240s in-lane under load) is still possible and now self-diagnoses via the output tail; re-enter only on a reproduced stall/short-answer class with tail evidence. No rerun-to-green: run-1 FAIL recorded above at mechanism, fix proven deterministically before any green run.

### R3 — UI refinement session (entered S5 on owner direction; U2 DONE, U1 probed)

Entry taken S5: owner direction ("ready the system for usage and improve the Web UI") + fresh screenshot pass at HEAD `99076718` (targeted batches: 59 passed / 27 failed — baseline drift; see §6 S5). Bounded batches, each independently committable with targeted captures + Tier-0:

- **U2 Chrome truthfulness — DONE S5** (`e10685d3`): toolbar zoom-% lagged `cy.zoom` because the `$viewport` publish used a leading-edge-only throttle — the settle burst (`fit` → zoom-lift → `center`) kept only its first event, stranding the store at the pre-settle fit value (captures showed 10% at true zoom ≈0.41). Fixed at mechanism: both graph-viewport throttles (viewport publish, resize settle) now use the existing leading+trailing `createThrottled`; the leading-only `throttle` util and a dead import in `spacegraph-viewport` deleted. Probe post-fix: toolbar 35% at cy 0.350, 39% at cy 0.390. Also: testApi `setLayout` now calls `setActiveLayout`, so the toolbar layout select truthfully names the forced layout in captures (was always the scope default, e.g. `Cose` over a breadthfirst canvas). Notebook density pass: measure 72ch → 96ch (`.pages` + `.breadcrumb`) and nesting indent `--spacing-scale-4/3` → `2/2` — data-dense claims/derivations no longer strand in a ~40%-width column.
- **U1 Graph layout aesthetics — probed S5, fix deferred to a bounded workspace-layout batch**: mechanism measured, not guessed. Product-default boot path uses cose (belief-lens default; breadthfirst strips are harness-forced only — confirmed by default-boot screenshot). On the default canvas, claim/derivation blocks are `workspace` rects (192×64 world) sharing the cose layout designed for 30–60-world glyphs: 37–39 node pairs overlap >15% of the smaller rect, worst on chain neighbours (centres ≈122 world apart < 192 width ≈ 37% overlap). Param scaling does **not** move cose equilibrium (measured in-browser across three configs — idealEdgeLength floor at widest-node+gutter kept as it is correct at low density; gravity cut, `randomize`, iteration/cooling changes all measured no-effect on overlap count) — the packing equilibrium, not a parameter, is the mechanism. Next bounded batch (named, not started): deterministic layout for the workspace layer (thread/strip positioning like `layoutConversationThread`, extended to claim/derivation blocks) or a cose-bilkent evaluation with compounds; acceptance = overlap probe ≤ agreed budget on the derivation scenario + targeted captures + Tier-0. `idealEdgeLength` widest-node floor (`e10685d3`) prevents below-width spring targets at low node counts meanwhile.
- Out of scope unless separately ticketed: backend contracts (`core/events`, stores, ws-client) stay as-is (TODO17 R0 rule). S5 touched none of them; publish/tarball/soak stayed stood down (owner direction named UI + readiness of the running system, not release lanes; readiness evidence = `build:test` boot via the harness server across ~200 cell runs + Tier-0).

### R4 — Visual-suite tiering (candidate, owner call)

86 screenshot cells churn per layout change. Candidate shape: legibility/smoke/behavioral specs become the gate; screenshots run on-demand for layout batches. **Trigger**: owner direction (any layout batch that refreshes >10 baselines is the recurring-cost evidence). **Acceptance**: Tier-0 lane composition unchanged or explicitly re ratified; no surface loses *behavioral* proof.

### R5 — SpaceGraph single-source migration — **DONE S2** (owner-directed: use latest upstream)

Was trigger-gated (dual source: vendored pin + `github:autonull/spacegraphjs#main` tarball dep). Owner directed single-sourcing on latest `github.com/autonull/spacegraphjs7` (actively developed). Landed: submodule pin `eed8851e` → **`d67c12d8`** (255 upstream commits); pure-TS packages (`renderer`, `kernel`, `adapter`, `spacegraph-renderer`) source-aliased via pattern shims, Solid-`.tsx` packages (`shared` root/icons/menu/popover, `toolbar`, `overlays`, `export`) resolve to upstream-built dist (our esbuild cannot compile Solid JSX — `jsxDEV`); pure-TS shared subpaths (`types`, `i18n`) source-aliased; alias-generator index-root bug fixed (`rel === 'index'` root emission, both sites); dead tarball dep removed from `ui-components` (string-only usage; lockfile −51 lines). Evidence: boot probe clean (86 nodes, 0 real errors), `build:test` 0, ui typecheck 0, 3D visual cell passed at new upstream (targeted), 7 lab/studio baselines refreshed targeted (actuals inspected; chrome diff = S14 menu simplification), final `VERIFY_JOBS=1 pnpm verify` exit 0. `ui-components` own typecheck was already red pre-change (39 errors, unchanged, non-gated). Residual: warm-state churn on lab/dashboard/telemetry/3D cells across re-runs (priority floats, layout jitter) — see §5.

### R6 — Stronger embedded-model lanes (trigger-gated)

**Trigger**: R1/R4-class quality evidence (answer quality binding a real task, variance recorded per model). **Acceptance**: bench/spawned proof per model, variance class recorded, no silent model swap. **Entry evidence clarified S3**: the S3 probe's streamed fallback verbalized unrelated derivations (`Derivations: (cat-->mammal); …` for an arithmetic prompt) — recorded as a §5 residual, not a trigger: the test prompt is not a real task, and narration itself answered correctly before rejection. Re-enter when answer/fallback quality is shown binding a real (non-probe) task.

### R7 — Cloud/OpenAI-compatible live leg — **DEFERRED by owner (2026-12-10)**

Wire contract is fixture-proven; no live leg will be run or built until the owner reverses this deferral *and* provides credentials. Recorded here so it is never rediscovered as "not started, soon".

### R8 — Firefox/WebKit visual projects (trigger-gated)

Browsers not installed in this env; chromium is the proven project. **Trigger**: a multi-browser rendering question actually arises. **Acceptance**: browsers installed, one full targeted pass per project, baselines under `baselines/{firefox,webkit}/`.

### Stood down (explicit owner reversal required)

P7 publish runbook incl. TODO16 P10 + Docker (ADR 0009), tarball lane, complete `verify:full`, soak ladder >1h (excluded s11). Do not start without explicit reversal; each reversal names its own entry ticket here first.

---

## 3. Definition of done

1. Every entered §2 item lands with evidence (targeted green + Tier-0 exit 0) or is struck with journal evidence in §6. Unentered items stay named — that is success, not backlog debt.
2. Robustness posture holds at every close: clean tree, `VERIFY_JOBS=1 pnpm verify` exit 0, no unexplained in-lane failures carried silently, flake registry current.
3. No expensive lane runs without its §2 trigger: no full visual suite on non-layout batches, no `verify:full`/tarball/soak ever without reversal.
4. Deferred items (R3 until triggered, R7, stood-down list) remain explicitly deferred in the plan — never silently dropped, never silently started.

## 4. Risks, non-goals, open questions

- **Risks**: speculative UI churn without owner direction (mitigated: R3 entry rule); screenshot-suite cost creep (mitigated: §1.2 + R4); trigger items starting on vibes (mitigated: entry evidence named per item); robustness regressions hiding under a green Tier-0 (mitigated: R1/R2 watch + fresh help-only pass when a surface changes materially).
- **Non-goals**: no publish/version action; no new cognitive capability absent dogfood evidence; no big-bang UI refactor; no bar-lowering without ADR; no load-sensitive lanes.
- **Open questions**: R4 tiering shape (owner call, when triggered); U1 pair-overlap mechanism (first probe of the R3 session); whether breadthfirst strips matter outside the harness (check product-default paths before touching).

## 5. Known residuals at draft (recorded, not scheduled)

- Cose overlaps chain-neighbour workspace rects (37–39 pairs >15% on the derivation scenario; centres ≈122 world vs 192 width) — mechanism + next batch named in §2 R3 U1 (S5 probed; param scaling measured no-effect). Toolbar zoom-% lag FIXED S5 (trailing throttle).
- Lab preset-mode **Fit** select is inert (lab forces `fit` policy for presets) — pre-existing, session-local only.
- Visual suite determinism: S5 targeted batches at HEAD (86 cells enumerated): 59 passed / 27 failed initially, 25 baselines refreshed after actual inspection, rerun 23/25 green — the 3 rerun flips (`renderer-graph-3d-bootstrap`, `lab-graph-chat-timeline`, `lab-lens-desk`) plus `lab-telemetry-wall` and `lab-graph-explain` (each passed a rerun unrefreshed) are the warm-state flaky bucket (§5 below, R4 scope). Full-run evidence remains S13-grade + S14 partial + S5 targeted.
- Lab/dashboard/telemetry/3D cells carry warm-state-sensitive values (derivation priority floats, layout jitter): targeted re-runs can differ run-to-run (first 3D pass at new upstream, re-run diff) — masking/tiering is R4's scope.
- Egress fallback verbalizes whatever derivations the reason engines produced, relevance aside: S3 live probe streamed `Derivations: (cat-->mammal); (cat-->mammal)` as the grounded fallback for `What is 2+2?` (narration itself was correct, gate rejected it). Mechanism (fallback actually streams) fixed S3; derivation relevance for chat prompts is R6-trigger territory, not scheduled.

## 6. Progress log

- **Session 1 (2026-12-10)** — draft only, no code change: remaining work collected from TODO17 §8 tail + S14 residuals into R1–R8; cloud leg deferred by owner; UI refinement and visual-tiering named as trigger/candidate items; execution tiers + brittleness rules codified from TODO17 S1–S14 lessons. TODO17 is COMPLETE except stood-down P7 (now §2 stood-down list).
- **Session 2 (2026-12-10)** — R5 executed (owner-directed): SpaceGraphJS single-sourced on latest upstream `d67c12d8` (pin +255 commits), source/dist alias split by TSX content, generator root-alias bug fixed, dead tarball dep removed, 7 lab/studio baselines refreshed (actuals inspected). Boot probe clean, `build:test` + ui typecheck 0, final `VERIFY_JOBS=1 pnpm verify` exit 0. Warm-state cell churn recorded §5 (R4 scope).
- **Session 3 (2026-12-10)** — R2 trigger fired in Tier-0 census and executed; no other §2 item entered (R3/R4/R7 owner-gated/deferred, R1 no strike, R6/R8 no trigger): Tier-0 run 1 FAIL (`bot-command` 240s chat-cap exhaustion, `tier:suites` 317.1s, all other tiers green incl. `tier:nar` 2590 tests — R1 strikes unchanged); live probe (~30s standalone) + census proved egress fallback never streamed (`phases.ts`: replacement without `stream.push`, bracket glued to rejected narration) and the ≥4-word reply oracle rejects correct short answers (`2+2 equals 4.` = 3 words; program contract expects `4`). Fix `5b6541bd`: fallback streams after newline-separated bracket; deterministic unit red→green (`agent-phases` 8/8); bot oracle corrected to content presence (240s cap unchanged), timeout errors carry output tails, spawned conditional fallback assertion added. Targeted: spawned standalone PASS 2/2 94.4s at load 8.7; live probe post-fix shows bracket + streamed `Derivations: …` fallback. Final `VERIFY_JOBS=1 pnpm verify` exit 0 (318.8s, `tier:suites` 138.6s). Fallback-derivation relevance recorded §5 (R6 entry evidence clarified). No UI/visual, publish, tarball, or load lane touched.
- **Session 4 (2026-12-10)** — watch census only, no code change, no §2 item entered: clean tree at `0772d177`, load 4.4–5.5 / 12.8GB available → `VERIFY_JOBS=1 pnpm verify` exit 0 first run (325.2s; `tier:suites` 131.1s, `tier:nar` 62.8s / 2590 tests). Dispositions: R1 — third consecutive Tier-0 run with `tier:nar` green, zero `model-matrix`/`term-identity` failures, no strike advanced, dated keep stands; R2 — no needle exhaustion (suites wall in line with S3 post-fix 138.6s), generation-wall watch continues; R6/R8 — no entry evidence (no real-task quality binding, no multi-browser question); R3/R4/R7 and stood-down list untouched (owner-gated/deferred). Nothing to manufacture — stopped at census per protocol.
- **Session 5 (2026-12-10)** — R3 entered on owner direction ("ready the system + improve Web UI"); U2 DONE, U1 probed (code+baselines `e10685d3`): fresh pass at `99076718` found the harness serves built `ui/dist/client` (rebuilt `build:test` before trusting any capture — early param experiments measured stale code, voided and redone). Zoom truth: leading-only throttle stranded `$viewport` at pre-settle fit (10% shown at true 0.41) — both viewport throttles now leading+trailing `createThrottled`, leading-only util deleted; probe 35%≈0.350 / 39%≈0.390. `setLayout` syncs `setActiveLayout` (select truth in captures). Notebook measure 72→96ch + indent trim. U1: default-boot cose confirmed (breadthfirst = harness-only); overlap probe 37–39 pairs, chain centres ≈122 world vs 192-wide workspace rects; cose param scaling (ideal/gravity/randomize/iterations) measured no-effect ×3 configs in-browser — mechanism = packing equilibrium; widest-node `idealEdgeLength` floor kept, deterministic workspace-layout batch named §2 R3. Baselines: 27 stable failures enumerated (59 passed), actuals inspected per family (notebook measure, lab/studio chrome drift, layout/chat — all coherent current UI), 25 refreshed targeted; rerun 23/25 green with 3 warm flips (`renderer-graph-3d-bootstrap`, `lab-graph-chat-timeline`, `lab-lens-desk`) + `lab-telemetry-wall`/`lab-graph-explain` pass-on-rerun = flaky bucket §5 (R4 scope, suite non-gating). Legibility spec green, ui typecheck 0, ui unit 887/887, final `VERIFY_JOBS=1 pnpm verify` exit 0 (347.1s, load 8.4). Readiness = harness-server boot across ~200 captures only; publish/tarball/soak untouched (stood down).
- **Session 6 (2026-12-10)** — successor drafted, no code change: `TODO19.md` collected from this plan's §2/§5 at S5 close (watches N1/N2, named workspace-layout batch N3, tiering candidate + warm-flaky bucket N4, chrome-truth piggyback N5, trigger/deferred tails N6–N8). This plan is COMPLETE as a live register — no scheduled work remained at S5 close (§3 definition of done met: R2/R3-U2 landed with Tier-0 evidence, R5 DONE S2, R1/N-watches green, deferred items explicitly carried to TODO19, never silently dropped). Next session starts from `TODO19.md` §2 or a fresh owner direction.
