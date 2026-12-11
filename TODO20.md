# TODO20.md — Real-world demonstrability (Core)

**Origin**: successor to `TODO19.md` (archived history; pointer added there at S30). Owner direction (2026-12-11): *completely working for various real-world applications, demonstrable.* Core TypeScript only. No Python worker. No UI/visual work until the owner unparks it.

**Anti-pattern guard (binding)**: items are application classes and outcomes, measured by a battery — never enumerated phrasings or shapes. Specific-shape extensions enter only when battery evidence shows demand in a class. (TODO19 S27–S30 arithmetic batches are the cautionary tale: correct work, diminishing returns.)

**Protocol** (carried from TODO19 §1.6, distilled): reproduce before fixing · fix at the mechanism seam · targeted green → Tier-0 exit 0 · code and docs committed separately · watches folded into the Tier-0 close (no separate watch sessions) · nothing manufactured — the battery generates entry evidence for fixes.

## Live items

### 1. Default-model decision (evidence started S30)
Recorded evidence:
- In-repo frozen items (grounded system): Gemma 4/4 passes, walls comparable to the Qwen baseline (`benchmarks/model-benchmark-gemma-report.json`).
- Standard public suites, first-50 subsets, greedy, raw model (`scripts/standard-benchmark.ts`, `pnpm standard:benchmark`): Qwen3.5-0.8B GSM8K 17/50, ARC-Easy 37/50 (walls 297.5s/86.4s, `benchmarks/standard-Qwen3.5-0.8B-Q4_0.json`); Gemma-4-E2B GSM8K 42/50, ARC-Easy 44/50 (walls 205.9s/97.8s, `benchmarks/standard-gemma-4-E2B_q4_0-it.json`) — decisive on both suites, faster on GSM8K.
Action: one batch either switches the default local model (config change + Tier-0 + live spot-check) or records keeping the current default. No silent swap; the evidence and decision land in the batch record.

### 2. Realistic-task battery (the evidence generator)
Scripted live sessions across application classes: everyday questions (fact, arithmetic, varied forms) · instructions and requests incl. tool-shaped · multi-turn memory and premise use · false premises · unanswerable requests (honest-grounding check). Vehicle: spawned programs on the existing frozen-benchmark substrate (variance-asserting; pass floors stay with the bot suites). Output: per-class grounded/correct/empty/wrong table + named failure classes, published here. Reuse, don't reinvent (S30 census): paired-scoring shape from the System One bake-off (`packages/lm/src/system-one/bakeoff.ts` — identical splits both arms, per-group wins); pair records in the RLFP exporter format (`addPreference` chosen/rejected + provenance, eval-prompt exclusion) so demonstration data and training data stay separate by construction; arms composed via existing seams (full agent as in AgentV6 tests vs raw `generateText`; `config.engines.nar` toggle exists but gates/memory have no single ablation flag).

### 3. Biggest-failure-class fixes
Entry: item 2's table. One mechanism batch at a time — whichever seam the evidence names (formalisation reliability, grounding-gate behaviour, tool path, memory) — red-first, Tier-0 green, battery re-run after.

### 4. Demo presentation (video-ready reasoning trace)
Owner requirement (S30): demos/videos must show the reasoning process, not just answers. The stages already exist as emitted records — admitted beliefs, engine derivations (incl. exact-eval programs), narration stream, egress verdict with score (already surfaced inline on rejection), memory appends, plus the cycle-trace stages. Work: a thin presenter in the battery harness that labels these live as they arrive (act titles, timing, derivation and verdict lines in plain words), running the same scripted scenario through both arms — full stack shows its stages, raw-LM arm shows a single black-box generation. No new tracing substrate; reuse cycle-trace/memory events. Scenario: invented-entity deduction, word-form sum, percent, false premise (deterministic derivations carry the demo even when narration wording varies).

### 5. Exact-shape extensions (roots, powers, word-thousands, spoken decimals…)
Not standing items. Enter only via item-2 demand evidence. Absent demand they stay honestly ungrounded, never wrongly grounded.

## Routine watches (folded into every Tier-0 close)
Flake-registry strikes (`config:model-matrix`, `term-identity` monitor-only) and the bot generation-wall class. Trigger: in-lane reproduction in a Tier-0 run.

## Deferred (one line each; owner reversal names the entry)
- Generative training stack as a whole (worker, pilot, preference tuning, learned reward, online RL, governance): dormant; reversal = owner names the worker entry first, with its kill criterion.
- Publishing/distribution; cloud live leg (needs credentials + spend); soak beyond 1h.
- UI/visual work (default-surface swap, visual-suite tiering, other browsers): parked since TODO19 S18.
- Larger-than-bundled local models: only via battery/standard evidence.

## Progress log

- **Session 30 (2026-12-11)** — roll-forward: TODO19 archived as history (pointer at its head); this file created. Arithmetic shape line had closed at S29 (`45297e47`); S30 wrapped it with thousand-separator digits (`96db212b`, Tier-0 exit 0 333.8s). Model-comparison evidence gathered: frozen items Gemma 4/4 (`benchmarks/model-benchmark-gemma-report.json`, arithmetic walls 43.5s/21.0s, taxonomy 92.0s/70.0s vs Qwen baseline 34.5s/104.5s single runs); standard suites runner built (`scripts/standard-benchmark.ts`) — first-format run scored Qwen 1/50 GSM8K + 0/50 ARC due to truncation/empty-answer format failure (documented in runner), fixed formats (brief + 1024 tokens; explain-then-answer) give Qwen GSM8K 17/50, ARC-Easy 37/50. Gemma standard run landed same session: GSM8K 42/50, ARC-Easy 44/50 (walls 205.9s/97.8s) vs Qwen 17/50 + 37/50 (297.5s/86.4s) — item-1 evidence complete. Tier-0 exit 0 (315.0s) incl. refs/integrity gates over the new runner. Owner requirements added same session: SeNARS+LM vs raw-LM demonstration built on bake-off/RLFP seams (item 3 reuse note), and video-ready reasoning-trace presentation (item 4).
