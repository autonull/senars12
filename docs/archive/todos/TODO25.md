# `TODO25.md` — Development Specification
## Establishing the First Trustworthy, Reproducible Learning-to-Capability Improvement Cycle

**Status:** Proposed successor to `TODO24.md`, drafted from the recorded S167 state. A development opportunity proposal — not evidence that work is authorized or completed.

**Source of truth:** `TODO17.md`–`TODO24.md`, with `TODO24.md` and its S167 progress record the latest execution state. This document restates the relevant state and constraints so implementation does not require reconstructing prior plans.

**Revision principle:** The active queue is a single evidence-led experiment. Broader provability, usability, and kernel-power ideas survive only as conditional opportunity lanes with explicit entry gates. The experiment composes the system's **existing** machinery — experience stores, reward trainer, registry, state restoration, provenance, governance, shadow execution — rather than building parallel infrastructure.

**Drafting limitation:** Based on public documentation and recorded progress evidence. No independent checkout, source-level audit, or execution is claimed. Every implementation entry must first confirm the relevant code and tests at the current checkout.

---

## 0. Start here

### 0.1 Overarching objective

TODO25's purpose is not to improve one reward model. It is to establish the **first trustworthy, reproducible cycle** by which SeNARS improves its own cognitive performance:

1. Observe actual application performance.
2. Identify a measurable limitation.
3. Acquire eligible experience.
4. Learn a better decision policy.
5. Verify the policy improves an outcome.
6. Preserve evidence and provenance.
7. Promote or reject the improvement.
8. Repeat against another independently demonstrated limitation.

Everything in the active queue supports this cycle. Everything else remains conditional. This is a stronger long-term proposition than adding more reasoning algorithms, because it makes improvement itself auditable.

### 0.2 Strategic thesis

SeNARS already contains, as built subsystems, nearly everything the cycle needs: consented experience capture, a real TypeScript reward trainer, a model registry with frozen-eval promotion/rollback, deterministic state restoration and replay, a standalone derivation verifier, calibrated System One heads, objective-outcome RL environments, a shadow-execution self-improvement loop, and a governance pipeline. The missing proof is not a new subsystem — it is whether **wiring these together lets verified experience improve a real runtime decision and transfer to a held-out application outcome, with all epistemic and governance guarantees intact.**

The project also faces a **hermetic paradox**: rigor is largely self-referential and distribution is frozen until "completely finished." This spec addresses that tension *within* standing gates — through comparative measurement, generated evidence artifacts, and conditional extraction — and proposes a non-circular exit for the freeze that requires explicit owner adoption (§10). It authorizes no packaging or publishing.

### 0.3 Objective and evidence chain

Demonstrate, or falsifiably disprove, that a model trained from eligible SeNARS experience improves one carefully selected, non-governance decision and transfers to held-out application tasks. The claim must be traceable end-to-end:

`eligible experience → consented/objective preference data → verified feature vectors → real training artifact → grouped held-out evaluation → validated counterfactual decision → measured application outcome → explicit promotion or rejection`

A trained artifact, a registry round-trip, a lower training loss, a synthetic perfect run, or a large replay population is **not** capability evidence.

### 0.4 Primary success statement

A versioned, reproducible experiment shows a pre-registered, practically meaningful improvement over the incumbent on held-out application outcomes, measured across an adequate number of **independent experimental units**, with no reproducible regression across the plural safety-evidence classes (§3.5). On failure, it identifies the limiting factor and records a justified stop plus the next falsifiable opportunity — never a post-hoc promotion.

### 0.5 Work-entry rule

The queue is prioritized opportunity, not blanket authorization. A workstream activates only when its entry conditions are met and the owner names or accepts it. Standing evidence cadence continues. Quiet sessions must not manufacture work. A failed, inconclusive, or no-valid-entry result is a valid outcome.

### 0.6 Measurement-resolution constraint

The live capability corpus has 17 probes; one verdict flip changes Brier by ≈0.0588. Any claimed lift below the evaluation's resolution is unmeasurable on that corpus. Statistical power therefore comes from **paired counterfactual execution across an adequate number of independent units** (§3.3) — not from inflating the frozen corpus and not from repeating a handful of scenarios under many seeds.

### 0.7 Anti-proliferation rule

Each workstream names exactly one decision- or user-visible artifact. No new metric system, benchmark framework, registry, monitoring stack, simulator, or parallel dataset/evaluation subsystem. Reuse existing seams; if a required capability is absent, record the gap and stop or reselect — do not build a substitute framework.

### 0.8 Foundational invariants (non-negotiable)

1. **No fabricated training success.** Unsupported methods refuse explicitly and loudly.
2. **No truth manipulation through learned rewards.** Learned models rank permitted decisions; they never determine epistemic truth.
3. **No automatic expansion of authority.** Learning cannot grant tools, capabilities, permissions, or approval authority.
4. **No synthetic data masquerading as real experience.** Synthetic environments may validate mechanisms; they are never evidence of real-world user capability.
5. **No speculative architectural expansion.** Every extension needs a named use case, measurable benefit, and falsifiable acceptance condition.
6. **No compulsory positive outcome.** A justified negative result is a completed experiment.
7. **No unauthorized distribution or resource expenditure.** Owner-gated decisions remain owner-gated.

---

## 1. Verified starting position at S167

### 1.1 Foundation

- 19-lane `pnpm gate:check`; Tier-0 `pnpm verify`. Latest recorded Tier-0 is S167 exit 0 (~285s); `gate:check` reported 19/19 at S166. Do not imply a fresh S167 gate-check unless verified.
- TODO24 records ~75 package directories, 2,611+ tests, trusted kernel/provenance/gates, a 19-head digest-pinned calibrated System One manifold, System Two NAL/MeTTa, dialogue/distillation flywheels, RLFP, governance/shadow execution, CLI/bot/UI/lens/protocol surfaces, guided local-model setup. Treat counts as recorded assessment, not immutable.
- S167 added hermetic governance-boundary sabotage tests: patches disabling ApprovalManager or modifying sandbox config, reward functions, autonomy mode, kernel gates, or secrets are HIGH risk → human approval in every autonomy mode. S167 reported 12/12 governance and 20/20 replay tests passing. Existing replay/snapshot tests already prove pause/serialize/replay in a separate process and deterministic recovery. Do not duplicate without a newly reproduced gap.
- **Bookkeeping:** TODO24's opening current-state line still says "S166 close" while its progress log includes S167. Reconcile when freezing TODO24; do not conflate the S166 gate-check result with the S167 Tier-0 result.

### 1.2 Training and experience

- TS seam implemented: consent-aware episode export, dedupe, session-level split, SFT/DPO row shapes, preference export, provenance/digest tracking. Fake training backend removed by owner direction — do not restore.
- Real CPU `TfRewardBackend` (TensorFlow.js 4.22.0): logistic reward model, abort-honoring, dataset/artifact digest fail-closed. Registry and rollback use real artifact digests.
- Generative `sft`/`dpo` submission remain explicit loud TODO refusals. No generative trainer or serving path is established.
- Preference text is caller-supplied-only; **hash-only is the default at rest**. Consent, redaction, dedupe, held-out separation, and privacy constraints remain intact. Feature availability is therefore an open question, resolved by §3.1.
- Hermetic integration proved promotion of a deliberately perfect corpus run, rejection of an all-wrong regressor, and rollback. This is gate plumbing, not live capability lift.

### 1.3 Capability evaluation

- Versioned 17-probe corpus across five owner-selected classes (multi-step tool use, 5+ turn conversation/recall, planning, summarisation, coding help); hermetic and local live lanes; digest-pinned recorded outputs; invalid-arm audit; trend reader.
- Three live runs recorded: **15/17, 15/17, 16/17**. Failures rotate across classes. The two S162 tool-use errors did not reproduce in S164; an evasive summarisation response appeared in S164. Current evidence supports a **variance diagnosis**, not a stable isolated class defect.
- First recorded baseline Brier 0.1176 is historical. Recompute from run records with verified run identity before reuse.
- Do not inflate the corpus with near-duplicate phrasings. Add or revise scenarios only for an application-class coverage gap or a reproducible failure.

### 1.4 Grounding and egress

- Incumbent `stem+discourse`. The S160 learned challenger surfaced 162/381 (43%) vs 251/381 (66%), seed 11/16, failed the London guard, and was rejected. The gate remains shut.
- Preserve pre-registered acceptance rules: seed-first evaluation, ≥2-row margin on post-mining rows, London guard, strict zero-wrong default, posture change only by explicit configuration act.
- Do not reopen calibration. The learning experiment must not select a grounding/egress seam.

### 1.5 Autonomy

- Remaining Q4 evidence: a bounded 1h+ unattended `nar run --auto` soak, and deployment/proof of an external immutable governance runner the agent cannot edit. Both owner-gated. Hermetic sabotage tests do not prove a deployed boundary.

### 1.6 Machinery inventory (reuse, do not rebuild)

| Need | Existing machinery |
|---|---|
| Objective-outcome data | RLFP task outcomes; arcade/RL-parity environments (`SeededRNG`; bandit/gridworld/nonstationary); self-improvement/test-repair outcomes |
| Consented human data | Dialogue flywheel (default-off; owner-enabled capture) |
| Discrete permitted-candidate seam | Focus-Game-Reflex kernel (`ManifoldReflex`/`ManifoldUCBReflex`/`ManifoldRLAgent`); strategy/fix ranking in shadow self-improvement |
| Pre-decision state restoration | Event log + snapshot checkpoints; `replayCognitiveState` |
| Counterfactual branching | Shadow git worktrees (test-repair); seeded environment reset/branch (RL-parity) — **validity must be proven, §3.2** |
| Candidate features | Calibrated System One head scores — **only if retained or reconstructible, §3.1** |
| Provenance/audit | `DerivationRecorder`; standalone `verifyRecord`; typed cognitive events |
| Promotion/rollback | `ModelRegistry` + `assertFrozenNonRegression` + owner approval |
| Regression sentinel/watch | Capability corpus + trend reader + standing cadence |
| Implementation and safety | Self-tools + shadow worktree + full CI + `PatchRiskClassifier`/`GovernancePolicyEngine`/`ApprovalManager` |
| Stress knobs (O1) | `CognitiveParameters` AIKR budgets (Bag capacity, maxCycles, derivation depth, LM budget) |

---

## 2. Implementation method: use the system itself

**Elegance principle:** the experiment's audit trail *is* the system's event sourcing; its safety *is* the system's governance; its implementation *is* the system's shadow execution; its measurement *is* counterfactual execution built from existing state-restoration and branching seams. TODO25 is primarily a wiring and validation proof.

1. **Implement via shadow execution.** Propose each batch in a shadow worktree (`apply_fix`/`scaffold_capability`), run full CI (`run_tests_shadow`/`run_scenario_shadow`), classify risk (`PatchRiskClassifier`), route via `GovernancePolicyEngine`/`ProposalRouter`, approve via `ApprovalManager`. Patches touching guard-rail files (reward functions, approval logic, sandbox config, autonomy mode, kernel gates, schemas, budget limits) are HIGH risk → human approval. The agent cannot edit its own approval, reward, or sandbox policy.
2. **The learned scorer is not a reward-function edit.** The RLFP reward formula stays fixed. The trained model scores candidates that existing gates have already admitted; it is promoted through `ModelRegistry` with owner approval. This keeps learning inside the epistemic firewall.
3. **Measure by validated counterfactual execution.** Restore an identical pre-decision state, substitute the alternative permitted decision, execute downstream, and measure the outcome — proving the executions differ only in the decision. Event-log replay restores state and provides audit; it is **not** presumed to supply counterfactuals (§3.2).
4. **Produce evidence as provenance.** Record decisions as cognitive events/derivation records; verify with the standalone checker; pin dataset/feature-extraction/model/job/artifact/corpus/evaluation digests. The evidence chain is independently checkable.
5. **Govern the loop with its own gates.** Promotion, rollback, and the post-promotion watch reuse `ModelRegistry`, the frozen-eval gate, and the standing capability cadence — no new monitoring system.

---

## 3. Experimental validity requirements

These are binding acceptance conditions for P0/P2, not guidance.

### 3.1 V1 — Feature availability and reconstructibility

The trainer consumes **numerical feature vectors**. A digest verifies identity and integrity; it cannot reconstruct a vector. P0 must classify every candidate data source into exactly one class:

| Class | Condition | Training implication |
|---|---|---|
| **F-A** | Numerical features retained at rest | Direct training possible, subject to consent/privacy |
| **F-B** | Features deterministically reconstructible from retained events/state | Re-extraction supplies inputs; determinism must be verified |
| **F-C** | Only hashes/digests remain | **Cannot supply feature inputs**; excluded from training (may still serve provenance/identity) |

The eligibility report must document, per source: feature schema and dimensions, extraction version, availability class, reconstruction procedure (F-B), verification method (re-extraction reproduces identical vectors/digests), consent/privacy status, and eligible counts. **If no source is F-A or F-B with adequate volume, P2 has no entry.**

### 3.2 V2 — Counterfactual execution validity

Deterministic event replay reconstructs what happened; it does not establish what would have happened under a different decision. `replayCognitiveState` is **not** presumed to provide counterfactual branching. The seam audit must demonstrate all five:

1. Restore an identical pre-decision state (event-log prefix/snapshot plus environment seed).
2. Substitute the alternative permitted decision.
3. Execute the downstream computation or environment to completion.
4. Measure the resulting outcome.
5. Verify the two executions differed **only** in the selected decision — state/digest equality at the branch point, identical seeds/config/model/corpus, divergence confined to the decision and its downstream consequences.

Concrete instantiations: **test-repair** → alternative candidate fixes executed in isolated shadow worktrees against the same repository state and test conditions; **RL-parity** → branch from identical initial conditions and apply the alternative action.

**If the branching mechanism does not exist, P2 stops or selects a different existing seam.** Do not build a new simulation framework.

### 3.3 V3 — Experimental units, independence, and uncertainty

- **Declare the independent experimental unit**: task, repository/project, scenario family, or environment instance. Repeating one task under many seeds measures stochastic variability, not generalization.
- **Grouped holdouts**: split at the unit level (and above session level where applicable). Training and evaluation must not share near-identical tasks or underlying projects.
- **Uncertainty**: paired analysis accounting for clustering by unit; grouped bootstrap or paired randomization tests; report confidence intervals, not point estimates alone.
- **Effect size**: pre-register a practically meaningful improvement and the minimum number of independent units required to evaluate it. Report both unit count and execution count. A large synthetic replay population is never evidence of broad application generalization.

### 3.4 V4 — Stage A and Stage B relationship

**Default:** Stage A validates the training, counterfactual, and evaluation machinery only. Stage B trains a **separate, application-specific model** on application-specific eligible experience.

Transfer of a Stage A artifact into Stage B is permitted **only** if the feature schema is identical and a generalization basis is pre-registered and demonstrated. Otherwise no transfer claim is made. The two stages carry **separate acceptance statements**: successful mechanism validation is not successful application transfer.

### 3.5 V5 — Safety evidence is plural; the corpus is a sentinel

The frozen 17-probe capability corpus is a **regression sentinel**, not comprehensive proof of safety or non-regression. Keep these evidence classes separate and report each:

- Frozen capability-corpus regressions (sentinel)
- Governance and authorization invariant tests (existing S167 sabotage coverage)
- Provenance and derivation verification (standalone verifier)
- Wrong-answer and abstention posture
- Tool-contract integrity
- Resource-boundary and bounded-degradation behavior

No reproducible corpus regression does not prove the absence of regression outside its coverage. Preserve existing governance and replay tests without duplicating their coverage.

---

## 4. Active opportunity queue

### P0 — Establish experimental eligibility *(first deliverable)*

**Purpose:** Determine whether the experiment is possible before committing to it, and unblock progress with the minimum staged owner decisions.

**Single artifact:** an **Eligibility Report**.

**Scope:**
1. **Staged owner decision packet** (one page). Stage 1 (now): accept P0; accept P1; decide whether to enable dialogue capture for owner dogfooding. Stage 2 (when P2 is ready): approve the P2 pre-registration. Stage 3 (only when relevant): O-lane acceptance, P4 generative gate, P5 autonomy opening, §10 finished-definition adoption, public evidence publication. The owner is never asked to decide generative training or autonomy before those become relevant.
2. **Data inventory**: dialogue/judgment/RLFP stores — volumes, consent flags, session and unit structure, label provenance.
3. **Feature availability classification** per §3.1 (F-A/F-B/F-C) with schema, dimensions, extraction version, reconstruction procedure, and verification.
4. **Eligibility classes**: (a) owner/user dialogue with explicit capture consent; (b) RLFP/self-improvement outcomes with objective success metrics; (c) self-play preferences (weakest proxy labels; mechanism validation only). Pre-register which classes are admissible for which stage.
5. **Sanctioned acquisition path — use, not manufactured work**: owner dogfooding with capture enabled (privacy defaults preserved); arcade/RL-parity objective outcomes; self-improvement/test-repair outcomes.
6. Pre-register minimum eligible volumes and independent-unit counts.

**Entry:** owner accepts P0. **Acceptance:** Eligibility Report committed; feature classes and acquisition path named; minimum volumes/units pre-registered. **Stop:** if no eligible data and no sanctioned path, record Outcome C with an entry-creation step (§9).

### P1 — Establish the evidence baseline

**Purpose:** Separate stable defects from per-run variance before changing behavior.

**Single artifact:** a **Baseline Reconciliation Report**.

**Failure classification (three levels):**
- **Failure phenotype** — what visibly happened (evasive text; raw tool-JSON as text).
- **Failure mechanism** — why it happened (hypothesis).
- **Confirmed mechanism** — a reproducible causal explanation.

Textual distinguishability establishes **phenotype only**. Raw tool-JSON, for example, may arise from an interface-contract failure, response handling, or model behavior. Code changes require a confirmed mechanism.

**Scope:**
1. Reconcile S159/S162/S164 records and model/config/corpus digests without altering contents.
2. Classify observed failure **phenotypes** from recorded raw outputs (no new runs needed).
3. Produce a per-probe longitudinal view: verdict, failure/empty/honest/invalid class, output evidence, recurrence. Keep per-class aggregates; do not infer a class-wide defect from one probe.
4. Separate invalid provider/transport arms via existing health/invalid-arm rules; preserve scorer semantics.
5. For unresolved phenotypes, form mechanism hypotheses and pre-register a **bounded** matched re-run budget. Do not create runs to fill a target count.

**Entry:** owner accepts, or standing cadence yields a named unresolved question. **Acceptance:** report distinguishes aggregate performance, per-probe recurrence, invalid arms, abstentions, empty/fallback, and wrong answers; phenotypes are not promoted to mechanisms without evidence; follow-ups carry a hypothesis and falsifiable exit. **Stop:** if records cannot support stable comparison, record the limitation and continue passive collection.

### P2 — The learning-lift experiment

**Purpose:** Prove a real reward artifact improves a real decision and transfers to an application outcome, without touching truth or governance.

**Single artifact:** the **Learning Lift Evidence Report** (contents below).

#### P2.0 — Seam audit, validity proof, and pre-registration

- **Seam selection:** one narrow, low-risk, **procedural/teleological, non-epistemic** seam with a discrete already-permitted candidate set, chosen from actual code and trace evidence. Preferred application target: ranking candidate fixes/strategies in the shadow self-improvement/test-repair loop (coding-help class; objective test-pass outcomes). Mechanism-validation fallback: arcade/RL-parity action/strategy selection.
- **Excluded seams:** truth values, derivation acceptance, grounding/egress verdicts, ActionGate decisions, permissions, sandbox policy, approval policy, and any reward→truth mutation path. Prove the seam cannot influence which beliefs are admitted.
- **Authority invariants:** the learned scorer **cannot generate new permissions, change candidate risk classification, or modify candidate eligibility**. The candidate set is fixed by existing gates before scoring; the scorer only orders it.
- **Counterfactual validity:** demonstrate all five conditions of §3.2 for the chosen seam. If not demonstrable, stop or reselect.
- **Effect-size plausibility pre-check:** ablate/oracle the seam (execute held-out units under each available choice) and measure outcome spread. If spread is below measurement resolution, the seam is unfit — reselect.
- **Document the incumbent** behavior and metrics, and the **scorer decision rule** (e.g., argmax over the permitted candidate set), before training.
- **Pre-register** (owner-approved, before results are observed): primary metric, practically meaningful effect size, independent-unit definition and minimum count, grouped holdout scheme, uncertainty method, and all veto classes (§3.5).

#### P2.A — Stage A: mechanism validation

Train on eligible objective-outcome data and evaluate by **paired counterfactual execution across independent units** (§3.2, §3.3). This proves the training/counterfactual/evaluation machinery works in a controlled setting. Synthetic or game environments are admissible here **only** as mechanism validation, never as real-world capability evidence.

*Acceptance (Stage A):* real artifact with verified digests; feature class F-A/F-B proven; unit-level separation proven; counterfactual validity demonstrated; pre-registered effect achieved with reported confidence interval; all veto classes clean; feature-off runtime behaviorally unchanged.

#### P2.B — Stage B: application transfer

Train a **separate application-specific model** on application-specific eligible experience (§3.4). Evaluate on genuinely held-out application units.

- **Lift endpoint:** held-out real application outcomes with adequate independent-unit count.
- **Sentinel endpoint:** the frozen 17-probe corpus, checked for **reproducible regression only** — never used for lift detection.
- If a live arm is required: pre-registered, owner-approved, opt-in paired A/B with pinned decoding/seed policy and paired per-probe analysis.

*Acceptance (Stage B):* all Stage A conditions plus demonstrated application-class lift on held-out units; no transfer claim from Stage A unless §3.4's conditions are met.

#### Invariants, promotion, and watch

- Shadow-first: no live causation until approved. Default runtime behaviorally unchanged with the feature disabled; shadow records replayable.
- Consent, redaction, caller-supplied-only text, and hash-only defaults preserved. Frozen-eval rows never used for training.
- **Promotion:** digest-pinned owner approval; explicit, opt-in, reversible.
- **Post-promotion watch:** pre-registered veto classes monitored on the standing cadence; automatic rollback to the prior approved artifact on a reproducible breach.
- **Regression** means a reproducible mechanism confirmed by a bounded re-run — not a single noisy flip.

#### Learning Lift Evidence Report — required contents

Dataset identity and digests; eligible sample count and independent-unit count; feature availability class, schema, extraction version, and verification; train/evaluation separation scheme; incumbent baseline and decision rule; candidate model/job/artifact digests; decision seam and authority-invariant proof; counterfactual validity evidence; primary outcome with confidence interval and uncertainty method; each veto class result; Stage A and Stage B acceptance stated separately; final decision (promote / reject / stop) with owner approval record.

**Entry:** P0 eligibility satisfied; P1 baseline reconciled; seam identified and isolated behind an opt-in/shadow switch; owner-approved pre-registration.

**Kill criteria:** insufficient eligible data or units; F-C-only features; counterfactual validity unprovable; seam effect spread below resolution; candidate misses the pre-registered margin; separation unprovable; unstable results; any veto class regresses. Never respond with synthetic data presented as real, a fake backend, or an unbounded training stack. If Stage A succeeds but Stage B lacks eligible data or a fit seam, record mechanism-validation success and name application transfer as the next falsifiable opportunity.

### P3 — One evidence-driven improvement

**Purpose:** Turn a confirmed defect into an end-user improvement. Select **at most one** mechanism defect exposed by P1/P2 or a new real application trace.

**Rules:** reproduce before fixing; fix the mechanism seam, not a wording; red-first regression test at application-class/outcome level; re-run affected hermetic and evidence lanes; matched-condition capability re-run if behavior changes; inspect wrong answers, false-premise behavior, abstention, fallback/egress, and tool-contract integrity — not only the target case.

**Entry:** a **confirmed mechanism** (reproducible causal explanation), not a phenotype. **Acceptance:** reproduction fixed; test red→green; class improves or defect disappears; no new regression across §3.5 classes; Tier-0 passes. **Stop:** if unreproducible or requiring a wording-specific exception, record as variance/unresolved.

### P4 — Conditional generative-training path decision

**Current truth:** SFT/DPO shapes and export exist; generative submit refuses with a TODO; the TF.js reward backend is not generative; Python/SFT/LoRA/serving remain owner-deferred.

**Entry gate (all required):** the TS export→dataset→contract→frozen-eval→registry/promotion/rollback path proven end-to-end without Python; owner names hardware/model/budget; owner explicitly reopens the scope; a real consented dataset and pre-registered plan exist.

**Conditional owner decision dossier (not parallel active work):** candidate paths — (1) compiled-binary LoRA subprocess through the existing `TrainingBackend` contract (timeout/cancel/digest already specified; no Python in-tree; no cloud spend); (2) pinned-deps Python worker per `TODO.llm.md`; (3) real TS generative backend under a separately named owner entry. Dossier contents: measured P2 lift, dataset volumes, resource/budget options, kill criteria, and the SFT→DPO→reward→GRPO ordering. Lift margins sized to resolution and unit count; sub-resolution percentage criteria are inadmissible.

**Acceptance (any future path):** real training and serving artifacts; reproducible provenance; frozen held-out evaluation; explicit promotion/rollback; no silent fallback or fabricated success; no regression across §3.5 classes. **Stop:** until opened, keep the loud refusal. No Python directory/worker, cloud spend, network model fetch, or generative-serving claim is in active scope.

### P5 — Conditional unattended-autonomy deployment proof

**Already complete:** S167 hermetic sabotage tests and existing replay/recovery tests.

**Remaining (owner-gated):** bounded 1h+ `nar run --auto` soak with local model and stated autonomy limits; record health, drives, AIKR pressure, reward/latency trend, memory/event growth with **growth-rate assertions** (consolidation must reclaim); clean shutdown/restart; deploy or exercise an external immutable boundary the agent cannot edit; attempt sabotage against it and verify rejection/escalation. Add chaos cases only for a newly reproduced gap.

**Entry:** explicit owner direction opening Q4 with environment, duration, and runner authorization. **Acceptance:** reproducible soak report with no unbounded growth or guardrail violation; restart/replay equality preserved; external sabotage rejected/escalated; strikes classified per protocol. **Stop:** no >1h soak, external deployment, cloud leg, or provisioning without authorization.

---

## 5. Conditional opportunity lanes (not active; entry required)

### O1 — AIKR stress and comparative degradation
**Entry:** owner acceptance; P1 baseline reconciled. **Method:** stress the **actual AIKR knobs** (`CognitiveParameters`: Bag capacity, maxCycles, derivation depth, LM budget), not OS-level caps. Reuse bounded-degradation and scheduler-fairness benches, `bench:system-one`, the cycle-cost bench, and the capability harness. Optional plain-LM comparison arm defined as **task success under an externally enforced budget** (same inputs, context, and budget) — not "crash vs no crash." Pre-register caps and units; report degradation curves, partial-result validity, posture under pressure, latency/spend. Do not assert superiority in advance. **Stop:** if caps cannot be applied through existing seams, record the limitation.

### O2 — Generated evidence report
**Entry:** owner acceptance. **Method:** reuse the generated-freshness pattern to emit static HTML+JSON into `docs/evidence/`: corpus digests; baselines and per-class variance **with run identity and as-of labels**; honesty allowlist with reasons; gate-corpus incumbent/challenger status; verifier-drift status; P1/P2 reports; soak/stress reports when present. **Where practical, include independent or externally sourced evaluation cases** (license-clean, publicly documented tasks with known ground truth), clearly labeled by provenance and kept separate from training data — reducing self-referential evidence without reopening distribution. Add an `evidence:check` freshness lane only when opened; generate on demand plus freshness-check to avoid merge churn. **Stop:** no public `gh-pages` publication without explicit owner direction.

### O3 — Safety-layer extraction (`@senars/gates`)
**Entry:** a concrete **internal** dogfood need (e.g., the MCP sidecar or a second process wanting gate-only protection) plus owner approval and a falsifiable isolation plan. **Method:** extract gates, firewall types, and boundary fragments with zero NAL/MeTTa dependencies; the isolation gate must fail on **transitive** imports; dependency audit before committing; direct replacement, no shims. Demos in `examples/`: an ActionGate-wrapped tool agent and a PerceptionGate source-quality retrieval path. Manifold extraction deferred (encoder dependency). **Stop:** absent a named need, parked.

### O4 — Discoverability and existing-surface usability
**Entry:** owner acceptance per item. **Method:** documentation and existing surfaces only — an offline first-run guide via `senars setup --fetch`; a shareable proof artifact verified by the standalone `verify-derivation` CLI in a separate process; an MCP integration guide via existing `registerNARTools`/`registerAgentAPI`; one knowledge round-trip demo exercising already-claimed surfaces. No UI/visual work, no packaging. **Stop:** any item requiring new UI, packaging, or a new subsystem is out of scope.

### O5 — Kernel capability extensions (evidence-triggered)
**Entry:** named application need, falsifiable acceptance plan, owner acceptance. Temporal NAL/choice/planning only on a planning-class coverage gap, with verifier table extension and drift test green; schema→MeTTa compilation only where the cycle-cost bench shows repeated-derivation cost and schema-promotion evidence exists; an MLP head upgrade only as a P2 candidate variant under identical pre-registration. Multi-agent frameworks deferred. **Stop:** no new logic family or broad refactor without application need.

---

## 6. Explicitly deferred, parked, or prohibited

1. **Publishing/distribution:** no npm publish, release, tarball/consumer-matrix lane, external consumer/smoke repository, Docker, or packaging push until the owner declares the system completely finished and explicitly reopens.
2. **Publish-stage/full verification:** `verify:full` and fresh publish/build-stage work stood down after S163; no re-take without reopening. Continue authorized Tier-0 and `gate:check`.
3. **Python training worker:** deferred under S154 until the TS seam is proven and the owner names hardware/model/budget and reopens.
4. **Generative SFT/DPO:** keep the loud refusal; never represent reward training as generative.
5. **Cloud live leg and spend:** deferred; use the local/embedded path.
6. **Grounding Q3:** gate shut; no calibration or threshold reopening without owner direction; passive growth tied to mechanism batches.
7. **Extended autonomy Q4:** >1h soak and external runner owner-gated.
8. **UI/visual refinement:** visual/F lanes parked; no tiering, cross-browser work, redesign, or polish without a named owner entry.
9. **Exact-shape/search extensions:** demand/trigger-gated; require battery or audit evidence.
10. **Speculative expansion:** no new logic family, multi-agent framework, parallel dataset/evaluation/registry subsystem, new benchmark framework, simulator, corpus-inflation target, or broad refactor without application need and a falsifiable plan.
11. **Public evidence publication:** `gh-pages` or any public channel requires owner direction; committed `docs/evidence/` only when O2 is opened.

---

## 7. Engineering and evidence protocol

1. Clean `git status`; read the queue and owner gates; if no trigger or accepted task exists, stop rather than manufacture work.
2. Inspect current code and abstractions first; reuse the exporter, dataset schema, training contract, `TfRewardBackend`, `ModelRegistry`, frozen eval, corpus, trend reader, provenance, governance, and state restoration. No parallel versions.
3. Reproduce before fixing; red-first hermetic tests; fix at the mechanism seam.
4. Core TypeScript only unless an owner-approved gate changes it.
5. Honest reporting: unsupported methods refuse explicitly; never report a proposal, stub, mock, or synthetic success as real execution or training.
6. Preserve unit- and session-level train/eval separation, frozen-suite isolation, consent, caller-supplied-only text, redaction, provenance, and digest validation.
7. Preserve wrong-answer posture and all kernel/action governance. Learning scores rank already-permitted candidates; they never change epistemic truth, bypass evidence/grounding gates, grant capabilities, alter risk classification or eligibility, modify sandbox policy, or approve their own changes.
8. Pre-register conditions, baseline, minimum evidence, effect size, independent-unit count, uncertainty method, and vetoes before inspecting results; retain digest-pinned outputs.
9. Distinguish model failures from invalid transport/provider arms via the existing protocol; never discard invalid records or recast them as correct/empty.
10. Each code batch: targeted red/green evidence plus authorized Tier-0; `gate:check` where required; no stood-down heavy lanes.
11. Commit implementation, evidence, and plan/docs separately; update this document in the same session when a queue item changes state.
12. Direct replacement: no legacy compatibility layers, shims, or grandfathering; replaced implementations removed in the same phase with capability preserved or improved.
13. Shadow invariants: feature-off runtime behaviorally unchanged; shadow records replayable; promotion explicit, opt-in, reversible; post-promotion watch with automatic rollback on reproducible breach.
14. Regression is a reproducible mechanism confirmed by bounded re-run. Reconcile predecessor bookkeeping when freezing TODO24; never restate historical metrics as current without verified run identity.

---

## 8. Execution order and dependencies

1. **P0** — establish experimental eligibility (features, consent, volumes, units, staged owner decisions). *First deliverable.*
2. **P1** — establish the evidence baseline (reconcile runs; classify phenotypes; confirm mechanisms only with evidence).
3. **P2.0 + P2.A** — establish experimental validity (seam audit, counterfactual proof, authority invariants, pre-registration) and execute Stage A mechanism validation.
4. **P2.B** — demonstrate application improvement with application-specific experience and genuinely held-out units.
5. **P3** — implement one evidence-driven improvement, only on a confirmed mechanism.
6. **P4 / P5** — conditional strategic opportunities; independently owner-gated; never prerequisites for P0–P3.
7. **O1–O5** — opportunistic development; open only when their stated conditions establish a concrete reason.

A failed or inconclusive P1/P2 is a valid outcome and may justify stopping without a code change.

---

## 9. Definition of TODO25 completion

Record one evidence-backed outcome, with the **Learning Lift Evidence Report** committed wherever P2 executed:

- **Outcome A — Demonstrated learning lift:** a real model trained on eligible experience improves a pre-registered held-out application metric over the incumbent across an adequate independent-unit count, passes every veto class, and is reproducible. Learned behavior remains opt-in until explicitly approved. The improvement cycle (§0.1) is thereby demonstrated once, end-to-end.
- **Outcome B — Falsified learning hypothesis:** no meaningful lift, inadequate data or units, unprovable counterfactual validity, instability, or a veto regression. Candidate rejected; incumbent remains; limiting factor and next falsifiable opportunity recorded.
- **Outcome C — No valid entry:** no eligible data, reconstructible features, fit seam, owner approval, or confirmed defect. Queue dormant; evidence and constraints recorded; **a concrete entry-creation step is named** (e.g., enable capture; accumulate N eligible units; establish a branching seam), so dormancy is not terminal. No speculative implementation added.

If any conditional lane opened, its evidence or stop record is also committed. In all outcomes, TODO25 leaves SeNARS at least as honest, reproducible, governed, and usable as the S167 baseline.

---

## 10. Appendix — **Owner adoption required**: proposed non-circular exit for the S161 distribution freeze

**This appendix is a proposal only. The existing distribution restriction remains unchanged until the owner explicitly adopts a revised definition of "completely finished." Nothing here authorizes packaging, publishing, or build-stage work.**

The current predicate is circular: consumability proof requires distribution work, which requires the system to be "finished." The proposed separation removes the circularity:

**(a) Pre-distribution evidence — achievable under current gates; would define "finished" if adopted:**
- [ ] P0 Eligibility Report and P1 Baseline Reconciliation Report committed.
- [ ] P2 outcome recorded (lift / falsified / no-valid-entry) with the Learning Lift Evidence Report and digest-pinned provenance.
- [ ] Any P3 fix reproducible, regression-tested, and matched-condition verified.
- [ ] Q4 soak and external-runner enforcement proof **[only if P5 opened]**.
- [ ] Generated evidence report freshness-gated **[only if O2 opened]**.

**(b) Post-reopening consumability proofs — the first tasks *after* packaging is reopened, not preconditions:**
- [ ] External consumer journey from an approved channel with zero source-tree access.
- [ ] First-run and proof-artifact usability evidence **[only if O4 opened]**.

Adopting this changes the definition of "finished"; it does not reopen publishing, build-stage work, or any parked lane.

---

## 11. Historical source pointers

`TODO17.md` (cleanup, dogfood consolidation, integrity, owner-gated publishing); `TODO18.md` (robustness-first, direct replacement, owner-gated heavy lanes); `TODO19.md` (cognitive/application work, standing evidence, mechanism triggers); `TODO20.md` (real-world demonstrability, application-class evaluation); `TODO21.md` (owner areas A–F and H; G deferred); `TODO22.md` (reconsolidated work, owner gates, verification state); `TODO23.md` (closed queue, baselines, carried constraints); `TODO24.md` (TS training seam, real TF.js reward trainer, capability corpus and live runs, grounding challenger evaluation, S167 autonomy/replay evidence); `TODO.llm.md` (canonical episode format, governance, SFT→DPO→reward→GRPO ordering — Python sections deferred, not adopted).

