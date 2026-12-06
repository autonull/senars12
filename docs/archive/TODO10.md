# TODO10.md — Post-MVP: Enhanced Self-Demo & Self-Improve Capabilities

**Status**: Planning — P3/P4 items deferred from MVP, plus new opportunities
**Date**: 2026-12-03
**Context**: MVP complete (see TODO9.md). This captures explicitly deferred work + new ideas.

---

## ⚡ Quick Wins (Hours, Not Days — High ROI)

| Item                                    | Effort | Value                                                   | How                                                                                  |
| --------------------------------------- | ------ | ------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| **Remove `peggy` from devDependencies** | 30 min | Cleaner dep tree; avoids false "unused dep" noise       | Move to `scripts/regenerate-peggy.sh` (optional); `peggy-generated.cjs` is committed |
| _*Fix workspace:* deps in test files_*  | 1 hr   | `pnpm depcheck` passes; enables dependency gate in CI   | Bulk edit: `@senars/*` → `workspace:*` in test `package.json`s                       |
| **Enable `pnpm readme`**                | 1 hr   | Auto-generated README stays in sync                     | Verify `docs/readme/*` sections exist; run once                                      |
| **Add `exports:check` to CI**           | 30 min | Catches broken package exports early                    | Already has gate; just wire into GitHub Actions                                      |
| **Bundle size: lazy-load heavy views**  | 2 hrs  | Drops initial JS by ~400KB (lit, cytoscape, three, ort) | Dynamic `import()` for Studio, GateInspector, Chart views                            |

---

## 📊 ROI Analysis: Effort vs. Demo Impact vs. Self-Leverage

| Item                       | Effort | Demo Impact                                       | Self-Leverage                    | **ROI Score** | Priority   |
| -------------------------- | ------ | ------------------------------------------------- | -------------------------------- | ------------- | ---------- |
| **Bundle Visualization**   | 2d     | ⭐⭐⭐ "Trust this run" badge + live graph        | ⭐⭐⭐ Feeds BundleVerifier gate | **9/10**      | P3 #1 ✅   |
| **Code-split UI bundles**  | 2d     | ⭐⭐ Faster demo load, no Vite warnings           | ⭐ Faster CI, happier devs       | **7/10**      | Tech #1    |
| **Socratic Swarm**         | 4d     | ⭐⭐⭐⭐ "Agents debate in 3D" — killer demo      | ⭐⭐ Multi-agent self-improve    | **8/10**      | P3 #2      |
| **Self-Refactoring Agent** | 5d     | ⭐⭐⭐⭐ "System rewrites its own hot paths"      | ⭐⭐⭐⭐ True meta-improvement   | **9/10**      | Explore #1 |
| **Chaos Program**          | 6d     | ⭐⭐⭐ "Survives failures" — enterprise narrative | ⭐⭐ V-gate resilience proof     | **6/10**      | P3 #3      |
| **Curriculum Learning**    | 3d     | ⭐⭐ Progressive difficulty visualization         | ⭐⭐⭐ RLFP auto-tunes per tier  | **7/10**      | Explore #2 |
| **NL→NARSE (LLM assist)**  | 3d     | ⭐⭐⭐ "Ambiguous → Narsese graphs"               | ⭐⭐ Human-in-loop for forging   | **6/10**      | Explore #3 |
| **MeTTa↔NAR Bridge**       | 5d     | ⭐⭐ Cross-paradigm reasoning                     | ⭐⭐ Schema induction            | **4/10**      | P4         |
| **2D/Animation Controls**  | 3d     | ⭐⭐ Step-through derivation                      | ⭐ Debugging aid                 | **3/10**      | P4         |

**ROI Score** = (Demo Impact + Self-Leverage) / Effort(days) × 10

---

## 🔧 What's Already Wired (Reuse Before Build)

| Capability                | Existing Code                                        | Location                                    | Reuse For                        |
| ------------------------- | ---------------------------------------------------- | ------------------------------------------- | -------------------------------- |
| **IRC Transport**         | `IRCTransport`, `IRCConnection`                      | `transport/src/irc/*`                       | Socratic Swarm comms             |
| **SpaceGraph Real-time**  | `SpaceGraphViewport`, `graph.nodes`/`edges` reactive | `ui/src/client/components/*`                | Swarm truth viz, Bundle viz      |
| **BundleVerifier**        | `verifyBundle()`, `digest`, `gate`                   | `observe/src/bundle-verifier.ts`            | Bundle Visualization trust badge |
| **RLFPLearner**           | `optimize()`, `knobs`, `reward`                      | `nar/src/rlfp/RLFPLearner.ts`               | Self-Refactoring, Curriculum     |
| **Concept Forging Panel** | `observe concept-forge`, click-to-select             | `ui/src/client/components/concept-forging*` | NL→NARSE, Swarm archivist        |
| **Extension Registry**    | `registerCheck`, `DI container`                      | `observe/src/extension-registry.ts`         | Self-Refactoring codemod checks  |
| **Shadow Worktree**       | `git worktree add .shadow/...`                       | `external-tools.ts` (codemod)               | Self-Refactoring validation      |
| **Governance Pipeline**   | `proposed→reviewed→promoted`                         | `observe/src/pipeline.ts`                   | Multi-User Governance            |
| **V-gates (V1/V2/V3)**    | `vgate promote`, `vgate perf`                        | `observe/src/commands/vgate.ts`             | Chaos Program baselines          |
| **Imagination Engine**    | `treadmill`, `architecture-driver`                   | `imagination/*`                             | Curriculum scenario gen          |

---

## 🎯 P3 Items (Deferred from MVP — High Demo Value)

### 1. Bundle Visualization (2 days) — **HIGHEST ROI: 9/10** ✅ **IMPLEMENTED** (2026-12-03)

**Goal**: `observe export --format mermaid` → interactive dependency graph; "Trust this run" badge in Dashboard links to live viz.

**Implementation** (Completed):

```
Backend (CLI + HTTP):
  - observe/src/commands/export.ts: `--format mermaid` support
    - Generates package dependency graph using pnpm ls --json --recursive
    - Supports --scope, --external, --direction flags
    - Outputs Mermaid diagram with subgraphs for @senars/* packages
  - ui/src/server/index.ts: /api/observe/export/mermaid HTTP endpoint

Frontend:
  - ui/src/client/components/bundle-viz.ts: BundleViz panel component
    - Uses SpaceGraphJS MermaidPlugin for interactive rendering
    - Toolbar with format/layout/theme controls
    - Fetches mermaid graph from /api/observe/export/mermaid endpoint
    - Export to .mmd file
  - Registered in entry.ts, entry-standalone.ts, core/index.ts
```

**Reuses**: `pnpm ls --json`, SpaceGraphJS MermaidPlugin, Dashboard panel pattern, HTTP endpoint pattern

---

### 2. Socratic Swarm (4 days) — **HIGH DEMO IMPACT: 8/10**

**Goal**: Three IRC agents (Proposer/Skeptic/Archivist) debate a question; 3D graph shows truth-values shifting in real-time.

**Implementation**:

```
Day 1: Agent Personalities
  - `swarm/src/agents/*.ts`: Proposer (generates hypotheses), Skeptic (attacks), Archivist (synthesizes)
  - Each = NAR instance with distinct drives: Proposer(curiosity=0.9), Skeptic(coherence=0.9), Archivist(competence=0.9)
  - Shared IRC channel `#senars-swarm`; messages = Narsese judgments

Day 2: Truth Visualization
  - SpaceGraph overlay: nodes = beliefs; color = truth.confidence; size = frequency
  - Real-time WebSocket: `cognitive-stream` emits belief updates → UI animates
  - Reuses: `SpaceGraphViewport`, `graph.nodes` reactive, `cognitive-stream.ts`

Day 3: Orchestration
  - `swarm/src/orchestrator.ts`: topic → round-robin turns → convergence detection
  - Convergence = max truth.confidence delta < 0.05 over 3 rounds
  - Output: final belief + derivation trace → feeds Concept Forging panel

Day 4: Demo Polish
  - Dashboard tab "Swarm": live 3D view + IRC log sidebar
  - CLI: `senars swarm --topic "should we refactor RuleProcessor?"`
  - Record as Scene 6 for video
```

**Reuses**: IRC transport, NAR reasoner, SpaceGraph, Dashboard tabs, Concept Forging

---

### 3. Chaos Program (6 days) — **RESILIENCE NARRATIVE: 6/10**

**Goal**: `chaos_engineering` program injects failures; system demonstrates graceful degradation + `--safe` mode.

**Implementation**:

```
Day 1-2: Failure Injection Framework
  - `observe/src/chaos/injectors.ts`: LMLatencyInjector, LMErrorInjector, NetworkPartitionInjector, ResourceExhaustionInjector
  - Each implements `ChaosInjector { inject(): Effect; revert(): void }`
  - Config: `--failure-rate 0.1 --latency-ms 5000 --error-type timeout`

Day 3: Chaos Program
  - `observe/src/programs/chaos-engineering.ts`: runs suite under injection
  - Metrics: passRate, latencyP99, recoveryTime, safeModeActivations
  - Baseline: capture without injection → V3 gate compares

Day 4: Circuit Breaker + Safe Mode
  - `nar/src/resilience/circuit-breaker.ts`: wraps LM calls; trips after N failures
  - `--safe` flag: disables non-essential knobs, reduces `maxDerivationsPerStep`, enables fallback LM
  - Dashboard tab "Resilience": shows breaker state, injection config, metrics

Day 5-6: Integration & Demo
  - CI: nightly runs chaos program with 3 seeds
  - Video Scene 7: inject LM failure → circuit breaker trips → safe mode activates → recovery
  - `observe diff` compares chaotic vs. baseline runs
```

**Reuses**: V-gates, Dashboard, `observe diff`, RLFP knobs (safe mode = knob preset)

---

## 🎯 P4 Items (Research / Cutting-Edge Demos)

| Item                        | Effort | Description                                                  | Notes                                     |
| --------------------------- | ------ | ------------------------------------------------------------ | ----------------------------------------- |
| **Advanced Programs NC1-4** | 8 days | Adversarial, Multi-agent, Planning, Concept Drift scenarios  | Research programs, not core demo features |
| **MeTTa↔NAR Bridge**        | 5 days | Bidirectional translation; MeTTa patterns as NAR schemas     | Requires MeTTa runtime stabilization      |
| **2D/Animation Controls**   | 3 days | Step-through derivation, highlight active rule, legend panel | Cut from MVP for scope                    |

---

## 🧪 Exploration Items (High Self-Leverage — Prove Meta-Improvement)

### 1. Self-Refactoring Agent (5 days) — **HIGHEST SELF-LEVERAGE: 9/10**

**Goal**: NAR proposes codemods for its own hot paths; shadow worktree validates; RLFP rewards speedup.

**Implementation**:

```
Day 1: Hot Path Detection
  - `self/src/refactor/detector.ts`: analyzes `RLFPLearner.knobHistory` + `profile` data
  - Targets: functions with high `cpuThrottleMs` hits, deep derivation stacks, frequent rule matches
  - Output: `RefactorTarget { file, function, metric, suggestedKnob }`

Day 2: Codemod Generation
  - `self/src/refactor/generator.ts`: uses `codemod` tool + templates
  - Templates: loop unrolling, cache memoization, early returns, batch allocations
  - NAR proposes: `(^scaffold_capability(refactor:<target>))!` → Extension Registry registers check

Day 3: Shadow Validation
  - Reuses `external-tools.ts` shadow worktree: `git worktree add .shadow/refactor-42`
  - Applies codemod → runs `observe batch` (V2 gate) → measures `perf-baselines.json` delta
  - Reward: `speedup = baselineDuration / newDuration` → feeds `RLFPLearner.reward()`

Day 4: Governance Integration
  - Patch goes through Governance Pipeline: proposed → reviewed (Dashboard) → promoted (V2)
  - Human can veto in Dashboard "Governance" tab before promotion
  - On promote: merge shadow worktree → restart NAR → verify green

Day 5: Demo Polish
  - Dashboard tab "Refactoring": live list of proposed/applied refactors + speedup chart
  - CLI: `senars self-refactor --target RuleProcessor --auto-promote`
  - Video: "System optimizes its own RuleProcessor, 23% faster derivations"
```

**Reuses**: `codemod` tool, Extension Registry, Shadow worktree, RLFP, Governance Pipeline, V-gates, Dashboard

---

### 2. Curriculum Learning (3 days) — **RLFP AUTO-TUNES PER TIER: 7/10**

**Goal**: `generate_scenarios` produces progressively harder tasks; `RLFPLearner` tunes knobs per difficulty tier.

**Implementation**:

```
Day 1: Difficulty Taxonomy
  - `imagination/src/curriculum.ts`: 5 tiers (trivial → extreme)
  - Tier 1: single-step deduction; Tier 5: 10-step + contradiction + resource pressure
  - Each tier = `ScenarioProfile` with knobs: `maxDerivationDepth`, `maxLoops`, `callTimeoutMs`

Day 2: Tiered RLFP
  - `RLFPLearner` maintains separate policy per tier: `policies[tier][knob] = value`
  - `generate_scenarios --tier 3` → runs batch → reward updates tier-3 policy only
  - Curriculum scheduler: start tier 1 → promote when passRate > 0.9 for 3 consecutive runs

Day 3: Visualization & Demo
  - Dashboard tab "Curriculum": heatmap of tier × knob values over time
  - CLI: `senars curriculum --auto-advance` → runs until tier 5 or timeout
  - Video: "System learns to solve harder problems by tuning itself per tier"
```

**Reuses**: Imagination Engine (`treadmill`, `generate_scenarios`), RLFPLearner, Dashboard, V-gates

---

### 3. Natural Language → NARSE (LLM Assist) (3 days) — **HUMAN-IN-LOOP FORGING: 6/10**

**Goal**: Ambiguous input → LLM generates 3 Narsese graphs → human clicks selection → RLFP updates.

**Implementation**:

```
Day 1: LLM → Narsese Pipeline
  - `self/src/nl/narse-generator.ts`: prompt template + few-shot examples
  - Input: "birds can fly but penguins cannot" → Output: 3 Narsese variants
  - Variants: strict (penguin→¬bird), probabilistic (fly|bird=0.8), contextual (fly|bird∧¬penguin)

Day 2: Concept Forging Integration
  - Reuses `observe concept-forge` panel: shows 3 graphs side-by-side
  - Human clicks → `recordSelection` sends +conf to chosen, −0.1·conf to rejected
  - `updateTruthConfidence` applies to NAR belief base immediately

Day 3: RLFP Loop Closure
  - Selected interpretation → becomes training example for next ambiguity
  - `RLFPLearner` reward: `+0.5` if selected interpretation leads to correct answer downstream
  - Dashboard tab "NL→NARSE": shows ambiguity resolution history + confidence trends
```

**Reuses**: Concept Forging panel, RLFPLearner, LLM tool (existing), Dashboard, NAR belief base

---

## 🔧 Technical Debt / Quality Improvements

| Item                                  | Effort   | Impact                                                                                                                      | Status                                                                                                        |
| ------------------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| **Code-split UI bundles**             | 2 days   | Vite warning: chunks >500KB (lit, cytoscape, three.js, ort). Dynamic imports for heavy views.                               | ✅ Done (2026-12-03) - lazy-graph-viewport, lazy-spacegraph-viewport; cytoscape & three.js in separate chunks |
| **Extract shared viewport utilities** | 0.5 days | Duplicated viewport sync logic in 2D/3D graph viewports. Consolidate throttle, persistViewport, restoreLensViewport.        | ✅ Done (2026-12-03) - viewport-utils.ts, throttle.ts                                                         |
| **Remove `peggy` devDependency**      | 1 day    | Parser is pre-generated (`peggy-generated.cjs`); `peggy` only needed to regenerate. Move to optional script.                | ✅ Done (2026-12-03)                                                                                          |
| **Fix missing deps (depcheck)**       | 1 day    | 30+ test files import packages not in their `package.json` deps. Most are workspace packages — add `workspace:*` protocols. | ✅ Done (2026-12-03)                                                                                          |
| **E2E test coverage**                 | 3 days   | Only Chromium in CI; add Firefox/WebKit for golden runs (`pnpm --dir ui exec playwright install`)                           | 🔄 Planned                                                                                                    |
| **Documentation generation**          | 1 day    | `pnpm readme` — ensure `docs/readme/*` stays in sync with code                                                              | 🔄 Planned                                                                                                    |

---

## 🧪 Additional Exploration Ideas (Lower Priority)

| Idea                      | Description                                                                                 | Self-Leverage                          | Effort |
| ------------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------- | ------ |
| **Multi-User Governance** | Dashboard shows multiple human reviewers; quorum required for promotion; audit trail signed | ⭐⭐ Extends Governance Pipeline       | 3d     |
| **Live Parameter Ledger** | WebSocket stream of RLFP knob changes; replay any historical config                         | ⭐⭐ Extends `RLFPLearner` persistence | 2d     |
| **MeTTa↔NAR Bridge**      | Bidirectional translation; MeTTa patterns as NAR schemas                                    | ⭐⭐ Schema induction                  | 5d     |

---

## 📋 Suggested Next Sprint (ROI-Ordered)

| Week  | Focus                        | Items                               | Rationale                                   |
| ----- | ---------------------------- | ----------------------------------- | ------------------------------------------- |
| **1** | Quick Wins + Code-split      | Quick wins (2h), Code-split UI (2d) | 7/10 ROI, fixes Vite warning                | ✅ Done |
| **2** | High Demo Impact P3          | Socratic Swarm (4d)                 | 8/10 ROI, killer "agents debate in 3D" demo |
| **3** | Meta-Improvement Exploration | Self-Refactoring Agent (5d)         | 9/10 ROI, proves true self-improvement      |
| **4** | Resilience Narrative         | Chaos Program (6d)                  | 6/10 ROI, enterprise story, reuses V-gates  |
| **5** | RLFP Depth                   | Curriculum Learning (3d)            | 7/10 ROI, auto-tunes per difficulty tier    |
| **6** | Human-in-Loop                | NL→NARSE (3d)                       | 6/10 ROI, extends Concept Forging           |

**Note**: Quick wins (peggy, depcheck, unused deps) ✅ completed (2026-12-03); Code-split UI bundles ✅ completed (2026-12-03); Shared viewport utilities ✅ completed (2026-12-03)

**Note**: Bundle Visualization ✅ completed (2026-12-03); Quick wins (peggy, depcheck, unused deps) ✅ completed (2026-12-03)

---

## 🔗 Related Files

- `TODO9.md` — MVP complete, validation checklist
- `docs/archive/TODO.md` — Original Phase 0-3 plan (superseded)
- `docs/archive/TODO29.a.md` — Deep technical specs (kernel, budgets, ingress)
- `ui/spacegraphjs7/TODO55.md` — SpaceGraphJS upstream TODO
