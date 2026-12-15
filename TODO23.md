# TODO23.md — Successor to TODO22 (remaining work only; queue empty)

**Origin**: successor to `TODO22.md`, frozen at S148 (Batches 19–46, Sessions 115–148 retained there as history — do not append). TODO22 accreted closed-queue detail and per-batch census history inside inventory lines; TODO23 carries only current state + remaining work, one line per item, each with its entry trigger. Closed items (§1.1–1.2 visual/F lanes, §2.1 typecheck gap, package-graph waves) are compressed to pointers into frozen TODO22. **Priority decisions carried unchanged (owner S115)** — this reconsolidation takes no reprioritization: §1.2 remainder stays owner-gated; tarball/publishing stays deferred; evidence lanes trim to mechanism batches; hide-unconfigured-keyed-tools keeps its repeated-rows trigger; F re-evaluation guard stands before any further visual lane. Protocol §3 inherited.

**Current state (S150 close)**: Tier-0 exit 0 (248.4s); `gate:check` green (19 lanes). `verify:full` last taken S146 on a fresh publish stage (1690.0s, 42/43 — sole red a classified load strike, standalone PASS; `tier:user-journey` 113/113 and `gate:check` green in-lane). Batches 42–47 tooling-only (refs:scan census + generated-freshness waves + parser-generator reproducibility); no mechanism batch since the S119–120 visual lanes, so no standing evidence lane is due. Evidence state S127 stands: battery cumulative 316/0-wrong, integration full 4/4, demo 2/4; gate corpus 447/381, incumbent holds + fresh tie 40/64 (no §1.2 challenger); search audit tavily:1 (trigger unmet). Queue: nothing active — the sole queue item is owner-gated; everything else is deferred, demand-gated, standing, parked, or watch-only below.

## 1. Queue (priority order)

1. **§1.2 egress-gate acceptance remainder — owner-gated, stays gated (owner S115).** Defect class: correct narration vetoed by the grounding gate (scores ~0.35–0.69), user gets the fallback. Live rule is `stem+discourse` (Batch 16); deterministic sweep space exhausted at current corpus (S108 mined pool killed S113: +6 full / +1 fresh). No entry named: corpus grows passively via mechanism-batch harvests; a future challenger needs a fresh ≥2-row margin over the incumbent **on post-mining rows**, seed-first, London guard. Reopening beyond that = owner names the entry (learned head stays behind the unchosen G gate, §3). Fresh-slice checks: S123 tie 20/33 all contenders; S127-only tie 20/31, post-mining combined tie 40/64 — gate stays shut. (History: TODO22 §1.3.)

## 2. Remaining inventory (one line each; entry = trigger)

### 2.1 Deferred (owner reversal names the entry)
- Generative training stack as a whole (G not chosen in TODO21 §2; worker stood down; learned head behind it).
- Publishing/distribution; cloud live leg (credentials + spend); soak beyond 1h. (Tarball/user-journey leg itself resolved S124 on fresh stage — TODO22 §1.4.)
- Larger-than-bundled local models — only via battery/standard evidence.
- Bing junk-result relevance fix — reversal = audit/harvest evidence naming junk results (S108 census: no deterministic token floor separates junk from relevant).
- Hide unconfigured keyed tools (explicit `tavily_search` choice without a key wastes a turn) — reversal = repeated `tavily:1`-class rows in `pnpm search:audit`; still 1 row (S127: tavily 1, bing 37 rows/13 correct; duckduckgo 7 empty rows noted — not the trigger class).

### 2.2 Demand-gated
- Exact-shape extensions (roots, powers, word-thousands, spoken decimals) — enter only on battery demand evidence; absent demand they stay honestly ungrounded.

### 2.3 Standing lanes (trimmed cadence, owner S115)
Run at **mechanism batches** (narration/gate/behaviour change) or when a defect investigation needs live evidence — not per session. Quiet sessions close with Tier-0 + gate:check only.
- **Battery** (`pnpm battery:realistic --server … --corpus`): 18 items, correct/wrong/empty/honest + failure class; cumulative 316/0-wrong. Latest S127: 13/0/4+1honest.
- **Integration ladder** (`pnpm demo:integration --server …`): full vs raw vs ablate arms. Latest S127: full 4/4, raw 1/4, ablate 2/4; no invalid arms.
- **Demo presenter** (`pnpm battery:realistic --demo --server …`): word-form, percent, premise-deduction, false-premise. Latest S127: word-form+percent correct; premise-deduction empty-answer + false-premise no-refutation (egress-class variance).
- **Search audit** (`pnpm search:audit`, offline): feeds §2.1 triggers. Latest S127 (212 reports/365 items; tavily:1 — trigger unmet).
- **Gate corpus eval** (`pnpm gate:corpus:eval`, offline): adoption only under §1 rules. Latest S127: 447 rows; incumbent holds (251 vs 248/248/243 on 381 surfaced), fresh slices tie (20/31, combined 40/64) — no ≥2 challenger.
- **`verify:full` re-take**: fresh publish stage first (stale stage reds are not regression signals), then `pnpm verify:full`; expected reds none deterministic, load strikes possible in-lane (§2.4). Last S146 (1690.0s, 42/43).

### 2.4 Routine watches (folded into every Tier-0 close)
- **Server-death**: shared llama-server dies under memory pressure / agent-server restart. Protocol: `setsid`-detached server (PPID 1), per-item health checks; struck arms excluded + rerun once, reports/corpus deleted, never tabled. Last strike S127 ×1.
- **Load strikes**: record, rerun standalone, root-cause only on in-lane reproduction (S111 lesson). Incident chronology: TODO22 §2.5 (frozen).
- **Suites duration**: bound unchanged (bot-command live chat test); examples tier second. No speed candidates queued (spawned-program concurrency evaluated-not-taken S106).

### 2.5 Architecture backlog
- **Peggy parser** — reproducible (Batch 47): `peggy@5.1.1` pinned as a devDependency, `scripts/regenerate-peggy.ts` replaces the `npx`-fetching shell script and regenerates `peggy-generated.cjs` byte-identically, `terms:peg:generate:check` gated in the check group. No remaining work; a peggy bump surfaces as a committed artifact diff.
- **Parked inside F** — visual-suite tiering (TODO19 N4); non-Chromium browsers. Entry: F re-evaluation guard (re-evaluate F before any further visual lane, TODO19 S18 bound stands) + owner direction. (Closed F/visual history: TODO22 §1.1–1.2.)
- **Legacy root `src/`** (2 files: `index.ts` barrel + `bin/senars.ts` shim) — load-bearing, retain (consumer census S122: published `senars` barrel + `@senars/core` alias target, 39 importing files; bin shim behind package.json `bin`). Entry: removal/repoint only inside a future owner-named package-graph consolidation wave.
- **Package graph** — waves landed (Batch 24 S124, 25 S125, 26 S126; 84→75 dirs); wave-2 candidates exhausted, top fan-out (bin/agent/nar/facade) unchanged. No remaining named candidates; new entries only via census evidence at a future seam. (History: TODO22 §2.6.)
- **Scripts layer** — unified (Batch 19); `scripts/lib/core/` is the home for shared prologue/pool logic, alias tables regen on new core files. No remaining named work.
- **Seam status** — the incremental tooling seam (census/freshness/reproducibility, Batches 42–47) is closed: every committed generated artifact now has a `--check` lane, every generator is reproducible from the lockfile, and the root config surfaces are censused. No named candidates remain; the next entry comes from an owner-named wave (§1), battery/audit evidence (§2.1–2.2 triggers), or a defect found in a standing lane (§2.3) — do not manufacture tooling work to fill a quiet session.

## 3. Protocol (inherited, condensed)

Reproduce before fixing · fix at the mechanism seam · targeted hermetic green (red first) per batch · Tier-0 exit 0 per wave · code, evidence, and docs committed separately · nothing manufactured — battery/ladder evidence generates entry evidence for fixes · anti-pattern guard: items are application classes and outcomes, never enumerated phrasings · deterministic candidates only while G stays shut · core TypeScript only.

## Progress log

- **Session 149 (2026-12-15)** — TODO23 drafted (this file; successor to TODO22 frozen at S148): remaining work reconsolidated one-line-per-item with entry triggers; closed queue/history compressed to pointers into frozen TODO22; owner S115 priorities carried unchanged — no reprioritization taken. TODO22 freeze banner added. No code change. Verified: gate:check exit 0 (18 lanes; typecheck lane required `NODE_OPTIONS=--max-old-space-size=8192` this run — unbounded tsc SIGKILLed by kernel OOM under ambient host pressure (session cgroup oom_kill counter), bounded standalone PASS 19s, classified env strike per §2.4, not a code defect). Queue unchanged (sole item owner-gated).
- **Session 150 (2026-12-15)** — Batch 47 (`6ca10a8f7`, peggy generator reproducibility; entry: §2.5 — the S148 deferral, sole remaining §2.5 work item): root cause was dependency-level, not the grammar — `terms:peg:generate` shelled out to `npx peggy`, absent from devDependencies and the lockfile, so every regen fetched whatever the registry served and no freshness lane was possible. Fix at the seam: `peggy@5.1.1` pinned (exact, matching the committed artifact banner) + `scripts/regenerate-peggy.ts` replacing `scripts/regenerate-peggy.sh` — emits via `peggy.generate({output:'source', format:'commonjs'})`, writes on regen, and under `--check` compares generated vs committed bytes reporting the first diverging line; `terms:peg:generate:check` wired into the check gate group (18→19 lanes). Red first: content tamper → exit 1 (first diff line 2272), deleted artifact → exit 1; regen write reproduced the committed file byte-identically (67350 B, no worktree diff on the artifact). Regenerated artifacts moved only for the renamed script (alias tables +2 entries each, capability inventory +1 script — explanatory, no unexplained churn). Verified: `pnpm install --frozen-lockfile` clean, gate:check exit 0 (19 lanes), Tier-0 verify exit 0 (248.4s, all steps green). verify:full not re-run (tooling-only; last S146). Queue unchanged (sole item owner-gated).
