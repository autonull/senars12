# TODO21.md — Successor to TODO20 (egress-gate acceptance first; owner-chosen areas A–F + H)

**Origin**: successor to `TODO20.md` (complete: E-queue executed S58; hardening batches to Batch 58 / S90). Owner direction (2026-12-13): draft the successor starting from all remaining work, then choose the focus areas. **Decisions (S91–S92, planning phase complete): owner chose areas A, B, C, D, E, F, H (§2 queue order, each grilled); G (training stack / learned head) not chosen — remains dormant, Python worker stays stood down. Pacing: lean mode (larger batches, Tier-0 per wave — §3).** Core TypeScript only (inherited).

**Current state (S90)**: Tier-0 exit 0 (260.0s first run); `pnpm gate:check` fully green (remainders closed Batch 57); battery 154 cumulative items, 0 system-wrong, posture sealed S49; integration ladder differentiates on all four rows (memory 4/4 vs 0/4 ablated, deduction 2/3 correct + 3/3 grounded, exact-arithmetic grounded); demo presenter standing. Calibration sealed S49 (every-token entailment baseline live; 149-row corpus / 116 surfaced preserved, S59 re-eval baseline 73%, adopted none).

## 1. Remaining work — all rough edges (inventory, nothing queued yet)

### 1.1 Trigger-gated latent defects (recorded, conditions unmet)

- **Lemma-promotion overlap**: raw-interval `promote()` ticks can overlap in shape, but `createLemmaFromCandidate` does no real async work, so no tick can interleave mid-pass today (adjudicated S88/Batch 56). Trigger: first real `await` inside candidate creation → migrate to the `periodic` substrate (Batch 55 pattern).
- **Surface-repl `createReadline` EOF**: resolve-only question adapter (`packages/surface/src/cli/repl.ts`) — the same EOF-hang shape Batch 58 fixed in PreferenceCollector; its consumer `runREPL` already expects an `EOF` rejection the adapter can never produce. Zero shipped callers (not exported, grep census S90). Trigger: first shipped caller → reject on close, or migrate to `node:readline/promises`.
- **Observe-lane tick harness**: ui-recorder keyframe ticks (`observe/src/ui-recorder.ts:60`) and tour-controller marks (`observe/src/tour-controller.ts:70`) float async work into `#captureKeyframe`'s internal try/catch — safe by construction (narrowed S79/Batch 47), but no hermetic page-mock harness exists to prove it. Trigger: build the harness, or accept internal-catch safety as the recorded proof.

### 1.2 The one demonstrability defect (sealed — owner-gated)

- **Egress-gate acceptance**: the biggest named failure class across battery and ladder — correct, sometimes tool-backed narration is vetoed by the grounding gate (scores 0.40–0.69) and the user gets `No grounded derivations available.` instead. S58+S59 bundle-audited tally: correct 8 / wrong 0 / empty 5 — the 5 empties are predominantly this class; memory-ladder variance is the same seam (recalled-episode narration accepted or not). Calibration was sealed S49 (deterministic every-token baseline; anti-correlated head documented S31; seed-first adoption criteria killed every candidate family tried: tau-coverage, gate-OR combinations, stemming). Reopening requires the owner to name the entry (learned head on the preserved corpus, or a materially larger corpus — see §2-A).

### 1.3 Standing evidence lanes (health checks, not defects)

- **Battery** (item 2): 154 items, 0 system-wrong; each live harvest also grows the gate corpus. Search-backed conversions are provider variance, not credited (S42 directive stands).
- **Integration ladder** (item 6): re-run at mechanism batches; rates recorded under TODO20 item 6.
- **Demo presenter** (item 4): re-verify when narration/gate behaviour changes.

### 1.4 Routine watches (folded into every Tier-0 close)

- **Server-death**: shared llama-server dies under machine memory pressure; invalid arms are excluded + rerun once, never corrected into tables (mechanized Batch 28; bundle audit required per arm).
- **Load strikes**: full-lane timeouts under parallel load (S89 `tier:unit` instance: standalone 2.2s/1.5s green) — recorded, rerun, root-cause only on in-lane reproduction; budget arithmetic before reruns (S62/S63 lesson).
- **Bot generation-wall class** and **suites duration** (~140–150s of the ~260s Tier-0): needle-cap waits + live generation dominate; no code-side cost proven since the E1 profile (S58).

### 1.5 Deferred (one line each; owner reversal names the entry)

- Generative training stack as a whole (worker, pilot, preference tuning, learned reward, online RL, governance): dormant; reversal = owner names the worker entry first, with its kill criterion.
- Publishing/distribution; cloud live leg (needs credentials + spend); soak beyond 1h.
- UI/visual work (default-surface swap, visual-suite tiering, other browsers): parked since TODO19 S18.
- Larger-than-bundled local models: only via battery/standard evidence.
- Web-search thread beyond the built fixes (S38 failover-on-empty + keyless Bing, S41 10s chain budget): parked: search-crutch audit of battery items, Bing junk-result relevance, provider-zero handling. Reversal = owner names the audit entry.

### 1.6 Demand-gated (no demand)

- Exact-shape extensions (roots, powers, word-thousands, spoken decimals — TODO20 item 5): enter only on battery demand evidence. Absent demand they stay honestly ungrounded, never wrongly grounded.

## 2. Focus areas (owner-chosen + grilled S91–S92 — queue order by evidence and cost)

1. **A. Egress-gate acceptance** (§1.2) — first. The only remaining defect with direct battery evidence (§1.2). **S92 decisions:** wrong-answer tolerance is **configurable** (the posture becomes a config surface; default = current strict 0-wrong, and any loosening is an explicit config act, never a silent drift); the **pre-registered adoption criteria stand** (seed-first, ≥2-row margin, London guard — owner deferred to the recommendation S92, revisit only at a specific adoption moment); corpus grows via **paired live harvests** (bundle-audited, §1.3/B runs append with `--corpus`); **deterministic candidates only** (learned head stays behind the unchosen G gate); success = **criteria only**, no numeric targets. Entry: offline candidate sweep on the preserved corpus (the parked Batch 1 draft — discourse-missing family, `git stash pop` — is the first wave's candidate set, measured under the criteria above). If no candidate meets criteria, record the kill and stop.
2. **C. Robustness completion** (§1.1) — lemma-promotion migration onto `periodic` as insurance, and the observe page-mock harness + tick-settle proofs (ui-recorder/tour-controller). The surface-repl adapter is **not** fixed or deleted standalone: it **rolls into F** (owner S92) — its EOF contract gets implemented (or the adapter replaced) as part of the new serve UI surface. Done when the S90 census reads zero recorded latents outside F's scope.
3. **D. Verification speed & stability** (§1.4) — fresh E1-style profile first (the S58 profile is stale); then **trim duplicate live legs** across suites/battery/model-benchmark subsets. **Wall-time target: as low as achievable, with any excluded parts saved into the extended lane** (`pnpm verify:full` stays the complete-coverage lane; the fast lane may shed duplicates, never silently). Done when: before/after timing recorded and excluded parts provably still run under `verify:full`.
4. **E. Search quality** (§1.5) — **search stays in the product path as-is** (owner S92); the search-crutch audit is retained as **measurement hygiene only** (offline, on saved transcripts — benchmarks still do not credit search-backed conversions, S42). Providers: keyless chain (S38/S41) **plus user-supplied API-key support** (Tavily/Brave code exists; keys via user env/config, never project spend — consistent with H's $0). Relevance fixes (Bing junk, provider-zero) land only on audit/harvest evidence.
5. **B. New application classes** (§1.3) — **all five standing candidates chosen (S92): multi-step tool use, longer multi-turn (5+ turns), planning depth, summarisation depth, coding-help depth.** Evidence: **one bundle-audited harvest each** (invalid arms rerun once), **evidence-only** (no pass floors — floors stay with the bot suites). Pair harvests with A's corpus growth (`--corpus`) where live runs coincide.
6. **F. UI/visual unpark** (§1.5) — **first surface: serve web UI default surface** (the parked default-surface swap); **goal: demo/video showcase quality** (what a stranger sees must show the reasoning); **one named batch, then re-evaluate** before any further visual lane opens (TODO19 S18 bound, owner S92); **Chromium only** for the first surface. The surface-repl adapter rolls into this work (§2-C). Entry condition (named surface + bound) is satisfied by this decision; the batch scope gets written at entry.
7. **H. Productization** (§1.5) — **grilled and decided S91**: balanced CLI + library surfaces (CLI for end users, the first user; `@senars/*` packages for developers) with **npm publishing and tarball distribution deferred indefinitely** (owner S91 — packaging prepares, nothing publishes); model is **bring-your-own local** (user's llama-server + Gemma, current `fetch:model` path) behind a **guided setup command** (detect the server, offer the model fetch, print plain fixes for what is missing — setup UX is part of H, not docs-only); **Linux-first** (macOS/Windows are named follow-ups, not launch blockers); **$0 cloud spend** — no cloud leg, no hosted inference, credentials lane stays parked until a later explicit decision; support is **best-effort open source**, stated plainly to users; **license unchanged** (repo AGPLv3 terms carry over). Done when: a clean Linux machine installs from source/a private channel and reaches a first grounded answer through guided setup alone, with CLI and library surfaces balanced (exports/types/docs) and the publishing step still deliberately un-taken.

**Not chosen: G. Training stack / learned head** — remains dormant (§1.5). Reversal = owner names the worker entry first, with its kill criterion; the learned-head calibration sub-item stays behind that same gate.

## 3. Protocol (inherited from TODO20, distilled; pacing owner-decided S92)

Reproduce before fixing · fix at the mechanism seam · targeted hermetic green per batch · **Tier-0 exit 0 per wave, not per batch** (lean mode S57: larger batches, fewer Tier-0 runs; a wave closes with one Tier-0) · code and docs committed separately · watches folded into the wave close · nothing manufactured — battery/ladder evidence generates entry evidence for fixes · anti-pattern guard: items are application classes and outcomes, never enumerated phrasings or shapes.

## Progress log

- **Session 92 (2026-12-13)** — planning phase completed (owner: back to planning after Batch 1 was started): F grilled (serve web UI default surface, showcase-quality goal, one bounded batch then re-evaluate, Chromium only); A grilled (tolerance configurable with strict default, pre-registered criteria stand by owner-deferred recommendation, paired-harvest corpus growth, deterministic only, criteria-only success); B grilled (all five classes, one harvest each, evidence-only); D grilled (wall as low as achievable with excluded parts saved to `verify:full`, trim duplicate live legs); E grilled (search stays in product path, keyless + user-supplied API keys); C grilled (surface-repl rolls into F); pacing decided (lean: larger batches, Tier-0 per wave). Batch 1 (area A discourse adoption) **parked uncommitted** in `stash@{0}` (resume: `git stash pop`, then Tier-0 + commit as the first wave) after a `tier:suites` CUDA-OOM strike (standalone green). No code committed this session.
- **Session 91 (2026-12-13)** — TODO21 drafted and decided (owner direction): §1 inventories all remaining work from TODO20's records (trigger-gated latents, the sealed egress-gate defect, standing evidence lanes, watches, deferred, demand-gated); owner chose focus areas A–F + H in queue order (§2), G not chosen (training stack remains dormant, learned head behind the worker gate). No code change; TODO20 state unchanged (Tier-0 exit 0, S90); pointer added there. Productization grilled S91 (two rounds): balanced CLI+library with npm publishing/tarball deferred indefinitely, end users first, BYO local model behind a guided setup command, Linux-first, $0 cloud, best-effort OSS, AGPL unchanged (§2-H).
