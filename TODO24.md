# TODO24.md — Next development: neural training, capability evaluation, grounding acceptance

**Origin**: successor to `TODO23.md`, frozen at S152 (Batches 42–48, Sessions 149–152 retained there as history — do not append). TODO23 closed the incremental tooling seam and left an empty queue; TODO24 opens the next development phase from a whole-codebase assessment (README/docs, `TODO.llm.md`, package/test inventory). Carried gates, deferred items, standing lanes, watches, and architecture pointers remain in force unless a queue item below explicitly supersedes them.

**Current state (S154 close)**: Tier-0 exit 0 (255.0s retake after one classified load strike; standalone PASS); `gate:check` green (19 lanes). `verify:full` last taken S146 on a fresh publish stage (1690.0s, 42/43 — sole red a classified load strike, standalone PASS; `tier:user-journey` 113/113 and `gate:check` green in-lane). No mechanism batch since the S119–120 visual lanes. Evidence state S127 stands: battery cumulative 316/0-wrong, integration full 4/4, demo 2/4; gate corpus 447/381, incumbent holds + fresh tie 40/64; search audit tavily:1 (trigger unmet). Codebase: 75 package dirs, 2611+ tests, 19-lane check gate, trusted kernel + provenance + kernel gates, System One judgment manifold (19 heads, digest-pinned, calibrated), System Two NAL/MeTTa, dialogue/distillation flywheels, RLFP, governance/shadow execution, CLI/bot/UI/lens/protocol, guided local-model setup.

## Strategic assessment

**Strengths to build on:** SeNARS already captures trustworthy experience (dialogue turns, reactions, RLFP rewards, derivation traces, frozen eval discipline), governs mutations, and verifies architecture with hermetic falsification benches. The kernel and tooling seam are mature.

**Highest-value gaps:**

1. **No neural training engine.** SeNARS can tune knobs and train small decision heads, but cannot turn RLFP/dialogue experience into updated generative-model parameters (`TODO.llm.md` identifies this as the central gap). This blocks the strongest self-improvement claim: learning how to act from verified experience.
2. **Capability evidence is narrow.** Standing evidence is an 18-item battery, four integration scenarios, and four demo scripts. It does not cover the owner-selected application classes (multi-step tool use, 5+ turn conversations, planning depth, summarisation depth, coding-help depth), and it cannot gate model updates or measure training lift.
3. **The last demonstrability defect remains.** §1.2 egress-gate acceptance still vetoes correct narration; deterministic sweep space is exhausted, and the learned-head path sits behind the unchosen G gate.
4. **Production autonomy proof is incomplete.** README targets 1h+ unattended operation and an external governance boundary; soak beyond 1h and the external immutable governance runner remain deferred/unproven.

## 1. Queue (priority order)

1. **Q1 — TypeScript-only generative-training seam (G, phase 1): make the training loop work in TypeScript before any Python branch.** *(Python training deferred by owner S154 until this seam basically works.)*
   - **Entry / kill criterion:** entry = the existing TS surfaces only (dialogue/RLFP export, dataset schema, training-backend contract, registry/evaluation/promotion in TypeScript, hermetic fake backend); exit-to-Python gate = export → dataset → backend contract → frozen evaluation → registry/promotion/rollback runs end-to-end hermetically in TypeScript *and* the owner names the hardware/model/budget for a real worker. Kill = the TS seam cannot round-trip a provenanced dataset through evaluation/promotion, or frozen-suite evidence shows no measurable lift path — then stop and reassess before spending on any worker. Default runtime and every existing lane stay byte-identical with G off; no Python, no cloud spend, no publishing, no network model fetch in phase 1.
   - **Q1.1 — Training dataset seam (TypeScript, hermetic).** `ExperienceExporter` + `DatasetBuilder`: canonical versioned episode records from verified dialogue/RLFP/reaction/outcome sources → SFT and DPO JSONL datasets; explicit consent/redaction, dedupe, session-level train/eval split, held-out/reaction exclusion by construction, provenance digests, schema validation. Exit: deterministic fixture exports, rejection of malformed/unconsented rows, redaction + split-leakage tests green; no raw-text-at-rest regressions; no runtime dependency on Python.
   - **Q1.2 — TypeScript training-backend contract (fake backend first).** Versioned job-spec/result JSON schemas and a `TrainingBackend` interface in TypeScript (submit, status, cancel, metrics, artifact digests), exercised end-to-end by a hermetic fake backend that emits deterministic dummy artifacts/metrics. Exit: contract tests green (schema validation, timeout/cancel, digest mismatch fails closed); export → dataset → fake-backend → evaluation → promotion round-trip green with no Python and no network. **Deferred (owner S154):** the real Python worker (pinned deps, SFT/LoRA runner, subprocess boundary) — entry = the falsifiable exit-to-Python gate above; until then no `training/` Python code is added.
   - **Q1.3 — Model registry, frozen evaluation, promotion gate.** Registry of base+adapter+dataset+job provenance; evaluator over frozen suites (Q2) vs baseline; promotion requires pre-registered improvement margin + no correctness/tool-schema/permission/egress regressions + explicit approval; one-step rollback; serving of a real trained artifact is deferred with the Python gate and, when it opens, loads only the approved artifact. Exit: red-first tests for digest mismatch, regression rejection, promotion, rollback; end-to-end approved/rollback flow against the fake backend; G-off path unchanged.
   - **Q1.4 — Preference dataset shape (TypeScript only).** Convert Dialogue Flywheel reaction pairs and RLFP preferences into provenance-tracked chosen/rejected datasets and prove them through the Q1.2 contract + Q2 frozen evaluation with the fake backend; no preference training until the Python gate opens. Neural reward model and GRPO/PPO enter only after the real worker demonstrates measured lift on the frozen suite; continual-learning/forgetting controls are gated behind that evidence.
   - **Spec:** `TODO.llm.md` (canonical episode format, governance, SFT→DPO→reward→GRPO ordering) — its Python-worker sections are deferred, not adopted, until the exit-to-Python gate above is met.

2. **Q2 — Capability benchmark + frozen evaluation suite (measure usefulness and guard model/kernel changes).**
   - Build a versioned scenario corpus covering all five owner-selected application classes: multi-step tool use, longer multi-turn (5+ turns), planning depth, summarisation depth, coding-help depth. Include existing conversational/chat/demo flows where they fit.
   - Provide two lanes: a hermetic deterministic/mocked CI lane (no LM credentials) and a bundle-audited live lane (llama-server/Gemma, per-item health, invalid arms rerun once and excluded). Frozen eval rows are separated from reaction/training data by construction.
   - Report per class: task success/correctness, honest/empty/fallback/egress-veto class, provenance/explainability presence, latency and token/spend; store baseline snapshot + trend deltas. Q1.3 consumes this as its promotion gate.
   - Exit: all five classes represented; CI lane green in the check/verify surface; one audited live baseline harvest recorded with versioned report; no silent scenario/phrasing anti-patterns.

3. **Q3 — Grounding acceptance closure (egress-gate §1.2 remainder).**
   - Preserve the pre-registered adoption rules unchanged (seed-first, ≥2-row margin over incumbent on post-mining rows, London guard, strict 0-wrong default, configurable posture only by explicit config act).
   - Paths: continue passive corpus growth via mechanism-batch harvests for deterministic `stem+discourse` challengers; once Q1 is open, train/calibrate a grounding scorer or learned head through the Q1 registry/promotion pipeline behind the G gate and evaluate as a challenger.
   - Exit: battery/demo correct narration no longer falls back under an accepted challenger, with frozen-suite evidence and zero regression on wrong-answer posture; otherwise record exhausted candidate and keep gate shut.
   - Entry: corpus/test growth can proceed at mechanism batches; a TS-only learned scorer/head may be evaluated through the Q1 seam, but any generative learned candidate requires the deferred-Python gate (Q1.2) plus owner approval; reopening beyond pre-registered evidence still requires the owner naming the entry.

4. **Q4 — Unattended autonomy proof: soak, recovery, external governance boundary.** *(Owner may keep this deferred.)*
   - Run a bounded 1h+ unattended `nar run --auto` soak with local model and autonomy bounds; record health, drives, AIKR pressure, reward/latency trend, memory/event growth, and clean shutdown/restart.
   - Prove crash/restart recovery from event log/snapshot, deterministic replay equality in a separate process, and an external immutable approval/CI boundary that the agent cannot edit (sabotage test: patch disabling approval or reading secrets must be rejected/flagged).
   - Exit: soak report with no unbounded growth or guardrail violations; hermetic crash/replay test; external-governance sabotage proof; any load/server strikes classified per protocol.

## 2. Carried constraints and inventory (from TODO23; still in force)

### 2.1 Deferred (owner reversal names the entry)
- Publishing/distribution; cloud live leg (credentials + spend); larger-than-bundled local models (only via battery/standard evidence).
- Bing junk-result relevance fix — reversal = audit/harvest evidence naming junk results.
- Hide unconfigured keyed tools — reversal = repeated `tavily:1`-class rows in `pnpm search:audit` (still 1 row, S127).
- Soak beyond 1h is deferred unless Q4 is opened by owner.

### 2.2 Demand-gated
- Exact-shape extensions (roots, powers, word-thousands, spoken decimals) — enter only on battery demand evidence.

### 2.3 Standing lanes and routine watches (inherited from TODO23 §2.3–2.4)
- Lanes run at mechanism batches (narration/gate/behaviour change) or for defect investigations — not per session; quiet sessions close with Tier-0 + `gate:check` only. Battery, integration ladder, demo presenter, search audit, gate corpus eval, and `verify:full` re-take retain TODO23 protocols and baselines (S127 / S146).
- Routine watches: server-death (`setsid`-detached, per-item health, invalid arms excluded/rerun once), load strikes (record, standalone rerun, root-cause only on in-lane reproduction), suites duration bound unchanged.

### 2.4 Closed/parked pointers (see frozen TODO23)
- Tooling seam closed through Batch 48 (census/freshness/reproducibility/local-binary invocation; two stated boundaries: `ui/spacegraphjs7` submodule pin and environment-provisioning wrappers).
- Parked inside F: visual-suite tiering, non-Chromium browsers; F re-evaluation guard stands before further visual lanes.
- Legacy root `src/` retained (load-bearing); package graph wave-2 and scripts layer have no named candidates; peggy reproducible with no remaining work.
- Typecheck gap closed; visual/F lanes closed (TODO22/23 history).

## 3. Protocol (inherited, condensed)

Reproduce before fixing · fix at the mechanism seam · targeted hermetic green (red first) per batch · Tier-0 exit 0 per wave · code, evidence, and docs committed separately · nothing manufactured — battery/ladder/benchmark evidence generates entry evidence · anti-pattern guard: items are application classes and outcomes, never enumerated phrasings · deterministic candidates only while G stays shut · core TypeScript only (Python training worker deferred by owner S154 until the TS seam works end-to-end) · frozen eval separation from reaction/training data · adoption/promotion only by pre-registered evidence + explicit approval.

## Progress log

- **Session 153 (2026-12-15)** — TODO24 drafted per owner direction (next-development plan from whole-codebase assessment): strategic strengths/gaps recorded; queue prioritized as Q1 generative training subsystem (G, with proposed worker entry + kill criterion; spec `TODO.llm.md`), Q2 capability benchmark/frozen evaluation suite for the five application classes, Q3 grounding acceptance closure, Q4 owner-gated unattended autonomy proof; carried deferred/demand-gated constraints, standing lanes, watches, and closed/parked pointers from TODO23. TODO23 frozen at S152. No code change. Verified: gate:check exit 0 (19 lanes).
- **Session 154 (2026-12-15)** — Owner direction: Python-based training deferred; concentrate on TypeScript only until it basically works. Q1 re-scoped to the TS-only seam (Q1.1 dataset export, Q1.2 backend contract + hermetic fake backend, Q1.3 registry/frozen-eval/promotion/rollback, Q1.4 preference dataset shape); real Python worker/SFT/DPO/serving deferred behind the falsifiable exit-to-Python gate (TS round-trip end-to-end + owner-named hardware/model/budget). Protocol line updated. No code change. Verified: gate:check exit 0 (19 lanes).
