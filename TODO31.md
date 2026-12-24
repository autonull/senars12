# TODO31.md — Post-Cleanup Debt, Gate Restoration & Deep Refactoring

**Goal:** Restore every failing gate, finish large-file splits, and drive duplication/dead-code to zero-drift across the workspace.

**Context:** TODO30 declared "0 files >500 lines", but its audit used a shallow glob (`packages/*/src/**/*.ts`) that missed nested modules. A December cleanup pass (see §1) removed dead NAR modules, split `bin/mcp/tools.ts` and `cognitive/fold-queries.ts`, deduplicated `kernel/reduce.ts`, `memory/fold-views.ts`, `loop/record.ts`, and halved generated alias tables. Three known gate failures remain, plus ~33 source files over 500 lines and several duplication hotspots.

**Constraints:** Same as TODO29/30 — no `pnpm deploy`, no Docker, no Redis, no Electron. Production = `tsx` in prod mode. No backwards compatibility (no users). Unit tests must stay deterministic (no mocks; test behavior).

---

## 0. Executive Summary

| Metric | Current (2026-12-24) | Target | Status |
|---|---|---|---|
| Unit tests | 1456 pass | 1456+ pass | ✅ green (1 flaky, see §1.5) |
| Integration tests | 56 pass | 56+ pass | ✅ green |
| Lint (`biome`) | 0 errors | 0 | ✅ green |
| Package `tsc` | 0 errors | 0 | ✅ green |
| Script `tsc` | **55 errors** | 0 | ❌ P0 |
| `complexity:budget` | **FAIL** (`kernel/src/truth.ts` 588 > 550) | green | ❌ P0 |
| `refs:scan` | **FAIL (~45 findings)** | green / 0 zero-ref | ❌ P0 |
| Zero-ref modules | 19 (2 real + 17 schemas/genome) | 0 | ❌ P0 |
| Source files >500 lines (excl. generated) | **~33** | 0 | ❌ P1 |
| Duplication — `terms` | 758 lines (9.88%) | <5% | ❌ P2 |
| Duplication — `ui-components` | 97 clones / 942 lines (5.72%) | <4% | ❌ P2 |
| Duplication — `bin` | 54 clones / 564 lines (3.56%) | <2% | ❌ P2 |
| Duplication — `oracles` | 44 clones / 462 lines (6.61%) | <3% | ❌ P2 |
| Duplication — `logics` | 389 lines (5.98%) | <3% | ❌ P2 |
| Duplication — `server` / `admit` / `surface` / `games` | 2–4.2% each | <2% | ❌ P2 |
| Duplication — `nar` | 0 (0.00%) | 0 | ✅ DONE |
| Duplication — `kernel` | 85 lines (2.04%) | <2% | ⚠️ P2 |

---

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

### 1.5 Known flaky test (P0 reliability)
`tests/unit/core/gate-correlation-id.test.ts` intermittently fails in full parallel runs: `minted()` returns 500 because a concurrent test replaces the process-wide id source mid-test. Either run that file in an isolated pool/worker, or scope the counting source to the gate via dependency injection. Do not paper over with retries.

---

## 2. P0 — Restore All Gates (1–2 days)

### 2.1 `complexity:budget` (kernel LOC)
- Failure: `packages/kernel/src/truth.ts` LOC 588 > cap 550 (`scripts/complexity-budget.ts`).
- Options: split `truth.ts` into `truth/` submodules (ops, normalization, verification) with a barrel, or raise the cap in the same commit only if deliberate (policy prefers split).
- Re-run: `pnpm complexity:budget`.

### 2.2 `refs:scan` findings
Current failures include:
- Zero-ref modules: `packages/admit/src/books-re-fold.ts`, `packages/faculties/src/judgment/consolidation.ts`, and 17 `packages/schemas/src/genome/**` modules.
  - `schemas/genome/{defs,handlers,schemas/*}` are leftovers from the TODO30 split; some scripts still name them: `scripts/schema-grammar.ts` (lines 58–82), `scripts/narsese-literals.ts` (line 85), `scripts/generated-artifacts.ts`. Decide per file: delete + update scripts, or wire into `genome/index.ts`.
  - `books-re-fold.ts` (398 lines) and `judgment/consolidation.ts` (281 lines) need an owner decision: delete or import/export from package barrel.
- Uncited scripts (16+): `scripts/fix-package-configs.ts`, `generate-evidence.ts`, `manifold-reward-head-ab.ts`, `p2-oracle-ablation.ts`, `persist-mining-results.ts`, `persist-prefetch.ts`, `rerun-capability.ts`, `reward-app-ab.ts`, `reward-head-arm.ts`, `rl-parity-record.ts`, `run-dialogue-sessions.ts`, `run-distillation.ts`, `save-reward-artifact.ts`, `tier0-smoke.ts`, `train-reward-stageB.ts`, `verify-jsonl.ts` — add root `package.json` scripts or move to an archive dir.
- Stale flake registry: `tests/nar/todo27-resolution.test.ts` (singleton state leaks across resolutions) — fix test isolation.
- Uncovered test: `tests/gates/gates-boundary.test.ts` not mapped to any vitest tier — add to a tier in `scripts/lib/core/gates.ts` (`VITEST_TIERS`) and regenerate configs (`pnpm vitest-configs:generate`).
- Registry-reaching invocation: `scripts/generate-openapi-client.ts` uses `npx`/registry binary — switch to `pnpm exec`/local devDependency.

### 2.3 Script TypeScript errors (55)
`pnpm tsc --noEmit` reports 0 package errors but 55 in `scripts/` (e.g. `rl-parity-record.ts`, `run-dialogue-sessions.ts`, `run-distillation.ts`, `save-reward-artifact.ts`, `train-reward.ts`, `train-reward-stageB.ts`).
- Decide policy: bring scripts into the typecheck program (fix errors using current types, likely stale APIs like `NAR.shutdown`, `EpisodicMemory.recall`, `Budget.consumed`, `LearningEvent`) or exclude scripts explicitly in root tsconfig with a documented boundary. Current `complexity-budget.json` claims `rootTypecheckErrors: 0`, so they must be reconciled.
- Prefer fixing stale call sites against current API; delete scripts that no longer represent a supported workflow.

---

## 3. P1 — Large Files (target ≤500 lines each, excl. generated 3374-line `schemas.ts`)

Audit command: `find packages -name "*.ts" -path "*/src/*" -exec wc -l {} + | awk '$1>500' | grep -v generated | sort -rn`

| File | Lines | Split Direction |
|---|---|---|
| `nar/src/core.ts` | 1457 | Extract composition steps (memory, inference, execution wiring) into builder functions/modules; do not re-introduce unused stub classes |
| `focus/src/GameFocus.ts` | 784 | Extract tick pipeline stages + handover/telemetry |
| `nar/src/nar-execution.ts` | 781 | Extract cycle stages (`perceive`/`attend`/`reason`/`authorize`/`propose`/`learn`) |
| `bin/src/lib/mcp/observe-tools.ts` | 775 | Split into observe-run tools vs bundle/replay tools |
| `memory/src/memory.ts` | 765 | Extract concept store facade + consolidation hooks |
| `admit/src/repertoire.ts` | 740 | Split artifact/book types from store logic |
| `loop/src/contract.ts` | 730 | Split contract types/schema from evaluation |
| `memory/src/fold-views.ts` | 722 | Split analyzer defs/views from core view factories (also dedupes inline types) |
| `loop/src/appraise.ts` | 714 | Split rubric stages |
| `admit/src/sandbox.ts` | 699 | Split policy vs execution |
| `faculties/src/engine.ts` | 697 | Split engine wiring from stage handlers |
| `contract/src/routes.ts` | 689 | Split route groups by resource |
| `proposal/src/lifecycle.ts` | 682 | Split lifecycle state machine from gate adapters |
| `kernel/src/step.ts` | 670 | Split stage implementations (fits budget cap 700, aim lower) |
| `agent/src/phases.ts` | 650 | Split phase definitions |
| `oracles/src/OracleSpec.ts` | 646 | Split spec types from registry/loader |
| `admit/src/policies.ts` | 591 | Split policy rules |
| `schemas/src/genome/schemas/events/nar.ts` | 590 | Zero-ref candidate (see §2.2) |
| `kernel/src/truth.ts` | 588 | P0 split (see §2.1) |
| `kernel/src/reduce.ts` | 587 | Acceptable under 650 cap; optional further split |
| `events/src/bridge.ts` | 587 | Split adapters by event family |
| `events/src/taxonomy.ts` | 578 | Data table — keep, or split per domain |
| `oracles/src/oracle.ts` | 568 | Split registry/oracle interfaces |
| `loop/src/select.ts` | 568 | Split candidate filters/scoring |
| `agent/src/create-agent.ts` | 555 | Split factory presets |
| `util/src/ledger.ts` | 533 | Split schema helpers |
| `bin/src/commands/demo/record.ts` | 525 | Split recording helpers |
| `oracles/src/pins.ts` | 517 | Split pin store serialization |
| `util/src/bag.ts` | 513 | Split priority/bag operations |
| `games/src/arena-lanes.ts` | 506 | Extend lane config factory |
| `loop/src/self-model.ts` | 505 | Split self-model updates |
| `admit/src/admission-machinery.ts` | 504 | Split pipeline stages |

**Pattern:** keep the original path as a barrel re-export so importers and alias tables stay stable; run `pnpm aliases:generate` after new files appear (source-module aliases are derived automatically). Verify no cycles (`madge`) and no new zero-ref modules.

### 3.1 Audit-tooling fix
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

## 5. P3 — Type/API Dedupe & Correctness Fixes

- **Cognitive duplicate types:** `CapabilitySnapshot` and `CapabilityDiff` are declared both in `packages/cognitive/src/types.ts` (lines ~120–133) and `packages/cognitive/src/fold-queries/capability.ts` (post-split). Re-export from one source.
- **Fold-views analyzer data types:** exported `*AnalyzerData` interfaces (lines ~652–733) duplicate inline shapes in `ANALYZER_DEFS` (`initialData`/`emptyData`). Type the defs array with those interfaces so the shapes have one declaration.
- **Bug — shared analyzer state:** `createAnalyzer` stores `initialData`/`emptyData` by reference from the shared `ANALYZER_DEFS`; two views/registries built from the same def mutate the same Maps/arrays. Use factories or clone on init/evict.
- **Bug — ConceptGraph edges:** `createConceptGraphView` keys edges only by `targetTerm` and `subgraph()` matches only targets; source information is lost and edges from different sources collide. Revisit with `sourceTerm` or adjacency-keyed storage. Add a focused unit test.
- **`kernel/truth.ts` truth-law helpers** may contain repeated verification tables (ties to §2.1).
- **Exported public-API audit:** run `pnpm exports:audit` / `pnpm gate:exports` after splits; keep barrels consistent so no consumer breaks.

---

## 6. P4 — Ongoing Hygiene

- Generated artifacts (never hand-edit): `packages/generated/src/schemas.ts` (3374), `vitest.aliases.ts`, `ui/vite.aliases.ts`, `tsconfig.paths.json`, `vitest.*.config.ts`. Regenerate via their scripts.
- Add a pre-commit/CI check that `vitest.aliases.ts` and `ui/vite.aliases.ts` sizes do not regress (removed `.js` variants must not come back).
- Keep `src/index.ts` barrel exports aligned with packages it re-exports.
- Prefer deletion of unused modules over allowlisting in `refs-scan`.

---

## 7. Execution Plan

| Day | Focus | Deliverable |
|---|---|---|
| 1 | P0 gates: `truth.ts` split, flaky test isolation, `refs:scan` zero-ref/schema deletion + script updates | `complexity:budget`, `refs:scan`, lint, tests green |
| 2 | P0 scripts TS errors (55) — fix stale API call sites or explicitly exclude with boundary doc | `pnpm tsc --noEmit` clean repo-wide |
| 3–4 | P1 large files tier 1: `nar/core.ts`, `nar-execution.ts`, `GameFocus.ts`, `memory.ts`, `observe-tools.ts`, `fold-views.ts` | ≤500 lines each, barrels kept, tests green |
| 5 | P1 large files tier 2 (remaining ~27 files) | all source ≤500 (excl. generated) |
| 6 | P2 duplication: `terms`, `oracles`, `bin` | each under target; jscpd re-measured |
| 7 | P2 duplication: remaining packages + P3 type/bug fixes | report below 2% per tier; focused tests added |
| 8 | Verification, `complexity:budget` baseline update, docs/README regeneration (`pnpm readme` where needed) | all gates green, baseline recorded |

---

## 8. Success Criteria (measurable)

| Check | Target |
|---|---|
| `pnpm tsc --noEmit` | 0 errors (packages + scripts) |
| `pnpm lint` | 0 |
| `pnpm test:unit` / `pnpm test:integration` | all pass, deterministic (repeat 3×) |
| `pnpm complexity:budget` | green |
| `pnpm refs:scan` | zero-ref modules = 0, no stale registry/uncited findings |
| Files >500 lines (excl. `generated/`) | 0 |
| `jscpd` per package (min-lines 6, min-tokens 40) | every package <5%, tier hotspots <2–3% |
| `pnpm aliases:generate` diff | stable; alias tables not regrown |
| `pnpm gate:exports` / `pnpm exports:audit` | pass after barrel changes |

---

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

*Generated: 2026-12-24 | Baseline: post-cleanup session (commits `a131d33b1`..`f97598025`)*
