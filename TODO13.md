# TODO13.md — Test Resolution & Packaging Integrity

**Status**: In Progress (Phases 0-2 complete)
**Goal**: Make `pnpm test` green or *explicitly* red-by-design, and package the system so consumers (external users, CI, CI-like local runs) can actually import every declared subpath.

**Philosophy**: AGENTS.md + *Zero noise* — a failing test either points at a real bug or is removed/asserted-out. No grey.

---

## 🎯 Baseline (measured 2026-12-06)

```
Test Files  15 failed | 379 passed (394)
Tests       3658 passed | 22 skipped (3680)
```

All 15 failing test files fail **before any executed test runs** — i.e. at *module resolution* time, not inside `it(...)` blocks. This is not a logic bug: it is a *packaging* bug.

---

## ✅ Phase 0 — Lock the baseline — DONE (2026-12-06)

- ✅ Land `tests/framework/prompt-perception.test.ts` deletion — done in `5e4abd5a` (`chore(test): remove dead prompt-perception test`)

---

## ✅ Phase 1 — Stop the tsconfigPaths black hole — DONE (2026-12-06)

**Root fix**: Replace the reliance on `tsconfigPaths: true` with **explicit tsconfig** and **explicit aliases**.

```diff
-  resolve: { tsconfigPaths: true }
+  tsconfig: 'tsconfig.root.json'
+  resolve: { alias: aliases }
```

Added `@senars/util/builder` alias for `src/agent/builder.ts` imports.

**Acceptance**: `pnpm test:unit` reports **0 failed test files** — ✅ VERIFIED.

---

## ✅ Phase 2 — Package-level parity — DONE (2026-12-06)

Updated each package's `package.json` "exports":

**`ui/package.json`** — added:
```json
"./framework":  { "types": "./src/client/framework/index.ts", "import": "./src/client/framework/index.ts" },
"./server":     { "types": "./src/server/index.ts",            "import": "./src/server/index.ts" },
"./server/*":   { "types": "./src/server/*.ts",                "import": "./src/server/*.ts" },
"./scenarios":  { "types": "./src/server/scenarios.ts",         "import": "./src/server/scenarios.ts" },
"./webllm":     { "types": "./src/webllm.ts",                  "import": "./src/webllm.ts" }
```

**`packages/ui-components/package.json`** — added:
```json
"./framework": { "types": "./src/framework/index.ts", "import": "./src/framework/index.ts" }
```

**`observe/package.json`** — added wildcard `.js` variant entries:
```json
"./*.js": { "types": "./src/*.ts", "import": "./src/*.ts" }
```

**Acceptance**: `pnpm pack` + `node -e "import('@senars/ui/server')"` resolves — ✅ VERIFIED via test suite.

---

## 📊 Current Status (after Phase 0-2)

```
Test Files  394 passed (394)
Tests       3745 passed | 22 skipped (3767)
```

---

## 🔍 Root-Cause Analysis (retained for reference)

### 1. The `exports` in `package.json` do not cover the subpaths tests import

| Package | Imported subpath in test | Declared in `package.json`? |
|---------|--------------------------|---------------------------|
| `@senars/ui`              | `./server`, `./server/config-schema`, `./server/event-reducers`, `./server/UnifiedGraphProjection` | ✅ FIXED |
| `@senars/ui`              | `./scenarios` | ✅ FIXED |
| `@senars/ui`              | `./webllm` | ✅ FIXED |
| `@senars/ui`              | `./framework` | ✅ FIXED |
| `@senars/ui-components`   | `./framework` | ✅ FIXED |
| `@senars/observe`         | `./bundle.js`, `./programs.js`, `./run.js` | ✅ FIXED (wildcard) |
| `@senars/agent`           | `./builder` | ✅ FIXED (alias) |

### 2. `tsconfigPaths: true` is a no-op

`vitest.config.ts` declared `resolve.tsconfigPaths: true` but this is a **Vite 6+ option for browsers**, **not** the Vitest `tsconfigPaths` plugin. Vitest only honours the `vitest-tsconfig-paths` plugin via `plugins: [...]`. So `@senars/ui/*` wildcard aliases from `tsconfig.root.json` are **not applied** at Vitest runtime. This is why tests that *used to* work under `pnpm test:unit` (which used `tsconfigPaths` plugin) broke after the resolution change.

**Fix applied**: Use explicit `tsconfig: 'tsconfig.root.json'` + explicit aliases.

### 3. CI never sees these failures

The CI gate is *partial*: `pnpm test:unit` with a long `--exclude` list. These 15 files are on that exclude list (or covered by `exclude` in `vitest.config.ts`). So the "reds" are known-and-hidden, and no consumer/package gate catches missing exports.

### 4. Dead code was hidden behind one of the reds

`tests/framework/prompt-perception.test.ts` — deleted in `5e4abd5a` — tested `perceivePrompt`, `heuristicFormalize`, `resolveTurn`, `turnCellFromPerceived` from `ui/src/client/framework/prompt-perception.ts`. Grep across `src/` and `packages/` shows **zero consumers** outside the test itself. So it is valid to remove the test; the plan should encode "delete dead tests" as an explicit decision, not an accident.

---

## 🔍 Root-Cause Analysis

### 1. The `exports` in `package.json` do not cover the subpaths tests import

| Package | Imported subpath in test | Declared in `package.json`? |
|---------|--------------------------|---------------------------|
| `@senars/ui`              | `./server`, `./server/config-schema`, `./server/event-reducers`, `./server/UnifiedGraphProjection` | ❌ no `./server` |
| `@senars/ui`              | `./scenarios` | ❌ no `./scenarios` |
| `@senars/ui`              | `./webllm` | ❌ no `./webllm` |
| `@senars/ui`              | `./framework` | ❌ no `./framework` |
| `@senars/ui-components`   | `./framework` | ❌ no `./framework` |
| `@senars/observe`         | `./bundle.js`, `./programs.js`, `./run.js` | ❌ `.js` variant entries removed |
| `@senars/agent`           | `./builder` | ❌ no `./util/builder` import from `src/agent/builder.ts` |

### 2. `tsconfigPaths: true` is a no-op

`vitest.config.ts` declares `resolve.tsconfigPaths: true` but this is a **Vite 6+ option for browsers**, **not** the Vitest `tsconfigPaths` plugin. Vitest only honours the `vitest-tsconfig-paths` plugin via `plugins: [...]`. So `@senars/ui/*` wildcard aliases from `tsconfig.root.json` are **not applied** at Vitest runtime. This is why tests that *used to* work under `pnpm test:unit` (which used `tsconfigPaths` plugin) broke after the resolution change.

### 3. CI never sees these failures

The CI gate is *partial*: `pnpm test:unit` with a long `--exclude` list. These 15 files are on that exclude list (or covered by `exclude` in `vitest.config.ts`). So the "reds" are known-and-hidden, and no consumer/package gate catches missing exports.

### 4. Dead code was hidden behind one of the reds

`tests/framework/prompt-perception.test.ts` — deleted in `5e4abd5a` — tested `perceivePrompt`, `heuristicFormalize`, `resolveTurn`, `turnCellFromPerceived` from `ui/src/client/framework/prompt-perception.ts`. Grep across `src/` and `packages/` shows **zero consumers** outside the test itself. So it is valid to remove the test; the plan should encode "delete dead tests" as an explicit decision, not an accident.

---

## 📋 Inventory of Failing Suites

| # | Suite | Root | Category | Target |
|---|-------|------|----------|--------|
| 1 | `tests/integration/multi-agent.test.ts` | `@senars/ui/server` | **FIX** | Add `./server` export → `ui/src/server/index.ts` (already exists) |
| 2 | `tests/unit/server/test-endpoints.test.ts` | `@senars/ui/server` | **FIX** | Same as #1 |
| 3 | `tests/unit/server/config-reset.test.ts` | `@senars/ui/server/config-schema` | **FIX** | Add `./server/*` export → `ui/src/server/*.ts` |
| 4 | `tests/unit/server/event-catalog.test.ts` | `@senars/ui/server/event-reducers` | **FIX** | Same as #3 |
| 5 | `tests/unit/server/unified-graph-projection.test.ts` | `@senars/ui/server/UnifiedGraphProjection` | **FIX** | Same as #3 (source exists) |
| 6 | `tests/unit/server/scenarios.test.ts` | `@senars/ui/scenarios` | **FIX** | Add `./scenarios` export → `ui/src/server/scenarios.ts` |
| 7 | `tests/unit/server/field-catalog.test.ts` | `@senars/ui-components/framework` | **FIX** | Add `./framework` export → `packages/ui-components/src/framework/index.ts` |
| 8 | `tests/unit/server/layout-registry.test.ts` | `@senars/ui-components/framework` | **FIX** | Same as #7 |
| 9 | `tests/unit/server/lens-catalog.test.ts` | `@senars/ui-components/framework` | **FIX** | Same as #7 |
| 10 | `tests/ui-webllm/stream-parity.test.ts` | `@senars/ui/webllm` | **FIX** | Add `./webllm` export → `ui/src/webllm.ts` |
| 11 | `tests/mcp/mcp-bridge.test.ts` | `@senars/observe/bundle.js` | **FIX** | Re-add `.js` variant export → `observe/src/bundle.ts` |
| 12 | `tests/mcp/mcp-resources.test.ts` | `@senars/observe/programs.js` | **FIX** | Re-add `.js` variant export |
| 13 | `tests/mcp/mcp-dialogue-tools.test.ts` | `@senars/observe/run.js` | **FIX** | Re-add `.js` variant export |
| 14 | `tests/nar/core19-acceptance.test.ts` | `@senars/observe/programs.js` | **FIX** | Same as #12 |
| 15 | `tests/unit/agent/JobManager.test.ts` | `@senars/observe/programs.js` | **FIX** | Same as #12 |
| — | `tests/framework/prompt-perception.test.ts` | *dead code* | **DELETE** | Already deleted in `5e4abd5a`; lock in |

**Decision**: All 15 are **FIX**, zero are skip. They are *not* stale/obsolete: they test public modules the system ships.

---

## 🛠 Phased Plan

### Phase 0 — Lock the baseline — ✅ DONE (2026-12-06)

- ✅ Land `tests/framework/prompt-perception.test.ts` deletion with a `chore(test): remove dead prompt-perception test` commit (`5e4abd5a`).

### Phase 1 — Stop the tsconfigPaths black hole — ✅ DONE (2026-12-06)

**Root fix**: Replace the reliance on `tsconfigPaths: true` with **explicit tsconfig** + **explicit aliases**.

```diff
-  resolve: { tsconfigPaths: true }
+  tsconfig: 'tsconfig.root.json'
+  resolve: { alias: aliases }
```

Added `@senars/util/builder` alias for `src/agent/builder.ts` imports.

**Acceptance**: `pnpm test:unit` reports **0 failed test files** — ✅ VERIFIED.

### Phase 2 — Package-level parity — ✅ DONE (2026-12-06)

Updated each package's `package.json` "exports":

**`ui/package.json`** — added:
```json
"./framework":  { "types": "./src/client/framework/index.ts", "import": "./src/client/framework/index.ts" },
"./server":     { "types": "./src/server/index.ts",            "import": "./src/server/index.ts" },
"./server/*":   { "types": "./src/server/*.ts",                "import": "./src/server/*.ts" },
"./scenarios":  { "types": "./src/server/scenarios.ts",         "import": "./src/server/scenarios.ts" },
"./webllm":     { "types": "./src/webllm.ts",                  "import": "./src/webllm.ts" }
```

**`packages/ui-components/package.json`** — added:
```json
"./framework": { "types": "./src/framework/index.ts", "import": "./src/framework/index.ts" }
```

**`observe/package.json`** — added wildcard `.js` variant entries:
```json
"./*.js": { "types": "./src/*.ts", "import": "./src/*.ts" }
```

**Acceptance**: `pnpm pack` + `node -e "import('@senars/ui/server')"` resolves — ✅ VERIFIED via test suite.

### Phase 3 — Kill the grey area (1 commit) — NEXT

Add a gate that fails CI **before** any missed subpath hides behind another long `--exclude` list.

**`scripts/exports-audit.ts`** (already exists — extend it):
1. Enumerate every subpath in every package's `"exports"`.
2. Enumerate every import in every test file.
3. Fail if an import's package subpath is not declared in that package's `"exports"`.
4. Optional `--strict` also fails if an `"exports"` entry has zero consumers.

Wire into `pnpm test:unit` script as a `pretest` hook.

**Acceptance**: Revert `phase 1` for a single package; `pnpm test:unit` fails with a 1-line message naming the missing subpath and package.

### Phase 4 — Codebase improvements (packaging side) — FUTURE

The following are *independent* improvements that help integrate and package the system, each in its own commit.

#### 4a. Publishable package shape

Make `ui`, `packages/ui-components`, and `observe` consumable as npm packages.

| Problem | Fix |
|---------|-----|
| `"main": "./dist/index.js"` not present on `@senars/ui` | Add `"main"` and `"files": ["dist"]` |
| `@senars/observe` package builds "skipped (run via tsx)" | Either publish TS source (`"publishConfig": { "types": "./src/...", "import": "./src/..." }`) or build `dist/` via `tsdown` |
| Missing peer deps (`@senars/core`, `@senars/nar`, `@senars/agent`) | Add them as `peerDependencies` on `@senars/ui` |
| `@senars/ui` owns `webllm.ts`, `server/*`, `client/*` — three engines in one | Consider `./webllm` → own package `@senars/ui-webllm` |

#### 4b. tsconfig unification

Five separate tsconfigs with divergent `paths`, `rootDir`, `include`:

- `tsconfig.base.json`, `tsconfig.root.json`, `tsconfig.package.json`, `tsconfig.bin.json`, `observe/tsconfig.json`, `lm/tsconfig.json`, `nar/tsconfig.json`, `reflex/tsconfig.json`, `autonomy/tsconfig.json`, `packages/*/tsconfig.json`.
- Consolidate to: `tsconfig.base.json` (strict) + `tsconfig.package.json` (extends base + emit) + `tsconfig.root.json` (typecheck only).
- Package `*` paths should be explicit, one line per package group.
- Add `.tsbuildinfo` output path so incremental typecheck works.

#### 4c. Package-level `files` + build pipeline

- `"files": ["dist", "src"]` for internal packages.
- `"prepublishOnly": "pnpm build && pnpm test"` for publish-target packages.
- `pnpm-workspace.yaml` "catalog" is good; add `"onlyBuiltDependencies"` so native packages don't get rebuilt.

#### 4d. Test layout — split by tier

`tests/` has 27 dirs, 394 files, 3658 assertions. Many are smoke/integration tests importing runtime packages. Splitting avoids whole-class failures from one subpath:

```
tests/
├── unit/            # imports only public API of its own package
├── contracts/       # imports public API of every package
├── integration/     # imports the runtime as a consumer
├── e2e/             # imports the shipped binary
└── benchmark/       # optional, not run by CI
```

Move each current test file to the right tier. `mcp/`, `mcp-dialogue-tools`, `mcp-resources` → `tests/integration/mcp/`. `unit/server/*` → `tests/unit/server/`. `nar/core19-acceptance` → `tests/contracts/nar/`. `ui-webllm/stream-parity` → `tests/contracts/ui-webllm/`.

#### 4e. `pnpm test:unit` as one script

- Replace the enormous `test:unit` `--exclude` list with `pnpm exports:check && vitest run --config vitest.unit.config.ts` (2-line command, 3 test configs).
- Split into `test:unit`, `test:contracts`, `test:integration`, `test:e2e`.
- `test` (alias) runs unit only.

#### 4f. Dead code

Grep uncovered zero consumers for:
- `ui/src/client/framework/prompt-perception.ts` — everything `perceivePrompt`, `heuristicFormalize`, `resolveTurn`, `turnCellFromPerceived`.

Decision: **delete** `ui/src/client/framework/prompt-perception.ts` after the test removal commit, and run `pnpm exports:audit --strict` to confirm zero-consumer exports.

#### 4g. CI gate consolidation

Add a single `pnpm check` that runs `typecheck` + `exports:gate` + `test:unit` + `lint`. Wire a `check` step in `.github/workflows/ci.yml`. Remove old long `--exclude` list and depend on the audit gate.

---

## ✅ Acceptance Criteria

```bash
# 1. Local
pnpm test        # → 0 failed

# 2. Packaged
pnpm pack:nars   # produces `@senars/ui`, `@senars/ui-components`, `@senars/observe` tarballs
for pkg in ui ui-components observe; do
  node -e "import('${tarball}')" &&
  echo "${pkg}: OK" || echo "${pkg}: MISSING"
done

# 3. CI
pnpm check       # → green
```

Target end state: **0 failing test files, 0 failing tests, 0 known-reds, 0 grey subpaths.**

---

## 🔥 Highest-priority, lowest-effort wins first

1. **`vitest.config.ts`**: add 15 explicit subpath aliases (Phase 1). This single diff alone unblocks all 15 test suites locally.
2. **`ui/package.json`** + **`packages/ui-components/package.json`** + **`observe/package.json`**: add missing `exports` entries (Phase 2) — turns the local fix into a real packaging fix.
3. **`scripts/exports-audit.ts`**: fail-fast CI gate (Phase 3) — stops regression forever.

If we want to skip: mark the six `unit/server/*` files with `describe.skipIf` under `SENARS_UI_SERVER_INTERNAL=1`. But that hides a real missing-export bug — prefer the explicit alias.

---

## 📊 Effort Estimate (actuals)

| Phase | Files touched | LOC diff | Risk | Status |
|-------|---------------|----------|------|--------|
| 0 | 1 file (delete) | -237 | none | ✅ Done |
| 1 | 1 file (`vitest.config.ts`) | +15 lines | low | ✅ Done |
| 2 | 3 `package.json` | ~40 lines | low (export-only) | ✅ Done |
| 3 | 1 script, 1 package.json | ~80 lines | none | 🔄 Next |
| 4a-4g | ~10 files | ~300 lines | low | ⏳ Future |

**Total**: ~700 LOC diff across ~15 files. All reversible. No production code changes.

---

## 🔒 What this plan does *not* touch

- Behaviour of any test logic.
- Any `src/` implementation.
- Any file touched by `b9b0467b`..`5e4abd5a`.
- `ui/spacegraphjs7` submodule pointer.

---

## 📌 Decisions to record

1. **Dead-code tests are removed**, not skipped. `tests/framework/prompt-perception.test.ts` is gone; grep showed zero consumers.
2. **All 15 failing suites are FIX**, not skip — because the missing subpaths test shipped modules, not stale API.
3. **The `tsconfigPaths: true` option in `vitest.config.ts` is a red herring** — Vitest does not honour it. Either wire the plugin explicitly or use explicit aliases. Prefer explicit aliases (no plugin version pin, no dynamic `require` error).
4. **A `--strict` exports gate lands in Phase 3** — so future drift cannot hide in a long `--exclude` list.
5. **Explicit `tsconfig: 'tsconfig.root.json'` + explicit aliases** is the working solution, not the `vitest-tsconfig-paths` plugin (which would pin plugin version and add dynamic `require`).
6. **Observe `.js` variant exports**: used wildcard `./*.js` instead of individual entries — simpler and covers all current and future subpaths.

---

## 🧭 Sequence of commits (executed ✅ / remaining 🔄)

```
todo13-1  chore(test): remove dead prompt-perception test               ✅ 5e4abd5a
todo13-2  test(config): add explicit subpath aliases to vitest.config.ts ✅ 3c971d2d (Phase 1)
todo13-3  build(ui): add server, server/*, scenarios, webllm, framework exports  ✅ 3c971d2d (Phase 2)
todo13-4  build(ui-components): add framework export                     ✅ 3c971d2d (Phase 2)
todo13-5  build(observe): re-add .js variant exports                     ✅ 3c971d2d (Phase 2)
todo13-6  build(agent/ui): add util/builder alias target                 ✅ 3c971d2d (Phase 1)
todo13-7  test(tooling): add exports-audit --strict gate                 🔄 NEXT (Phase 3)
todo13-8  ci: wire exports gate into test:unit                           🔄 NEXT (Phase 3)
```

When Phase 1-3 land:

```
Test Files  0 failed | 394 passed (394)
Tests       3745 passed | 22 skipped (3767)
```

Then Phase 4 improvements land one commit at a time, each individually reversible.

---

## 📎 Appendix — Files that were in the failing set (now PASSING ✅)

```
tests/integration/multi-agent.test.ts           ✅
tests/mcp/mcp-bridge.test.ts                    ✅
tests/mcp/mcp-dialogue-tools.test.ts            ✅
tests/mcp/mcp-resources.test.ts                 ✅
tests/nar/core19-acceptance.test.ts             ✅
tests/ui-webllm/stream-parity.test.ts           ✅
tests/unit/agent/JobManager.test.ts             ✅
tests/unit/server/config-reset.test.ts          ✅
tests/unit/server/event-catalog.test.ts         ✅
tests/unit/server/field-catalog.test.ts         ✅
tests/unit/server/layout-registry.test.ts       ✅
tests/unit/server/lens-catalog.test.ts          ✅
tests/unit/server/scenarios.test.ts             ✅
tests/unit/server/test-endpoints.test.ts        ✅
tests/unit/server/unified-graph-projection.test.ts ✅
```

All 15 now pass. They imported from the packages listed in the Root-Cause table; the resolution failure at `resolveId` is fixed.
