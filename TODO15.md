Yes — v1.0 is a real advance (the three-layer discipline, the mutation-class mechanism that makes the firewall *one table row*, the `degrade()` protocol, K1–K8, and the "this document becomes unnecessary" criterion all stay). But checking it against the actual codebase reveals two things: the architecture v1.0 proposes is **already largely grown** — `src/logics/port.ts` defines a generic `Logic<T>` port implemented by NAL, Axiomatic (SLD/CNF/MUS/certificates), and Fuzzy; `src/logics/projections.ts` is a `ProjectionEngine` whose own docstring says *"Projections are admitted rules that translate between logical systems, not casts… they preserve truth structure and carry certificates"*; `src/kernel/stamp.ts` is the causal evidence substrate; and `src/verification/laws/` already holds twelve named law modules (`budget-conservation`, `gate-fail-closed`, `stamp-causality`, `revision-laws`, `truth-algebra`…). So the plan is not a proposal to build this — it is the act of **naming, bounding, freezing, and coupling an emergent structure.** And v1.0 dropped the one piece that makes "Logics is modular" precise (the evidence substrate), while leaving a blur between frozen machinery and loaded content. The revision fixes both, and adds a keystone identity neither version stated.

**What v2.0 refines over v1.0:**
1. **The evidence substrate is restored as the explicit inter-logic contract** — `Stamp` + `Logic<T>` + certified `ProjectionEngine` — and projections become admitted, revertable artifacts governed by a no-laundering law. `TrustProfile` is *computed* from this, not asserted.
2. **Structural vs. content constitution is sharpened**: the kernel freezes *machinery* and a *protected-status guarantee*; the firewall is un-removable because its protected status is structural, not because "truth" or "reward" are kernel concepts.
3. **The keystone identity: an artifact's standing is a belief, revised by the same algebra used to reason about the world.** Cognition and self-improvement become one algebra, and the flywheel inherits evidence-laundering protection for free.
4. **"Freeze the mint" is grounded in the cost gradient** (kernel = maximal-cost artifact class), so there are zero special cases and the self-hosting criterion is mechanically reachable.
5. The full ideal table (incl. privacy, portability, honesty) and the capability caveat are restored; the population reduces to three component kinds.

---

# SeNARS Redesign — v2.0
## One Kernel, One Loop, Many Clocks
*A self-contained final revision; successor to TODO11–14; to be evolved into an implementation spec. The architecture below is emergent in `src/{kernel,logics,faculties,economy,verification}` — this plan completes it.*

### 0. The essence, stated once

**SeNARS is a tiny, cognitive-agnostic admission kernel that turns evidence-bearing proposals into provenance-bearing events under budget. Everything else is a population of versioned artifacts — and an artifact's standing is a belief the system revises by the same algebra it uses to reason about the world.**

| Layer | Contents | Discipline |
|---|---|---|
| **Constitution** (kernel) | Admission algebra; mutation-class policy engine; budget arithmetic; stamp causality; event log + reducer registry; artifact registry; verifier harness; boundary grammar | Frozen *machinery*. Changed only as the maximal-cost artifact class (§2.4). Readable in an afternoon. |
| **Substrate** (ports) | Faculty protocol; the evidence contract (`Stamp` + `Logic<T>` + `ProjectionEngine`); views; recorder/capture; measurement plane; verifier-independence rule | Stable interfaces; implementations churn. |
| **Population** | Faculties, policies, reducers; artifacts (rules, heads, knobs, schemas, projections, packs, patches, profiles, docs); apps; demos; dev tooling | Wild by design. Disposable, replaceable, evolved by the loop. |

The population has **three component kinds — faculty, policy, reducer.** v1.0's other two "shapes" are *roles*, not kinds: a **gate** is a policy bundle; an **artifact** is an admitted self-directed proposal. Fewer primitives, same vocabulary.

### 1. The Constitution: kernel contract

**1.1 Machinery (and nothing cognitive).** The kernel knows proposals, mutation classes, trust *composition*, budget *dimensions*, provenance, and folds — never beliefs, inference, or language models. It contains: the universal types; the admission operation `admit(proposal, class) → event | refusal(reason)` (the four gates are its default policy bundle); the budget arithmetic (keep `BUDGET_RESOURCES`' grant/charge/refuse path verbatim — dimension *names/limits* are loaded tables); the mutation-class engine; the log + reducer registry; the artifact registry; the verifier harness; the schema fragments.

```ts
interface Proposal {
  source: FacultyRef;          // incl. 'human', 'peer', 'self-tool'
  class: MutationClass;        // loaded vocabulary: belief|goal|attention|rule|head|knob|projection|patch|profile|policy…
  payload: unknown;            // opaque to the kernel
  trust: TrustProfile;         // COMPUTED from stamp evidence-kinds + trust table + projection-confidence chain (§2.2)
  cost: BudgetQuote;
  provenance: Provenance;      // stamp ref, evidence lineage, digest
}
interface Artifact {
  id; kind; version; digest;
  admission: { event: EventRef; tier: AutonomyTier; cosigners: FacultyRef[] };
  standing: TruthValue;        // confidence-in-this-artifact, revised by outcome evidence (§4)
  ledger: LedgerRef;
}
```

**1.2 Mutation classes: the firewall as one row.** Classes are disjoint; per-class admission rules and cross-class writes are table entries. The epistemic firewall is `bar(reward-class → truth-class)` — one row, not special-case code. **Structural vs. content:** the kernel freezes the *engine* and the guarantee that *protected rows cannot be removed below the kernel tier*; the *content* (which classes exist, the belief/goal bar, NAL truth tables, source-quality ceilings, projection rules) is loaded, protected data. The kernel never names "truth" or "reward" — only "protected class" and "barred cross-class write." This is what keeps it cognitive-agnostic while making the firewall un-removable.

**1.3 Kernel invariants — already the `verification/laws/` directory:**

| # | Invariant | Law module (exists → extend) |
|---|---|---|
| K1 | Zero kernel imports from any faculty | `core:no-faculty` gate (generalizes `core:no-lm`) |
| K2 | Gates are the only log writers | GATE_AUDIT criteria as a suite |
| K3 | Total admission: charge or explicit refusal | `gate-fail-closed`, `budget-conservation` |
| K4 | Classes disjoint; cross-class writes table-governed | policy engine + epistemic-firewall bench |
| K5 | Every artifact revertable; revert is an event | registry contract test |
| K6 | Nothing grades itself (graded↔grader import-graph disjoint) | independence audit |
| K7 | Truth/dispatch tables are loaded data, independently verified | `truth-algebra`, `verify-derivation` + drift test |
| K8 | The empty profile runs (accepts, spends, records, derives nothing) | pure-kernel bench |
| K9 | Evidence never launders across kinds/projections | `stamp-causality` + new `projection-no-laundering` |

**1.4 Freeze via cost gradient, not exemption.** The kernel is the artifact class whose admission policy requires *external immutable runner + human cosignature + full law battery + replay equivalence*. "Freeze the mint" is that class's default policy — so kernel evolution is *admitted*, just maximally expensive. Zero special cases; the self-hosting criterion (§8) is reachable.

### 2. The Substrate: ports, not objects

**2.1 Faculty protocol.** A faculty is a stateless proposer/deriver with self-declared cost and trust profile and an optional `degrade(): Faculty | null` (the existing `faculties/fallback.ts`). State lives only in gated ports and the log. **Shedding under budget exhaustion is admission of the degraded variant through the same algebra** — graceful degradation is a theorem.

**2.2 The evidence contract — the centerpiece, already built.** Three existing pieces form the inter-logic substrate:
- `Stamp` (`kernel/stamp.ts`): `{id, ts, parents[], derivation[], evidence}` — causal lineage and evidential depth; `createDerivedStamp` composes parents.
- `Logic<T>` (`logics/port.ts`): `{id, version, codec, expect, conf, contradicts, policy:'coexist'|'report', rules: RuleAST[]}` — truth is a *per-logic projection*; rules are formula-AST data; paraconsistency is a declared policy. NAL, Axiomatic, Fuzzy implement it.
- `ProjectionEngine` (`logics/projections.ts`): certified, confidence-preserving translations between logics — *"admitted rules, not casts."*

**The refinement:** projections are themselves **artifacts** (admitted, versioned, revertable); each carries a confidence ceiling; `TrustProfile` on a proposal is *computed* as the composition of its stamp's evidence-kind ceilings (one trust table, generalizing `SOURCE_QUALITY_CONFIDENCE`) along the projection chain; and **K9 forbids laundering** — a projection may preserve or lower confidence, never raise it, and may never merge evidence kinds (the MeTTa-never-unions-on-similarity arbiter is the exact-computation instance). Logics are substitutable *because* they interoperate through stamped, certified, ceiling-bounded projections — not through a shared truth algebra. This is the precise answer to "Logics is modular."

**2.3 Read/write symmetry.** Faculties read pure **views** (reducer projections of the log) and write proposals; authoritative state is only the log; views are derived, never authoritative. `kernel/reduce.ts` + `logics/projections.ts` are the read side; admission is the write side.

**2.4 Measurement, not cognition.** `observe` is the substrate's measurement plane (ledger, bisect, reputation, streams, V-gates); `economy/{scheduler, utility-voi, aging, overlays-drives}` is the budget/attention economy. They measure and allocate; they never cognize.

**2.5 Verifier independence — one construction rule, five instances.** *For every graded surface there is a checker whose imports exclude the graded code, with a drift test pinning agreement.* Instances: kernel → external runner; each logic → transcribed verifier (`logics/nal/verify.ts`); heads → frozen eval set (reaction rows excluded); code → CI outside write scope; flywheel → independent outcome evidence. K6 is this rule audited.

### 3. The Population

**Faculties** are optional, isolation-tested bundles: reference cognition (NAL rule faculty, attention/bags, schema inductor — loads tables as data); exact computation (MeTTa as tool faculty behind ActionGate); language (LM, manifold heads + calibrators, reflexes — absence is a first-class tested state); environment (games/arcade as *worlds*, baseline arms gate-free); self (the eight self-tools, EVOLVE mutators, distillation producers — artifact emitters, not a subsystem); social (cooperation, delegation, peer shadow-validation).

**Artifacts** share one envelope across all kinds — rules, heads, knobs, strategies, schemas, **projections**, packs (`.sbook`), patches, **profiles**, and generated docs (digest-pinned outputs of their single declarations).

**Applications are profile instances, not builds:** `{faculties[], artifacts[], budget, policy, transports[], lenses[]}`; any faculty subset legal, empty included.

| Profile | Faculties | Proves |
|---|---|---|
| **pure-kernel** | none | The kernel alone is complete; the unit of trust (K8) |
| reflex/edge | NAL + reflexes | Integrity with almost nothing |
| **coprocessor** | NAL + MeTTa, headless, MCP | SeNARS as System 2 + governance for someone else's LLM — the flagship |
| local companion | local LM + manifold + NAL + dialogue | Continuity under bounds, private |
| auditor | NAL + MeTTa + reputation + verifier UI | Epistemic hygiene as product |
| research | all, all arms, ledgers | The loop, measured |

Each profile is a **CI cell**. The app portfolio (reasoning debugger, auditable analyst, week-long companion, living arcade, verifiable MeTTa tool-use, reasoning second brain) falls out of profiles; the coprocessor is flagship because its value is irreducible — a persistent, auditable System 2 that frontier models structurally lack.

### 4. The flywheel: one loop, and the keystone identity

```
experience → labels → artifact proposals → validation tiers → admission → effect evidence → revise standing → keep/demote/revert
(bundles)   (grader)  (producers)         (bench→bake-off→     (gates,    (ledger, bisect,    (revision-laws)        │
                                          shadow CI→external)  autonomy)   V-gates)                                  ▼
                                                                              cheaper/safer cognition → more experience
```

**The keystone: an artifact's standing is a truth-value in the self-model, revised by the same algebra as any belief.** Admission sets initial confidence from its justification evidence (bake-off parity, CI green). Outcomes accumulate as *independent* evidence about the artifact's quality; `verification/laws/revision-laws` apply reflexively; when revised confidence falls below a demotion threshold, revert is proposed and admitted. Consequences: self-improvement **inherits evidence-laundering protection for free** (only independent outcomes count); cognition and self-modification are **one algebra**; "keep/demote/revert" is not a bespoke lifecycle but revision + admission. `economy/learning/successor-generation.ts` is already this loop's producer.

**Clocks are mechanical, not metaphor** — a clock is an artifact class with a validation latency and admission tier:

| Clock | Class | Validation | Tier |
|---|---|---|---|
| ms | attention/reflex params | in-range check | auto |
| sec | beliefs/goals | runtime admission | gates |
| hours | heads/knobs | bake-off + calibration | sandbox |
| days | rules/projections/patches | shadow CI | governed |
| weeks | kernel/policy/constitution | full law battery + replay | external runner + human |

The `economy/utility-voi` scheduler allocates budget across clocks by value-of-information — **the metabolism is VOI-scheduled cognition, never cron outside the kernel's accounting.** The four drives sponsor standing goals (capture always; react; retrospect; nightly train→bake-off→governed swap; consolidate under pressure; tune in-range; patch via shadow). **Humans are a faculty** (high trust ceiling, low bandwidth, high cost); approval is cosignature; the autonomy ladder is the cosignature policy per class. **Constitutional objective:** reduce contradiction, reduce cost-per-derivation, reduce declarations; *never reduce checker independence.* **Social loop:** kernels trade bundles and artifacts; shadow validation and reputation price the trade; packs are crystallized experience; the registry is the marketplace.

### 5. Integrity as a measured quantity

`senars integrity` computes per run; wired into CI and into self-patch intrinsic reward, so coherence improves as a gradient of the loop:

| Ideal | Mechanism | Metric (target) |
|---|---|---|
| Integrity (paths) | total logged admission; independent checkers | ungated mutations / claims-without-tests / self-grading paths = 0/0/0 |
| Cohesion (shapes) | one cycle; three kinds | components outside kinds / bespoke loops = 0/0 |
| Consistency (names) | one declaration; tables + gates | declarations/concept = 1; drift pinned |
| Trust (checkers) | independence construction rule | graded↔grader import overlap = disjoint |
| Flexibility | faculty ports; empty config; profiles | every faculty removable; profile matrix green |
| Boundedness | one arithmetic; anytime; shedding | overruns = 0; degradation preserves invariants |
| Auditability | pure fold; provenance; verifiers | replay equivalence = 100% |
| Evolvability | one artifact pipeline; cost gradient | self-merges with receipts; revert verified |
| Honesty | pre-registration; falsification laws | claims-without-tests = 0; negatives recorded |
| Portability | zero-dep kernel; profiles | kernel cognitive deps = 0; edge no-LM |
| Privacy | hash-only evidence; deny-by-default | raw text at rest = 0; env leaks = 0 |
| Simplicity | three-thing kernel; declaration minimization | kernel LOC budget; integrity trend |

### 6. Staged roadmap (evolves into the implementation spec)

Idiom: spec → phases → benches → CI gates. **Extraction-heavy, not invention-heavy** — the assets exist.

- **S0 — Characterize & freeze.** Extract the kernel file set from `src/kernel` + gates + budget + schemas + verifier; install `core:no-faculty` + import-graph gate; promote K1–K9 to `verification/laws/` modules; close every GATE_AUDIT criterion. *Exit:* boundary green; audit done; freeze list committed; kernel version pinned.
- **S1 — Kernel package.** Split constitution into `@senars/kernel`; zero-faculty deps proven; **K8 + pure-kernel profile** land; ADR process for kernel changes. *Exit:* standalone build; empty-profile bench green.
- **S2 — Evidence contract + artifact unification.** Make `ProjectionEngine` rules admitted artifacts; add K9 `projection-no-laundering` law; compute `TrustProfile` from stamp + trust table; one envelope/registry/revert across kinds (rules → heads → knobs → strategies → schemas → projections → packs → patches), ledger + bisect for all. *Exit:* every capability admits/reverts through one path; cross-logic agreement + laundering benches green.
- **S3 — Profile matrix + shedding.** Profile schema; six CI cells; degradation bench (shedding produces admitted events, preserves invariants); coprocessor hardened. *Exit:* all cells green incl. pure-kernel; one profile runs another's faculties.
- **S4 — Couple the loop.** One bundle format (dialogue/arcade/bot/self-improve); one credit pipeline (grader → head labels + RLFP reward + reputation + schema scores); **wire artifact standing to `revision-laws`**; metabolism via VOI scheduler; capture/autoRetrospect default-on; **fit J**, re-run pre-registered matrix with trained heads, publish honestly. *Exit:* a week unattended where every learned artifact has a receipt and a revised standing; coverage matrix public.
- **S5 — External governance & self-hosting.** Immutable runner outside write scope; first end-to-end governed self-merge with event-log receipt; feed this plan's successor back in as cognitive goals (PLAN.SELF.MANAGE). *Exit:* one receipt; the successor authored inside the system.
- **Parallel — access** (NEXT.3 gaps, unblocked by TODO13/14): npx, browser playground, Docker; publish `@senars/kernel` + `@senars/ui` + MCP server; flagship 3-minute coprocessor-debugging video.

### 7. Migration, risks, non-goals, honest limits

**Strangler, never big-bang; explicitly not senars13.** Extraction inside the current repo; old call sites become port adapters (the facade/ports habit). The flywheel runs throughout — each stage is admitted through the pipeline it builds.

**Risks:** solo-maintainer load → kernel smallness + the agent pipeline already writing ~98% of commits under gate discipline; over-unification freezing development → only machinery freezes, population stays wild; scope creep → non-goals below; AGPL/adoption friction → publish early, packs + coprocessor are low-friction doors; admission overhead on every mutation → budgeted, kernel kept O(small).

**Non-goals:** no new cognitive logic (NAL/Axiomatic/Fuzzy as-is); no UI redesign beyond TODO11/12 in flight; no distributed kernel or Python bridge here; no benchmark gaming (baselines stay gate-free).

**Honest limit:** the substrate does not make NARS out-reason frontier LLMs on raw capability. The win is **governance, auditability, continuity, cost**; the empirical program (fit J, coverage matrix, real-task benches) is separate and required. The kernel must stay concretely small — if the "algebra" grows features, it has failed; the declaration-count metric guards this.

### 8. Definition of done

A stranger watches one screen and sees the system **reconfigure itself under budget — shed a faculty, admit a better artifact, revise its standing by the same algebra it reasons with, keep every invariant — and replay the proof of every change**, with `senars integrity` reporting zeros and the kernel frozen below it.

And the quiet criterion: **this document becomes unnecessary** — when the next revision is proposed by the population, validated by the tiers, admitted by the gates, its standing revised by outcomes, and recorded in the log, the design has achieved what it describes. One kernel. One loop. Many clocks. The mint is frozen by policy, not by metaphysics; the currency is alive.

