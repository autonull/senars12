# TODO31.md — Post-Cleanup Debt, Gate Restoration & Deep Refactoring

**Goal:** Restore every failing gate, finish large-file splits, and drive duplication/dead-code to zero-drift across the workspace.

**Context:** TODO30 declared "0 files >500 lines", but its audit used a shallow glob (`packages/*/src/**/*.ts`) that missed nested modules. A December cleanup pass (see §1) removed dead NAR modules, split `bin/mcp/tools.ts` and `cognitive/fold-queries.ts`, deduplicated `kernel/reduce.ts`, `memory/fold-views.ts`, `loop/record.ts`, and halved generated alias tables. Three known gate failures remain, plus ~33 source files over 500 lines and several duplication hotspots.

**Constraints:** Same as TODO29/30 — no `pnpm deploy`, no Docker, no Redis, no Electron. Production = `tsx` in prod mode. No backwards compatibility (no users). Unit tests must stay deterministic (no mocks; test behavior).

---

## 0. Executive Summary

**Last progress update:** P0 gate restoration complete, P3 correctness/type dedupe complete, P1 tooling added, and 4 large files split (28 remain over 500 lines).

| Metric | Current | Target | Status |
|---|---|---|---|
| Unit tests | **1459 pass** | 1459+ pass | ✅ green |
| Integration tests | **56 pass** | 56+ pass | ✅ green |
| Lint (`biome`) | 0 errors | 0 | ✅ green |
| Package `tsc` | 0 errors | 0 | ✅ green |
| Script `tsc` | **0 errors** | 0 | ✅ DONE |
| `complexity:budget` | **green** (`truth.ts` split; kernel 4179/7926 LOC) | green | ✅ DONE |
| `refs:scan` | **green** (0 zero-ref, 0 uncited, 0 stale flakes) | green | ✅ DONE |
| Zero-ref modules | **0** | 0 | ✅ DONE |
| Source files >500 lines (excl. generated) | **28** | 0 | ❌ P1 remaining |
| Duplication — `terms` | not remeasured (no local jscpd binary; avoid network) | <5% | ❌ P2 remaining |
| Duplication — `ui-components` | not remeasured | <4% | ❌ P2 remaining |
| Duplication — `bin` | not remeasured | <2% | ❌ P2 remaining |
| Duplication — `oracles` | not remeasured | <3% | ❌ P2 remaining |
| Duplication — `logics` | not remeasured | <3% | ❌ P2 remaining |
| Duplication — `server` / `admit` / `surface` / `games` | not remeasured | <2% | ❌ P2 remaining |
| Duplication — `nar` | 0 | 0 | ✅ DONE |
| `pnpm gate:check` | all groups green when run standalone (`ui-build` passes standalone; one transient failure observed in batch) | green | ⚠️ verify rerun |
| Generated docs/artifacts | architecture, GATE_AUDIT, capability inventory, aliases, vitest configs refreshed | fresh | ✅ green |


## 1. Completed Baseline (do not redo)

| Area | Change | Commit |
|---|---|---|
| Alias generation | Dropped redundant `.js` variants; `vitest.aliases.ts` 734KB → 363KB | `a131d33b1` |
| MCP tools | `bin/src/lib/mcp/tools.ts` 1405 lines → `nar-tools.ts`, `dialogue-tools.ts`, `observe-tools.ts` + barrel | `a131d33b1` |
| Kernel reduce | Rule-pattern helpers (`tautology`, `negationTautology`, `absorption`, `distribution`, `deMorgan`); 7 clones → 0 | `cb0c66e29` |
| Cognitive fold queries | `fold-queries.ts` (826) → 9 modules + `types.ts` + barrel | `bd7bae3bd` |
| Dead NAR code | Deleted `nar-inference/memory/kernel/autonomy.ts` (−849 lines, 4 zero-ref violations) | `f3ad18225` |
| Memory fold views | `createViewBase` helper; 5 view factories deduped | `fb11e6faa` |
| Loop recorder | `writeRecord` helper; 8 record methods collapsed | `f97598025` |

| Truth LOC gate | `truth.ts` split into `truth-core.ts` + `truth-verification.ts` barrel (588 → 366/238 LOC) | current |
| Genome generator repair | Restored `genome/index.ts` orchestrator; split constants into 4 focused modules; deleted broken `defs.ts`; generated output byte-identical | current |
| Zero-ref cleanup | Deleted dead `admit/books-re-fold.ts`, `faculties/judgment/consolidation.ts`; wired genome schemas via restored generator | current |
| Script typecheck | Fixed stale call sites across keeper scripts; deleted 5 stale dev one-offs; added 18 root script entries for supported workflows | current |
| Gate flake/registry | Removed stale `todo27-resolution.test.ts` registry entry; mapped `gates-boundary.test.ts` into suites tier; `generate-openapi-client.ts` uses `pnpm exec` | current |
| Memory fold views | Split `fold-views.ts` → `fold-view-base.ts`, `fold-analyzers.ts` (722 → 368/309/56); fixed shared analyzer state + concept-graph edge identity/traversal, with focused tests | current |
| Plugin/contract splits | `OracleSpec.ts` → `oracle-spec-schemas.ts` (646 → 367/326); `loop/contract.ts` → `contract-defs.ts` (730 → 302/459) | current |
| Audit tooling | Added `pnpm refs:oversize` recursive large-file audit (`scripts/oversize-files.ts`) | current |

### 1.5 Flaky gate-correlation-id test — ✅ FIXED
`tests/unit/core/gate-correlation-id.test.ts` no longer installs a process-wide id source. `KernelGate` exposes a protected `correlationIdSource` (wired through `KernelBudgetGateConfig.correlationIdSource`), and the test injects its counting source per gate, so concurrent files sharing the module cache cannot replace it.

---

## 2. P0 — Restore All Gates (1–2 days)

### 2.1 `complexity:budget` (kernel LOC) — ✅ DONE
- Split `packages/kernel/src/truth.ts` (588 lines) into `truth-core.ts` (356) + `truth-verification.ts` (238) with `truth.ts` as barrel.
- Updated `scripts/complexity-budget.ts`: replaced `truth.ts` cap 550 with deliberate `truth-core.ts` cap 400 (the split artifact; under the 500-line P1 target).
- Re-run: `pnpm complexity:budget` → green (kernel 4179/7926 LOC).

### 2.2 `refs:scan` findings — ✅ DONE
Current failures include:
- Zero-ref modules: `packages/admit/src/books-re-fold.ts`, `packages/faculties/src/judgment/consolidation.ts`, and 17 `packages/schemas/src/genome/**` modules.
  - `schemas/genome/{defs,handlers,schemas/*}` are leftovers from the TODO30 split; some scripts still name them: `scripts/schema-grammar.ts` (lines 58–82), `scripts/narsese-literals.ts` (line 85), `scripts/generated-artifacts.ts`. Decide per file: delete + update scripts, or wire into `genome/index.ts`.
  - `books-re-fold.ts` (398 lines) and `judgment/consolidation.ts` (281 lines) need an owner decision: delete or import/export from package barrel.
- Uncited scripts (16+): `scripts/fix-package-configs.ts`, `generate-evidence.ts`, `manifold-reward-head-ab.ts`, `p2-oracle-ablation.ts`, `persist-mining-results.ts`, `persist-prefetch.ts`, `rerun-capability.ts`, `reward-app-ab.ts`, `reward-head-arm.ts`, `rl-parity-record.ts`, `run-dialogue-sessions.ts`, `run-distillation.ts`, `save-reward-artifact.ts`, `tier0-smoke.ts`, `train-reward-stageB.ts`, `verify-jsonl.ts` — add root `package.json` scripts or move to an archive dir.
- Stale flake registry: `tests/nar/todo27-resolution.test.ts` (singleton state leaks across resolutions) — fix test isolation.
- Uncovered test: `tests/gates/gates-boundary.test.ts` not mapped to any vitest tier — add to a tier in `scripts/lib/core/gates.ts` (`VITEST_TIERS`) and regenerate configs (`pnpm vitest-configs:generate`).
- Registry-reaching invocation: `scripts/generate-openapi-client.ts` uses `npx`/registry binary — switch to `pnpm exec`/local devDependency.

### 2.3 Script TypeScript errors (55 → 0) — ✅ DONE
`pnpm tsc --noEmit` reports 0 package errors but 55 in `scripts/` (e.g. `rl-parity-record.ts`, `run-dialogue-sessions.ts`, `run-distillation.ts`, `save-reward-artifact.ts`, `train-reward.ts`, `train-reward-stageB.ts`).
- Decide policy: bring scripts into the typecheck program (fix errors using current types, likely stale APIs like `NAR.shutdown`, `EpisodicMemory.recall`, `Budget.consumed`, `LearningEvent`) or exclude scripts explicitly in root tsconfig with a documented boundary. Current `complexity-budget.json` claims `rootTypecheckErrors: 0`, so they must be reconciled.
- Prefer fixing stale call sites against current API; delete scripts that no longer represent a supported workflow.

---

## 3. P1 — Large Files (target ≤500 lines each, excl. generated 3374-line `schemas.ts`)

**Done in this update:** `kernel/src/truth.ts` (split), `memory/src/fold-views.ts` (split), `oracles/src/OracleSpec.ts` (split), `loop/src/contract.ts` (split). Audit command is now `pnpm refs:oversize`.

**Remaining: 28 files over 500 lines.**

| File | Lines | Split Direction |
|---|---|---|
| `nar/src/core.ts` | 1457 | Extract composition steps (memory, inference, execution wiring) into builder functions/modules; do not re-introduce unused stub classes |
| `focus/src/GameFocus.ts` | 784 | Extract tick pipeline stages + handover/telemetry |
| `nar/src/nar-execution.ts` | 781 | Extract cycle stages (`perceive`/`attend`/`reason`/`authorize`/`propose`/`learn`) |
| `bin/src/lib/mcp/observe-tools.ts` | 776 | Split into observe-run tools vs bundle/replay tools |
| `memory/src/memory.ts` | 765 | Extract concept store facade + consolidation hooks |
| `admit/src/repertoire.ts` | 740 | Split artifact/book types from store logic |
| `loop/src/appraise.ts` | 714 | Split rubric stages |
| `admit/src/sandbox.ts` | 699 | Split policy vs execution |
| `faculties/src/engine.ts` | 697 | Split engine wiring from stage handlers |
| `contract/src/routes.ts` | 690 | Split route groups by resource |
| `proposal/src/lifecycle.ts` | 682 | Split lifecycle state machine from gate adapters |
| `kernel/src/step.ts` | 670 | Split stage implementations |
| `agent/src/phases.ts` | 650 | Split phase definitions |
| `admit/src/policies.ts` | 591 | Split policy rules |
| `schemas/src/genome/schemas/events/nar.ts` | 590 | Generator data module — split by event family if practical |
| `kernel/src/reduce.ts` | 587 | Acceptable under 650 cap; optional further split |
| `events/src/bridge.ts` | 587 | Split adapters by event family |
| `events/src/taxonomy.ts` | 578 | Data table — keep, or split per domain |
| `loop/src/select.ts` | 568 | Split candidate filters/scoring |
| `oracles/src/oracle.ts` | 564 | Split registry/oracle interfaces |
| `agent/src/create-agent.ts` | 555 | Split factory presets |
| `util/src/ledger.ts` | 533 | Split schema helpers |
| `bin/src/commands/demo/record.ts` | 525 | Split recording helpers |
| `oracles/src/pins.ts` | 517 | Split pin store serialization |
| `util/src/bag.ts` | 514 | Split priority/bag operations |
| `games/src/arena-lanes.ts` | 507 | Extend lane config factory |
| `loop/src/self-model.ts` | 505 | Split self-model updates |
| `admit/src/admission-machinery.ts` | 504 | Split pipeline stages |

**Pattern:** keep the original path as a barrel re-export so importers and alias tables stay stable; run `pnpm aliases:generate` after new files appear. Verify no cycles (`pnpm deps:gate`) and no new zero-ref modules (`pnpm refs:scan`).

### 3.1 Audit-tooling fix — ✅ DONE (`pnpm refs:oversize`)
Replace the shallow glob in TODO checklists with a reusable script (e.g. `scripts/oversize-files.ts`, wired as `pnpm refs:oversize` or folded into `refs:scan`) so future audits cannot miss nested modules.

---

## 4. P2 — Deduplication (priority by measured impact)

Recompute with: `pnpm dlx jscpd packages/<pkg>/src --min-lines 6 --min-tokens 40`

1. **`terms` (9.88%, 758 lines)** — highest ratio.
   - `impls/term-map.ts` vs `impls/term-set.ts` duplicate iteration/mutation bodies.
   - `kernel-terms/term-internal/canonical.ts` repeated normalization branches (3+ clones).
   - `kernel-terms/intern.ts` repeated traversal helpers.
   - `kernel-terms/unify.ts` repeated substitution branches.
   - Target: shared `KeyedCollection` base for map/set; extract canonical/unify branch helpers. Target <5%.
2. **`ui-components` (97 clones, 942 lines, 5.72%)** — UI boilerplate; extract shared render/layout helpers; target <4%.
3. **`bin` (54 clones, 564 lines)** — CLI command boilerplate (`config/get.ts`, `config/list.ts`, `doctor/*`, `model/list.ts`, `memory/export.ts` all repeat option parsing/result formatting). Extract a `defineCommand` helper; target <2%.
4. **`oracles` (44 clones, 462 lines, 6.61%)**
   - `PinnedOracle` meta assignment repeated in `cascade-gates.ts`, `credit-assignment.ts`, `distillation.ts`, `embedding.ts`, `gbnf.ts`, `imagination.ts`, `learned-head.ts`, `lm.ts`, `oracle.ts`.
   - `engines/*.ts` (clingo-wasm, clingo, metta, minisat-wasm, tau-prolog, z3-wasm) repeat availability/run boilerplate.
   - Redesign `PinnedOracle` to own `operation/provider/version/budgetResource/defaultBudgetSlice` via constructor/config (narrowed subclass fields via `declare`), and extract an engine runner helper. Target <3%.
5. **`logics` (389 lines, 5.98%)** — `nal/laws.ts`, `nal/temporal.ts` repeated temporal/rule patterns; target <3%.
6. **`server` (281 lines, 3.46%)** — route boilerplate; extract handler wrapper; target <2%.
7. **`admit` (182 lines, 2.71%)** — policy/repertoire shared checks; target <2%.
8. **`surface` (188 lines), `games` (200 lines), `rl` (189 lines), `verification` (131 lines), `economy` (85), `faculties` (104), `kernel` (85), `log` (69)** — inspect largest clones and extract shared helpers; target each <2%.
9. **`loop` / `memory` / `cognitive`** — already under 2% after the December pass; keep from regressing.

---

## 5. P3 — Type/API Dedupe & Correctness Fixes — ✅ DONE

- ✅ **Cognitive duplicate types:** `CapabilitySnapshot` and `CapabilityDiff` are declared both in `packages/cognitive/src/types.ts` (lines ~120–133) and `packages/cognitive/src/fold-queries/capability.ts` (post-split). Re-export from one source.
- ✅ **Fold-views analyzer data types:** exported `*AnalyzerData` interfaces (lines ~652–733) duplicate inline shapes in `ANALYZER_DEFS` (`initialData`/`emptyData`). Type the defs array with those interfaces so the shapes have one declaration.
- ✅ **Bug — shared analyzer state (fixed by per-view cloning; test added):** `createAnalyzer` stores `initialData`/`emptyData` by reference from the shared `ANALYZER_DEFS`; two views/registries built from the same def mutate the same Maps/arrays. Use factories or clone on init/evict.
- ✅ **Bug — ConceptGraph edges (added `sourceTerm`, source-keyed adjacency, forward traversal, endpoint-inclusive subgraph; test added):** `createConceptGraphView` keys edges only by `targetTerm` and `subgraph()` matches only targets; source information is lost and edges from different sources collide. Revisit with `sourceTerm` or adjacency-keyed storage. Add a focused unit test.
- ✅ **`kernel/truth.ts` truth-law helpers (moved to `truth-verification.ts`)** may contain repeated verification tables (ties to §2.1).
- ✅ **Exported public-API audit (`pnpm exports:audit` green; `gate:exports` needs built `dist/` artifacts):** run `pnpm exports:audit` / `pnpm gate:exports` after splits; keep barrels consistent so no consumer breaks.

---

## 6. P4 — Ongoing Hygiene

- Generated artifacts (never hand-edit): `packages/generated/src/schemas.ts` (3374), `vitest.aliases.ts`, `ui/vite.aliases.ts`, `tsconfig.paths.json`, `vitest.*.config.ts`. Regenerate via their scripts.
- Add a pre-commit/CI check that `vitest.aliases.ts` and `ui/vite.aliases.ts` sizes do not regress (removed `.js` variants must not come back).
- Keep `src/index.ts` barrel exports aligned with packages it re-exports.
- Prefer deletion of unused modules over allowlisting in `refs-scan`.

---

## 7. Execution Plan

| Step | Focus | Status |
|---|---|---|
| 1 | P0 gates: `truth.ts` split, flaky test isolation, `refs:scan` zero-ref/schema repair, script updates | ✅ DONE |
| 2 | P0 scripts TS errors (55) — stale call sites fixed, dead one-offs deleted, supported scripts cited | ✅ DONE |
| 3 | P3 correctness/type dedupe (cognitive types, analyzer isolation, ConceptGraph edges, truth helpers) | ✅ DONE |
| 4 | P1 tooling (`refs:oversize`) + first splits (`fold-views`, `OracleSpec`, `loop/contract`) | ✅ DONE |
| 5 | P1 remaining 28 files (table in §3), prioritize tier 1: `nar/core.ts`, `GameFocus.ts`, `nar-execution.ts`, `observe-tools.ts`, `memory.ts` | ⬜ NEXT |
| 6 | P2 duplication: remeasure per package (use local tool or add devDependency; avoid network), then `terms`, `oracles`, `bin` under target | ⬜ TODO |
| 7 | P2 remaining packages; keep `impact`/`top-level` tests green | ⬜ TODO |
| 8 | Final verification: full gates, determinism rerun, docs/readme regeneration, commit | ⬜ TODO |

**Clarifications for next session:**
- `pnpm gate:exports` needs package `dist/` outputs; `pnpm exports:audit` is green without a build.
- P2 numbers in §4 are stale baselines from 2026-12-24; some modules (e.g. `terms` map/set) were already deduplicated before this pass. Recompute before editing.
- `pnpm refs:oversize -- --check` can be used as the future P1 gate once the remaining table reaches zero.

## 8. Success Criteria (measurable)

| Check | Target | Current |
|---|---|---|
| `pnpm tsc --noEmit` | 0 errors (packages + scripts) | ✅ 0 |
| `pnpm lint` | 0 | ✅ 0 |
| `pnpm test:unit` / `pnpm test:integration` | all pass, deterministic (repeat 3×) | ✅ 1459 / 56 (one run; repeat before release) |
| `pnpm complexity:budget` | green | ✅ green |
| `pnpm refs:scan` | zero-ref = 0, no stale registry/uncited findings | ✅ green |
| Files >500 lines (excl. `generated/`) | 0 | ❌ 28 remaining |
| `jscpd` per package (min-lines 6, min-tokens 40) | every package <5%, tier hotspots <2–3% | ⬜ not remeasured |
| `pnpm aliases:generate` diff | stable; alias tables not regrown | ✅ stable |
| `pnpm exports:audit` / `pnpm gate:exports` | pass after barrel changes | ✅ audit green; gate needs built `dist/` |

## 9. Non-Goals (explicit)

- ❌ New reasoning/ML algorithms or feature expansions in this debt pass
- ❌ Editing generated schema source by hand
- ❌ Package deploy/Docker/Redis/Electron
- ❌ Backwards compatibility shims

---

## 10. Quick Commands

```bash
# Gates
pnpm tsc --noEmit
pnpm lint
pnpm test:unit
pnpm test:integration
pnpm complexity:budget
pnpm refs:scan
pnpm refs:oversize            # recursive >500-line audit
tsx --tsconfig tsconfig.root.json scripts/oversize-files.ts --check

# Large-file audit (accurate)
find packages -name "*.ts" -path "*/src/*" -exec wc -l {} + | awk '$1>500' | grep -v generated | sort -rn

# Duplication (per package)
pnpm dlx jscpd packages/terms/src --min-lines 6 --min-tokens 40
pnpm dlx jscpd packages/oracles/src --min-lines 6 --min-tokens 40
pnpm dlx jscpd packages/ui-components/src --min-lines 6 --min-tokens 40
pnpm dlx jscpd packages/bin/src --min-lines 6 --min-tokens 40

# Regenerate derived artifacts
pnpm aliases:generate
pnpm vitest-configs:generate
```

---

*Generated: 2026-12-24 | Last progress update: P0 gates green, P3 done, P1 28 files remaining | Baseline: post-cleanup session (commits `a131d33b1`..`f97598025`)*
