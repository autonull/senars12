# TODO22.md — Successor to TODO21 (reconsolidated remaining work)

**Origin**: successor to `TODO21.md`, frozen at S114 (Batches 1–18, Sessions 91–114 retained there as history — do not append). TODO21 reached 98KB with per-session history accreting inside inventory lines; TODO22 carries only current state + remaining work, one line per item, each with its entry trigger. **Priority decisions (S115, owner)**: §1.2 remainder stays owner-gated (status quo); tarball/user-journey leg stays deferred; **F re-evaluation opens now** (the one active queue item); evidence lanes trim to mechanism batches; hide-unconfigured-keyed-tools keeps its repeated-rows trigger. Protocol §3 inherited; lean pacing retained.

**Current state (S116 close)**: Tier-0 exit 0 (185.4s; suites 82.4s bound by bot-command live chat, examples 16.8s); `pnpm gate:check` green. Last complete `verify:full` S111 (1395.6s, 43 steps — all green except `tier:user-journey`, the deferred stale-tarball leg; demo 77/77, e2e 88/88, suites-live in-lane). Gate corpus 379 rows / 323 labelled / 317 surfaced; `stem+discourse` live incumbent still adopted-best (211 vs 208 discourse/numword, seed balanced 0.625 unchanged, London guard intact). Battery cumulative 280 harvest items, 0 system-wrong (S114: 9 correct / 8 empty / 1 honest; empties predominantly the §1.2 egress class). Latest code batch: Batch 19 (S116, scripts-layer unification — `scripts/lib/core/live-run.ts` + `pool.ts`; see §2.6). Queue: F re-evaluation (below); everything else owner-gated/deferred/demand-gated or standing.

## 1. Queue (priority order)

1. **F re-evaluation — assessed S117; Batch 20 scoped (below).** Assessment (`730e1dbf0`): `pnpm ui:gate` unit 897 passed, golden chromium 3/3 (operate/ask/why/steer + scenario replay + derivation trace all green on the real app; lane now Chromium-only by config, owner S118 — firefox/webkit projects removed, executables absent in this env). Fresh captures (`ui/screenshots/f-reval-s117-*.png`) vs the showcase goal (stranger sees reasoning): the loop works — inspector shows term/truth/proof entry, explain overlay renders the derivation record — but first paint fails legibility: (G1) default framing leaves the graph a tiny cluster at 50% zoom with clipped overflow cards at the left edge; (G2) persistent `Unsupported channels: size` chip bottom-left — graph-3d declares `size` (`renderer-defs.ts`) yet the viewport warns unsupported (`spacegraph-viewport.ts` checkUnsupportedChannels vs the SG surface); (G3) minimap renders as a garbled cyan blob; (G4) explain overlay stacks over the inspector with truncated window titles. **Batch 20 scope (one bounded batch, Chromium only): default-surface first-paint legibility** — fit/framing on load so the seeded graph fills the frame, no clipped overflow panes; resolve the size-channel seam (apply it in the viewport or stop declaring/mapping it for graph-3d — warning chip gone either way); minimap legible or hidden; explain overlay docked without inspector overlap + untruncated titles. Verify: ui:gate chromium golden + fresh captures reviewed. Re-evaluate again before any further visual lane (TODO19 S18 bound stands). Parked inside F until Batch 20 closes: visual-suite tiering (TODO19 N4), non-Chromium browsers.
2. **§1.2 egress-gate acceptance remainder — owner-gated, stays gated (owner S115).** The named defect class: correct narration vetoed by the grounding gate (scores ~0.35–0.69), user gets the fallback. Live rule is `stem+discourse` (Batch 16); deterministic sweep space exhausted at current corpus (S108 mined pool killed S113: +6 full / +1 fresh). No entry named: corpus grows passively via mechanism-batch harvests; any future challenger needs a fresh ≥2-row margin over the incumbent **on post-mining rows**, seed-first, London guard. Reopening beyond that = owner names the entry (learned head stays behind the unchosen G gate, §3).
3. **Tarball / user-journey fresh-stage leg — deferred (owner S115, reaffirmed).** Owner-deferred since S101 "until the system is completely developed"; `tier:user-journey` remains red on the stale staged tarballs (116/119 shape) and is the only known red step in `verify:full`. Entry = owner reversal; scope then: rebuild stage fresh, run the tier, fix fallout at seam. Publishing itself stays deliberately un-taken (H decision unchanged).

## 2. Remaining inventory (one line each; entry = trigger)

### 2.1 Latent defects
- None recorded. Census zero since Batch 7 (S99); new latents enter only on reproduced evidence.

### 2.2 Deferred (owner reversal names the entry)
- Generative training stack as a whole (G not chosen in TODO21 §2; worker stood down; learned head behind it).
- Publishing/distribution; cloud live leg (credentials + spend); soak beyond 1h.
- Larger-than-bundled local models — only via battery/standard evidence.
- Bing junk-result relevance fix — reversal = audit/harvest evidence naming junk results (S108 census: no deterministic token floor separates junk from relevant).
- Hide unconfigured keyed tools (explicit `tavily_search` choice without a key wastes a turn) — reversal = repeated `tavily:1`-class rows in `pnpm search:audit`; still 1 row (S112), bing chosen on every search arm S112–S114.

### 2.3 Demand-gated
- Exact-shape extensions (roots, powers, word-thousands, spoken decimals) — enter only on battery demand evidence; absent demand they stay honestly ungrounded.

### 2.4 Standing lanes (trimmed cadence, owner S115)
Run at **mechanism batches** (narration/gate/behaviour change) or when a defect investigation needs live evidence — not per session. Quiet sessions close with Tier-0 + gate:check only.
- **Battery** (`pnpm battery:realistic --server … --corpus`, chunked per item, isolated state): 18 items; record correct/wrong/empty/honest + failure class per item; cumulative item count + 0-wrong watch in the session log. Latest: S114 9/0/8+1 honest, cumulative 280/0-wrong.
- **Integration ladder** (`pnpm demo:integration --server …`): deduction / arithmetic / exact-arithmetic / memory-cross-session, full vs raw vs ablate arms; note invalid arms (none since Batch 28 mechanization) and wall timeouts separately from outcomes.
- **Demo presenter** (`pnpm battery:realistic --demo --server …`): word-form, percent, premise-deduction, false-premise; re-verify when narration/gate behaviour changes.
- **Search audit** (`pnpm search:audit`, offline over saved reports): search-backed correct counts, provider-zero rows; feeds §2.2 triggers above.
- **Gate corpus eval** (`pnpm gate:corpus:eval`, offline): incumbent check on the grown corpus; adoption only under §1.2 rules.
- **`verify:full` re-take**: fold into the next mechanism wave close (last: S111). Expected sole red: `tier:user-journey` (item 3).

### 2.5 Routine watches (folded into every Tier-0 close)
- **Server-death**: shared llama-server dies under memory pressure / agent-server restart. Protocol: `setsid`-detached server (PPID 1), per-item health checks in chunked harvests; invalid arms excluded + rerun once, reports/corpus of struck arms deleted, never tabled. Last strikes: S112 ×2.
- **Load strikes**: full-lane timeouts under parallel load — record, rerun, root-cause only on in-lane reproduction (standalone/mechanism check before classifying; S111 lesson).
- **Suites duration**: bound unchanged (bot-command live chat test); examples tier second. No speed candidates queued (spawned-program concurrency evaluated-not-taken S106).

### 2.6 Architecture backlog (audited S116)
- **Scripts layer — unified (Batch 19)**: live-benchmark prologue + bounded pool deduplicated into `scripts/lib/core/`; alias tables regen on new core files.
- **Package graph — audited, consolidation NOT attempted**: 80 workspace packages (packages/* + ui/observe/ui-contract); top internal fan-out `@senars/bin` 45 deps, `@senars/agent` 44, `@senars/nar` 31, `@senars/facade` 27 — most packages export exactly 2 entry points (.` + `./boundary`). Wholesale merging is a named future batch of its own (entry: dedicated wave + `verify:full` + capability-manifest/alias/tsconfig regen; risk is churn across exports/capability/architecture gates, not behaviour). No package merge without that entry — incremental seams (shared helpers at the scripts/observe layer) preferred meanwhile.
- **Legacy root `src/`** (2 files: `index.ts` barrel + `bin/senars.ts` shim) — retained as-is; removal only with its consumer census.

## 3. Protocol (inherited, condensed)

Reproduce before fixing · fix at the mechanism seam · targeted hermetic green (red first) per batch · Tier-0 exit 0 per wave · code, evidence, and docs committed separately · nothing manufactured — battery/ladder evidence generates entry evidence for fixes · anti-pattern guard: items are application classes and outcomes, never enumerated phrasings · deterministic candidates only while G stays shut · core TypeScript only.

## Progress log

- **Session 118 (2026-12-14)** — UI lane Chromium-only (owner directive, `e345b6066`): `ui/tests/playwright.config.ts` projects unconditional chromium (was 3-browser local / chromium-only CI); golden 3/3 (26.7s; one operate-reasoner load-flake timeout, rerun clean), ui typecheck + gate:check green.

- **Session 117 (2026-12-14)** — F re-evaluation executed (queue item 1): ui:gate unit 897 green, golden chromium 3/3; fresh default-surface captures via a temporary golden-fixture spec (deleted after capture, pngs kept as evidence `730e1dbf0`). Verdict: reasoning loop showcase-capable (inspector + proof overlay work on the real app) but first paint illegible — G1 framing/clipped panes, G2 size-channel warning vs declared capability, G3 garbled minimap, G4 explain/inspector overlap. Scoped as Batch 20 (one bounded Chromium batch, §1 item 1). No code change.

- **Session 116 (2026-12-14)** — Batch 19 (`0602e935c`, architecture unification, owner directive "freely refactor / unify and repurpose"): audit found the scripts layer carrying copied infrastructure — 4 live benchmark scripts duplicated arg parsing + model/server resolution + provider env + report writing; `verify.ts` and `examples-check.ts` each grew a bounded worker pool. Unified into `scripts/lib/core/live-run.ts` (flagArg/hasFlag/liveRun/writeJsonReport/modelEnv; three modes preserve byte-identical exit-2 messages and default report paths) and `scripts/lib/core/pool.ts` (runBounded, declaration-ordered). Alias tables regenerated. Capability retained: typecheck clean, exit-2 paths byte-identical, embedded smokes green (battery word-form + corpus, integration arithmetic), examples 5/5, Tier-0 exit 0 (185.4s), gate:check green (after alias regen). Package-graph audit recorded §2.6 — wholesale package consolidation deliberately not attempted without its own dedicated wave entry. F re-evaluation (queue item 1) untouched.

- **Session 115 (2026-12-14)** — TODO22 drafted (owner direction): TODO21 frozen as history at S114 (98KB; batch narratives + per-session accretion buried the inventory). Priority decisions recorded above: §1.2 stays gated, tarball stays deferred, F re-evaluation opens, evidence lanes trim to mechanism batches, keyed-tools trigger kept. No code change.
