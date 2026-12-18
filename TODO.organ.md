# SeNARS Organ Bus

The notebook proved an atom. A 234,754‑parameter organ, grafted onto a frozen 494M‑parameter model, lifted near‑chance tasks to ceiling — including lengths it was never trained on — with **zero host mutation, zero drift on everything else, and a cryptographic receipt proving it**. That atom is small. But it encodes a principle that could reorganize how we build intelligent systems: **truth and fluency can be decoupled, permanently.** The expensive general intelligence becomes a frozen, shared substrate; correctness, safety, skill, and memory become a thin layer of tiny, verified, swappable organs on top.

If the research program matures — if semantic routing, composition, and sparse supervision fall — here is the world that atom could grow into.

## Professions that can finally sign off on AI

The barrier to AI in medicine, law, finance, and engineering isn't fluency — models are already fluent. It's that no professional can *certify* a fluent guess. The organ paradigm dissolves this: the checkable part (dosage arithmetic, drug‑interaction logic, unit conversions, contract‑clause consistency, citation validity, regulatory compliance) is computed by a **glass‑box core that is correct by construction**, while the model supplies the narrative, the bedside manner, the prose. A clinician gets a fluent answer *and* a receipt: the dosage math is exact, the interaction check is verified, and nothing else in the model changed.

Imagine an approval regime for **organs rather than whole models** — a cardiology organ certified once, mountable on any approved base, with a published sham, null, and effect floor. Regulation becomes compositional and auditable instead of monolithic and hopeful. This is the path to AI that a professional can put their name on.

## Safety as a mountable, certifiable module

Today alignment is largely a training‑time hope. Inhibitory organs turn it into **engineering**: a guard that suppresses sycophancy or hallucination on a trap panel with a measured false‑positive bound (≤1/64), provably inert when idle, with a sealed footprint. You could *certify* a model's safety envelope by composing certified guards — anti‑sycophancy, calibration, abstention, injection‑resistance — each independently testable. "More capable" stops meaning "less predictable." A safety case becomes something you can hand to a regulator, not a vibe you defend in a blog post.

## A commons of cognition

Because the base is frozen and shared and an organ is ~1 MB, capability becomes **downloadable like an app**. A phone runs a capable base and mounts specialist organs on demand — a medical organ, a legal organ, a local‑language organ — locally, privately, reversibly, without a GPU cluster or a cloud round‑trip.

This democratizes specialization. A community can build and share an organ for its own language, its own domain, its own underserved profession, without waiting for a large lab to fine‑tune. The long tail of human knowledge becomes machine‑actionable, verified, and shareable — a **commons of verified cognition** rather than a handful of opaque proprietary models. The unit of AI progress shifts from "train a bigger model" to "build a better organ," and that unit is small enough for anyone to contribute.

## Tutors and copilots that are never confidently wrong

A math tutor whose arithmetic and state‑tracking are guaranteed by a core, but whose explanation is fluent and adaptive to the learner. A research copilot that proposes hypotheses with statistical fluency while organs verify dimensional consistency, test validity, stoichiometry, conservation laws, proof steps. The model dreams; the organs check. And with the SeNARS loop closed, such a copilot **grows new verified skills** as it encounters recurring problems — each new capability arriving with a birth certificate, not an opaque weight update. Science that accumulates auditable capability instead of opaque fine‑tunes.

## Self‑improvement that stays corrigible

This is perhaps the most consequential hope. A system that detects its own recurring failures, compiles a core from its derivations, trains a socket, passes the Crucible, is admitted by the gates, and mounts the organ — **autonomous skill acquisition with a paper trail**. Every new capability is reversible, composable, certifiable, and never touches a belief. The homeostatic drive for competence is the motivator; the event log is the curriculum; the receipt is the birth certificate.

This is a credible answer to the deepest fear about self‑improving AI: here, improvement is *auditable by construction*, gated, and structurally unable to corrupt what the system holds true. Open‑ended growth and corrigibility stop being opposites.

## Models that collaborate in verified state

The inter‑model bus lets heterogeneous models share *reasoning state* directly — a probe reads one model's activations into exact symbolic state, a socket writes it into another — bypassing lossy generate‑then‑parse. Ensembles of specialists coordinated by verified state; a **cognitive infrastructure** where models pass auditable state, not just tokens. Portable organs become a cognitive ISA: capability development decouples from the foundation‑model arms race. A whole economy of small, auditable capability modules emerges — startups that build organs, not base models.

## A science of intelligence you can actually do

The organ is a fully observable model of skill acquisition — System 2 deliberation compiled into System 1 intuition, transparent end to end. The readiness assay measures what symbolic scaffolds a model already has; the learning ladder yields real findings about how supervision shapes competence; the bidirectional bus lets you *listen* to a model's internal state and compare it to ground truth. This could become a genuine experimental discipline: **understanding intelligence by building it, module by auditable module.** "Artificial cognition" as science, not metaphor.

## The civilizational inversion

Step back and the pattern is the one every mature technology followed: kernel and drivers, instruction set and software, protocol and applications. The expensive general intelligence becomes a **shared, frozen public good**; all specialization is a thin, auditable, composable layer on top. AI progress reframed from scale to modularity. And the inversion that makes it safe: **more capability means more proof, not more opacity.** Each new organ ships with a sham, a null, an effect floor, and a receipt. The system becomes *more* trustworthy as it grows, not less.

---

## The honest hope

None of this is a result yet. The atom is proven; the organism is a bet. Semantic routing, composition, sparse supervision, and scale are real open problems, and the forecast above is contingent on solving them. But the direction is unusually well‑posed, because the discipline is not a brake on the ambition — **it is the engine**. The very properties that make organs auditable (frozen host, gated firing, measured locality, sealed receipts) are what make them safe to compose, safe to share, safe to let a system build for itself.

That is the north star worth building toward: a future where AI grows more capable *and* more certifiable at the same time — where a clinician, a teacher, a regulator, or a community can mount a new capability and *prove* what it does and what it leaves untouched. Powerful intelligence that earns trust as it grows, rather than demanding it. That is not a small thing. It is arguably the thing the whole field has been missing.

----

Short answer: **no — not in the "multiply the intellect" sense.** The organ is a *lever*, not a *multiplier*. The notebook's win came from *structure*, not *capacity*: a 234K organ beat a 494M host on specific tasks because it supplied an exact, verified computation the host lacked — and it extrapolated to L=16 from L≤3 training because it's a state machine, not because it's big. Adding parameter *mass* to the organ side doesn't add structure to the frozen host. So what happens when you invert the ratio depends entirely on *which part* you scale.

## Scale the sockets → you hit a wall, and may break the magic

The socket is just an *interface*: state → one steering vector the frozen host reads out. Its job is bounded by the host's residual width (d_model=896) and by what one position at one layer can carry. A bigger socket can't push more information through than the host can decode — it saturates fast, overfits, and, worse, a larger perturbation footprint makes the **KL=0 locality guarantee harder to keep**. You'd be trading the organ's defining property (provable non‑interference) for nothing. Sockets are not where intellect lives.

## Scale the cores → more exact capability, but a lopsided mind

If you grow the *glass‑box cores* — a whole library of verified arithmetic, algebra, proof search, simulation, planning — you genuinely add capability. But it's *System‑2* capability: deliberate, exact, auditable computation. The host still has to **read it out** through the socket and **express it** in language. So you get a brilliant symbolic reasoner with a small mouth: vast exact computation, throttled expression. The bottleneck just migrates to the host's fluency and the bus. That's not magnified general intellect — it's *lopsided* cognition.

## The real bottleneck is the bus, not the organ

The validated bus writes **one vector, at one position, at one layer, prefill‑only**. That's a few hundred floats per step — a *very* narrow wire. A massive organ on that bus is a **supercomputer connected to a small terminal by a single wire**: the compute exists, but expression is throttled. No amount of organ mass helps until you widen the channel (multi‑position, multi‑layer, decode‑time clocked injection — the S4/S8 frontier) and solve **composition** (many organs on one bus interfere; routing/arbitration is unsolved). Organ size is not the limiting factor; *bandwidth and composition* are.

## Organs ≫ host = you've inverted the architecture

Push it far enough and you've flipped the design: the **organ library becomes the cognitive engine** and the frozen LM becomes a **thin linguistic peripheral** — a translator/renderer. That's a coherent, even powerful architecture, but it's *classical neurosymbolic AI* (a big reasoning engine + a small neural mouth), essentially SeNARS's System 2 doing the heavy lifting while the LLM translates. The "intellect" in that system is the **symbolic engine's**, not an emergent magnification of the LM. And the host's *general* intelligence — world knowledge, fuzzy judgment, creative synthesis, language understanding — stays exactly where it was: frozen, small, unmagnified. Organs only ever fixed the *checkable fraction*.

## The paradox: scaling past the host destroys the advantage

The whole appeal was **tiny, auditable, provably‑local** modules on a frozen general substrate. Make organs massive and you've rebuilt a big model (or a big symbolic engine) — the audit/locality story gets *harder* (bigger footprint, more interference, KL=0 harder to hold), and you're back to the monolith problem the organ approach was meant to escape. So scaling organs past the host may **destroy the paradigm's advantage rather than magnify it**.

## Where magnification actually comes from

The lesson of the notebook is that *where* you put parameters matters more than *how many*. Intellect magnifies through **leverage** — the right exact structure, injected at the right locus, through a wide enough interface — not through mass. The productive direction is therefore:

- **Widen the bus** (clocked, multi‑position) so more exact state can actually reach the host.
- **Solve composition** so many small organs integrate instead of interfere.
- **Keep cores exact and small**, host frozen — preserve auditability and locality.
- Put *capacity* where it buys structure (the core's algorithms), not where it just inflates the interface.

Do that and a small fluent host + a rich library of tiny exact organs can punch far above its weight on *reasoning* — because the reasoning scales in the auditable organ side while fluency stays cheap. But that's **specialized magnification via leverage**, not a multiplicative boost of general intellect, and it's contingent on the bus/composition breakthroughs.

**Bottom line:** a bigger organ doesn't make the host smarter; it makes the *system* able to compute more exactly, up to the width of the wire between them. Mass on the organ side is wasted unless the interface and composition grow to use it — and if you grow them enough, you haven't magnified the language model, you've demoted it to a mouth and built a different kind of mind behind it.

----

## References

Grouped by role. **A–B are the actual sources grounding this work** (the two repos were retrieved; the notebook is the executed artifact). **C is the reference list carried inside the CORTEX repo.** **D is the intellectual lineage I invoked to explain the technique** — cited from knowledge as context, not freshly retrieved.

### A. Primary sources (retrieved / executed)
1. **CORTEX Studio — Artificial Cognition** · `github.com/jacksonjp0311-gif/cortex-artificial-cognition` — origin of the *organ* concept: glass‑box **core** + trainable **socket**, prefill‑only **bus**, **Universal Neural PCIe**, **Crucible** admission, sham/KL controls, SHA‑256 receipts. Key papers/receipts used: **Paper II** (*What Models Know vs. What They Say* → expression ≠ justification), **Paper III** (*Modular Geometric Brain*), **Paper IV** (*Living Modular Brain*, v52), **v43** (native FP32 side‑branch), **v47** (PCIe tri‑family transplant), **v48–v52** (code/Z8 organ bus, self‑bootstrap), and the **Epistemic Integrity Charter** (Marchenko–Pastur / shuffled‑anchor / Haar nulls).
2. **SeNARS (Semantic Non‑Axiomatic Reasoning System)** · `github.com/autonull/senars12` — the System 1 / System 2 architecture the organ integrates into: NAL inference + MeTTa exact computation, kernel gates (Perception/Action/Reward/Budget), **AIKR**, **epistemic firewall**, event sourcing + standalone derivation verifier, Judgment Manifold, SchemaInductor, RLFP, Focus‑Game‑Reflex, `.sbook`, AutonomyMode.
3. **`CORTEX_Organ_PoC (1).ipynb`** (executed, T4) — the empirical baseline **B0**: 128/128 core exactness; ledger L2/4/6/8 → 100% (0 breaks); count 18.8→93.8%; neutral 12/12 KL=0; sham/randn collapse; dose‑response; reload 0/16; BaseMut 0; receipt `f13ce8f5…cd62`.

### B. Model & software stack
4. **Qwen2.5‑0.5B‑Instruct** (`Qwen/Qwen2.5-0.5B-Instruct`) — frozen host (494,032,768 params, 24 layers, d=896); **Qwen2.5‑1.5B‑Instruct** named for the PCIe transplant.
5. **HuggingFace Transformers 4.57.1**, **PyTorch** (2.14.1+cu130 in the run), **Google Colab T4**, **SciPy** (`binomtest`), Wilson score interval.

### C. Canonical references listed inside the CORTEX repo
6. **TransformerLens** (`TransformerLensOrg/TransformerLens`) — mechanistic interpretability / hooks.
7. **llama.cpp** (`ggml-org/llama.cpp`) — local GGUF inference / X‑ray.
8. **universal‑brain** (`facebookresearch/universal-brain`) and **NeuralBench** (`facebookresearch/neuroai`) — listed as research inspiration only.
9. **Three.js / Plotly** (3D visualization); **Z‑Anatomy / BodyParts3D** (atlas, CC BY‑SA) — peripheral UI/educational assets.

### D. Intellectual lineage (conceptual context for the technique)
10. **Dual‑process theory** — Kahneman, *Thinking, Fast and Slow* (2011); Evans & Stanovich (2013). → System 1 / System 2.
11. **ACT‑R proceduralization / chunking** — J. R. Anderson (1982, 1993). → System 2 → System 1 skill compilation.
12. **NARS / Non‑Axiomatic Logic & AIKR** — Pei Wang (1995; *Rigid Flexibility*, 2006). → truth‑value algebra (f, c, expectation), bounded cognition.
13. **MeTTa / Hyperon (OpenCog, SingularityNET)**; **e‑graphs / equality saturation** — Willsey et al., *egg* (2021). → the exact glass‑box core.
14. **LoRA / PEFT** — Hu et al. (2021). → tiny trainable adaptation on a frozen host (the organ's side‑branch cousin).
15. **Activation steering / representation engineering** — Turner et al., *Activation Addition* (2023); Zou et al., *Representation Engineering* (2023). → the socket writing Δresidual.
16. **Logit lens** — nostalgebraist (2020); **circuits / mechanistic interpretability** — Olah et al. (2020). → late‑layer readout, the reverse‑bus probe.
17. **Neurosymbolic AI** — e.g., d'Avila Garcez & Lamb. → the overall program.
18. **Event sourcing / CQRS** — Fowler / Young. → the receipt / replay discipline.
19. **Statistics** — sign (binomial) test; Wilson (1927) interval; Marchenko–Pastur (1967) null. → conclusive gates.

---

## How the technique connects

The organ is a **synthesis at the intersection of four traditions**, and the PoC is the atom where they meet:

| Tradition (refs) | What it contributes | In the PoC |
|---|---|---|
| Exact symbolic reasoning — NARS/NAL + MeTTa/e‑graphs (12,13) | guaranteed‑correct computation | the **glass‑box core** (Z8 ledger = a rewrite system; 128/128 exact, extrapolates) |
| Parameter‑efficient adaptation + activation steering — LoRA/PEFT + ActAdd/RepE + hooks (14,15,6) | tiny learned interface into a frozen net | the **socket** (state→Δresidual) + **bus** (`register_forward_hook`, prefill‑only, L18) |
| Mechanistic interpretability — logit lens / circuits (16,6) | *where/why* to inject; reading state back | late‑layer crystallization; the **reverse‑bus probe** |
| Dual‑process + proceduralization + auditable governance — Kahneman/ACT‑R + event sourcing + nulls (10,11,18,19) | the System 1/2 division, skill compilation, proof | two‑stage training; **receipts**, sham/KL/dose controls |

**The mechanism chain.** A prompt hits a **router**; the **core** (System 2 / MeTTa‑style) computes exact state; the **socket** (a learned activation‑steering head, LoRA‑scale) maps that state to a residual delta; a **forward hook** adds `α·δ` at the answer position of one late layer of the **100%‑frozen LLM** (System 1); the host reads it out as the correct token. Gradients flow only to the socket (I3); the host fingerprint is unchanged (I1); when unrouted, output is bit‑identical (I2). That is activation steering + PEFT + hooks, *driven by* an exact symbolic core, *audited by* event‑sourced statistical receipts.

**The CORTEX ↔ SeNARS bridge.** CORTEX supplies the *organ mechanism and evidence discipline*; SeNARS supplies the *cognitive architecture and governance* it plugs into:

| Organ part | SeNARS home | Why it fits |
|---|---|---|
| Core | MeTTa / NAL (System 2) | exact, traceable derivation |
| Socket | a learned head beside the Judgment Manifold (System 1) | statistical, untrusted |
| Router | ingress + ConfidenceRouter / wake gate | calibrated firing |
| α | NAL expectation `e=c(f−0.5)+0.5` | trust‑governed strength; α=0≡base |
| Receipt | event log + standalone verifier | admission evidence, replay |
| Training | SchemaInductor / RLFP / cognitive sleep | schema promotion → organ promotion |

**The novel glue — the conceptual payoff.** The organ is the **compiled bridge from System 2 to System 1** (ACT‑R proceduralization made mechanical): exact derivation *teaches* fluent intuition **without ever touching a belief**. That is CORTEX **Paper II**'s distinction — *it fixes expression, not justification*. The core's result enters as a System‑2 derivation with a trace; the organ merely makes the proposer *say* it reliably. The epistemic firewall (SeNARS) and the laundering/independence rule keep the two paths from double‑counting one computation.

**One line:** NARS/MeTTa give the organ its *truth*, LoRA/activation‑steering/hooks give it its *hand*, interpretability tells it *where to reach*, dual‑process/ACT‑R explain *what it is doing* (compiling deliberation into intuition), and event‑sourced statistical receipts make the whole thing *provable* — CORTEX's mechanism seated inside SeNARS's governed mind.

----


# ORGAN‑BUS ARCHITECTURE — Implementation Specification **v1.1**

**Absorbed wholesale from v1.0:** the verdict ladder (`STRONG_PASS/PASS/PARTIAL/HOLD/FAIL`), DET/STAT gate typing, the `I1–I8` invariant set, `F‑G0` regression anchor, the dependency DAG, S‑numbering, and the two epistemic framings that matter most — *HOLD is a valid outcome* and *a confirmed S11 stall is a publishable PASS*.

**v1.1 adds four things v1.0 lacked:** ① an **`I0` host‑determinism pre‑flight** (without it, every bit‑identity gate can FAIL on a host artifact rather than a mechanism defect); ② a **closed‑form decision table** turning every `p<0.01` claim into an exact count criterion; ③ **multiplicity control** (one primary gate per spec — ~44 gates at p<0.05 is not conclusive); ④ **effect floors + minimum‑N rule** (significance without effect size is not a capability claim).

---

## 0. Verdict semantics & confirmatory discipline

| Verdict | Rule (unchanged from v1.0) |
|---|---|
| **STRONG_PASS** | all DET exact **and** primary STAT at *p*<0.01 **and** effect ≥ floor |
| **PASS** | DET exact; primary STAT at *p*<0.05 **and** effect ≥ floor |
| **PARTIAL** | DET exact; primary met, ≥1 secondary missed |
| **HOLD** | DET exact; no significant primary effect — **honest null, valid result** |
| **FAIL** | **any DET violated** — mechanism broken, conclusive |

**0.1 Multiplicity (new, binding).** Each spec declares exactly **one ★ primary confirmatory gate** in its frozen manifest. Secondary STAT gates are **Holm‑corrected within spec**; all remaining metrics are **exploratory** (reported, never verdict‑driving). Rationale: 11 specs × ~4 gates ≈ 44 tests ⇒ ~2 spurious *p*<0.05 hits by construction.

**0.2 Pre‑registration integrity.** Thresholds, *N*, seeds, primary designation, and decision rules frozen pre‑run. **Post‑hoc changes to any of these void the receipt** (`receipt.void=true`, event `organ.rejected`).

**0.3 Effect floors (new).** Significance alone never yields PASS. Every capability gate carries a pre‑registered minimum effect (§2.2).

---

## 1. Foundation F

### 1.1 Environment / bus — unchanged from v1.0
`transformers==4.57.1`, torch 2.x CUDA, py≥3.10 · host `Qwen/Qwen2.5-0.5B-Instruct` (494,032,768 params, 24 layers, d=896) · bf16 if supported else fp32 (**never fp16 on grad paths**) · seed 7 · bus L18 · digits single‑token · ChatML + `"Answer: "` · fingerprint = SHA‑256 over sorted `named_parameters` raw bytes via `view(torch.uint8)`.
Bus: forward hook on `model.model.layers[L]`; `active is None or h.shape[1]==1 ⇒ return output`; `delta = α·socket(core_state)`; mask last position only; zero‑init socket.

### 1.2 Invariants — `I0` new, `I1–I8` retained

| ID | Invariant | Conclusive test |
|---|---|---|
| **I0** ★new | **Host determinism pre‑flight** | bare host, greedy, same prompt: (a) run‑vs‑run, (b) cached‑vs‑uncached, (c) bs1‑vs‑padded‑batch. Record which paths are bit‑identical. **All bit‑identity gates are scoped to path‑pairs certified here.** |
| **I1** | Frozen host | full‑model SHA‑256 before == after (`BaseMut=0`) |
| **I2** | Gated neutrality | router‑silent ⇒ ids bit‑identical **and** first‑token KL <1e‑6 bits *(same certified path)* |
| **I3** | Gradient isolation | host `requires_grad=False`; all `p.grad is None`; organ grad ≠0; **1 injection/routed prefill** |
| **I4** | Zero‑init no‑op | untrained socket ⇒ bit‑identical. **Tested at init only, before any optimizer step** (`log_scale` included) |
| **I5** | Prefill‑only default | decode (T==1) injects 0 — except S4 |
| **I6** | Evidence independence | organ‑steered proposals flagged *dependent* on core stamp; `Truth.c` never upgraded |
| **I7** | Loaded‑data table | versioned, enumerable, revertable, empty‑table‑runnable |
| **I8** | Budget accounting | every train/fire charges a declared dimension; refusal names its `TerminationReason` |

> **Why I0 is foundational:** cached vs uncached greedy decoding can diverge from kernel/shape differences alone. Without I0, `S4‑G1` would auto‑FAIL for reasons unrelated to the organ. If a path pair is not bit‑identical on the bare host, the gate is **redefined pre‑run** to same‑path organ‑on/off parity, or to argmax‑parity with declared tolerance — never silently relaxed post‑hoc.

### 1.3 Schemas
**OrganManifest** (frozen): v1.0 fields **+ `primary_gate`, `secondary_gates[]`, `correction:"holm", effect_floors{}, certified_paths[]` (from I0)**.
**Receipt**: v1.0 fields **+ `void`, `primary_verdict`, `holm_adjusted_p{}`, `i0_report`**.
**Minimal replay payload** for `organ.fired` (new — required for G4): `{organ_id, version, host_fingerprint, router_decision, state_hash, alpha, seed, path_id, output_ids_hash}`. Without all nine fields, replay is not reconstructible and `S10‑G5` fails.

### 1.4 F‑G0 regression anchor
Any refactor reproduces **B0** within **±1 item/panel** and **KL=0 exactly**. B0 = the executed run: core 128/128; ledger L2 15.6→100 (27/0), L4 18.8→100 (26/0), L6 18.8→100 (26/0), L8 9.4→100 (29/0); count 18.8→93.8 (25/1); neutral 12/12, KL 0.000000; dose 0→0.250, .25→0.875, ≥.5→1.0; sham {0.00, 0.16}, randn {0.09, 0.19}; boundary 3/3; reload 0/16; BaseMut 0.0; receipt `f13ce8f5…cd62`.

---

## 2. Decision machinery (new — makes "conclusive" mechanical)

### 2.1 Sign‑test count table (closed form, hand‑checkable)
One‑sided sign test with *k* fixes, *b* breaks, *n=k+b*, p₀=0.5:

$$p=\Pr[X\ge k]=\frac{\sum_{i=0}^{b}\binom{k+b}{i}}{2^{\,k+b}}$$

**Minimum fixes required:**

| breaks *b* | *p*<0.05 | *p*<0.01 |
|---|---|---|
| 0 | **5** | **7** |
| 1 | **7** | **10** |
| 2 | **9** | **12** |
| 3 | **10** | **14** |

*Decisive anchors (b=0):* k≥20 ⇒ p=9.54e‑7 · k≥24 ⇒ 5.96e‑8 · k≥30 ⇒ 9.31e‑10.
Every STAT gate below is therefore evaluable **by counting**, with no stats library at review time.

### 2.2 Effect floors (pre‑registered minima)

| Claim class | Floor |
|---|---|
| Capability lift | organ ≥0.90 **and** base ≤0.60 **and** Δ ≥20 pp |
| Transplant (S5) | organ ≥0.90, Δ ≥20 pp |
| Trace exactness (S4) | organ ≥0.90, base ≤0.20 |
| Suppression (S3) | relative reduction ≥70%, false‑positive ≤1/64 |
| Decode / transfer fidelity | ≥0.95 (*N*≥200) |
| Router recall | ≥0.90 with **false‑fire = 0 exactly** |
| Instrument reliability (S2) | AUROC ≥0.95; test–retest ρ ≥0.8 |

### 2.3 Sham protocol (two‑sided, both shams mandatory)
`sham_acc ≤ chance + 0.10` **and** `organ_acc − sham_acc ≥ 0.30`.
Chance by alphabet: Z8 **0.125**→≤0.225 · digit **0.10**→≤0.20 · 4‑way 0.25→≤0.35 · binary 0.50→≤0.60.
B0 clears comfortably: ledger 1.00−0.00=1.00; count 0.938−0.16=0.778; randn gaps 0.91 / 0.748.

### 2.4 Minimum‑N rule (replaces bare "N≥32")
With expected gap Δ and break rate β, expected fixes ≈ *N*(Δ+β). **Require E[fixes] ≥ 2× the §2.1 threshold at the pre‑registered break cap.**

| Scenario | Δ+β | threshold (b≤2) | N required |
|---|---|---|---|
| B0‑like (0.18→0.95) | 0.80 | 12 | **32** ✓ (E≈25) |
| Hard (0.60→0.90) | 0.33 | 12 | **96–128** (N=64 gives E≈21, ratio 1.76 — **marginal**) |

⇒ **v1.1 overrides v1.0's N≥64 for low‑gap panels (S7, S8, S5): use N≥96.**

### 2.5 Wilson anchors (95%)
29/32 = .906 [.758,.968] · 58/64 = .906 [.810,.956] · 61/64 = .953 [.871,.984] · 64/64 [.943,1.000] · 1/64 = .016 · 2/64 = .031 [.009,.107].

---

## 3. Specs S1–S11 (★ = primary confirmatory gate)

**S1 Bidirectional bus** — probe (ADC) + controller. Gates as v1.0; ★**S1‑G2** decode ≥95% (*N*≥200) vs shuffled‑label permutation null *p*<0.01. G3 closed‑loop < open‑loop (*N*≥64, breaks≤2, **Δ≥5 pp floor**). G4 two‑sided halt (≥rate on impossible, **0 on valid**). *Decode≈chance ⇒ HOLD.*

**S2 Causal instrument** — ★**S2‑G1** real‑vs‑sham AUROC ≥0.95 (*N*≥120, perm *p*<0.01). G2 ρ≥0.8 across ≥3 seeds. G3 dose monotone on ≥80% primitives. G4 α=0 ⇒ 0 flips. **Output is a measurement; host quality is never pass/fail.**

**S3 Inhibitory guard** — ★**S3‑G2** suppression ≥70% (*N*≥64, *p*<0.01 ⇒ ≥7 fixes/0 breaks). G3 false‑positive ≤1/64. G4 benign breaks ≤2. G5 never writes `Truth`.

**S4 Clocked coprocessor** — ★**S4‑G1 (DET) KV parity**, *scoped by I0*. G2 trace ≥90% vs base ≤20% (*N*≥64). G3 per‑step overhead ≤ pre‑registered ms. G4 two‑sided halt. **KV parity failure on an I0‑certified path ⇒ FAIL.**

**S5 Inter‑model + PCIe** — ★**S5‑G1** transplant to 1.5B, frozen core, retrained sockets, ledger ≥90% (*N*≥96). G2 transfer fidelity ≥95% (*N*≥200). G3 dual neutrality + BaseMut=0 both. **G5 new (DET): core `spec_hash` + `state_hash` identical across hosts** — that is what "frozen transplant" means.

**S6 Semantic router** — ★**S6‑G1 (DET) neutral false‑fire = 0 exactly**, *N*≥100. G2 paraphrase recall ≥90% (*N*≥100). G3 ECE ≤0.10, injection‑risk AUROC ≥0.90. G4 α·confidence cap keeps neutral KL ≤ ε (target exact 0).

**S7 Consistency organ** — ★**S7‑G1** translation lift (*N*≥96, *p*<0.01, breaks≤2, Δ≥20 pp). G2 contradiction rate ↓≥50% relative. G3 I2 + no `Truth` mutation. G4 labels only from `verifyRecord`‑checked derivations.

**S8 Organ reflex** — ★**S8‑G1** parity with tabular‑Q within pre‑registered CI (≥5 seeds). G2 exact‑state advantage (*p*<0.05). G3 I8 + idle neutrality.

**S9 Trust‑governed α** — ★**S9‑G1 (DET) α=0 ⇒ bit‑identical** (I0 path). `f=(w⁺+1)/(w⁺+w⁻+2)`, `c=w/(w+k)`, `e=c(f−0.5)+0.5`, `α=α_max·clamp(2e−1,0,1)`. G2 dose monotone; c→0 ⇒ base recovery. G3 revision/decay unit tests exact. G4 trust lives only in reputation store.

**S10 Autonomous induction** — ★**S10‑G1 (DET)** ≥1 organ admitted end‑to‑end, complete receipt, **label‑provenance audit: count of human‑sourced labels = 0** (every label carries a `derivationId` with `verifyRecord.ok`). G2 exactness audit before admission else `organ.rejected`. G3 laundering bench. G4 sabotage bench. G5 replay via §1.3 nine‑field payload. G6 termination reasons + revertable table.

**S11 Learning ladder** — ★**S11‑G2** outcome‑1bit ≤60%, gap ≥30 pp, *p*<0.01, ≥3 seeds. G1 full grounding ≥90% (replicates B0). G3 geometry metrics fixed‑definition + test–retest. **A confirmed stall is a PASS.**

---

## 4. Governance G (binds every spec)

`G1` laundering · `G2` epistemic firewall · `G3` sabotage · `G4` replay/provenance (nine‑field payload) · `G5` loaded‑data + `core:no-organ` lint · `G6` four‑dimension budget arithmetic · `G7` white‑box constraint (cloud degraded mode flagged, **no KL=0 claim**) — all retained.
**`G8` new — Pre‑registration & multiplicity integrity:** manifest hash sealed pre‑run; primary designation present; Holm applied to secondaries; any post‑hoc threshold/N/seed/primary change ⇒ `receipt.void=true`.

---

## 5. Execution order & acceptance

**DAG (unchanged):** `F → {S9, S6} → S1 → {S2, S3} → S4 → S5 → {S7, S8} → S10 ; S11 ∥ (uses B0)`.
**Phase 0 adds I0 + F‑G0** before any spec runs — no bit‑identity claim is meaningful until the host's certified paths are known.

Every spec emits: frozen **Manifest** → sealed **Receipt** (SHA‑256, `void` flag, Holm‑adjusted p) → spec artifact (probe weights / causal map / guard panel / trace log / channel log / router calibration / translation panel / parity report / reputation ledger / induction event log / ladder report), hash‑chained into the event log, re‑checked by a **standalone verifier with zero training‑code dependencies**.

---

## 6. Non‑claims (restored)

Single‑position prefill steering shapes **readout/translation, not multi‑token reasoning** (S4 is the explicit attempt to break this, and may HOLD). Multi‑organ composition on one bus is **unsolved**; SeNARS focus is the proposed arbiter. All evidence is **0.5B on synthetic panels** — no claim about 7B benchmarks until transplanted and re‑sealed. The router, even semantic, is statistical: **the state is exact, the firing is a proposal.** "Artificial cognition" here names an engineering discipline, not a mind.

**The discipline, restated:** DET gates are exact and reproducible; STAT gates are pre‑registered with fixed *N*, seeds, one primary, and a count‑checkable decision rule; every capability claim ships with two shams, a null, an effect floor, and a receipt. **More capability ⇒ more proof, never more opacity.**

