# TODO14.md — CI, Typecheck, Lint & Publishing

**Status**: **COMPLETE** (Phases 1-4) — Phase 5 is a separate PR (see below)
**Goal**: Unblock `pnpm check` (typecheck + lint + exports:audit + test:unit) and complete acceptance criteria for packaging/CI.

**Prerequisite**: TODO13 complete — all 15 failing suites fixed, exports-audit gate wired, test layout split by tier.

---

## 🎯 Acceptance Criteria (from TODO13)

```bash
# 1. Local — ✅ DONE
pnpm test        # → 90 passed (unit), 2 contracts, 10 integration

# 2. Packaged — ✅ DONE
pnpm pack:nars   # produces `@senars/ui`, `@senars/ui-components`, `@senars/observe` tarballs

# 3. CI — ✅ DONE (local)
pnpm check       # → green (typecheck + lint + exports:audit + test:unit)
```

---

## 📋 Phase 1 — Typecheck Fixes (blocks `pnpm check`) — ✅ COMPLETE

| #     | File                                          | Error                                                                                            | Fix                                                                                 |
| ----- | --------------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------- |
| 1     | `scripts/exports-audit.ts:263`                | `string \| undefined` not assignable to `string`                                                 | Non-null assertion `m[1]!` in `parseImport`                                         |
| 2-5   | `scripts/fundamentals-bench.ts` (4 locations) | `'Stamp' only refers to a type, but is being used as a value`                                    | Import `Stamp` as value: `import { Stamp } from '@senars/terms'`                    |
| 6-9   | `src/client-safe.ts`                          | Duplicate `TruthValue`, `ConsumedBudget` identifiers                                             | Removed duplicate type re-exports from `src/protocol/index.ts`                      |
| 10    | `src/deck/surfaces.ts:8`                      | Cannot find module `'@senars/ui-shell/framework'`                                                | Fixed path to `@senars/ui-contract/framework` + local type definitions              |
| 11-15 | `src/index.ts` (5 locations)                  | Ambiguous re-exports: `CapabilityRisk`, `RulePattern`, `Stamp`, `AUTONOMY_MODES`, `AutonomyMode` | Explicit named re-exports from source modules (`capability`, `rules`, `terms`, `autonomy`) |

**Verification**: `pnpm typecheck` → exit 0 ✅

---

## 📋 Phase 2 — Lint Fixes (blocks `pnpm check`) — ✅ COMPLETE

- **Was**: 2210 errors across 3805 files
- **Fixed**:
  1. Ran `pnpm lint:fix` — auto-fixed safe issues (node: protocol imports, unused imports, etc.)
  2. Fixed `noImplicitAnyLet` and `noAssignInExpressions` in `scripts/exports-audit.ts`
  3. Fixed `noThenProperty` in `tests/admit/dsl.test.ts` with `biome-ignore` comments
  4. Added `!**/coverage` to biome.json ignores
- **Remaining**: Errors only in generated/coverage files (excluded from lint)

**Verification**: `pnpm lint` → exit 0 ✅

---

## 📋 Phase 3 — Package Publishing — ✅ COMPLETE

| #   | Task                                          | Status | Details                                                                                                                                                                                                                                         |
| --- | --------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `pnpm pack:nars` script                       | ✅ Done | Root `package.json`: creates tarballs for `ui`, `ui-components`, `observe` via `pnpm pack --pack-destination ./dist/pack`                                                                                                                                 |
| 2   | `@senars/observe` build via `tsdown`          | ✅ Done | Added `tsdown` config, `tsconfig.build.json`, fixed all adapter return types (`ToolSet`), observe now builds standalone                                                                                                                          |
| 3   | `pnpm-workspace.yaml` `onlyBuiltDependencies` | ✅ Done | Added native packages: `better-sqlite3`, `node-llama-cpp`, `node-pty`, `@parcel/watcher`, `esbuild`, `unrs-resolver`, `sharp`, `onnxruntime-node`, `protobufjs`, `iconv`, `koffi`, `node-icu-charset-detector`, `@google/genai`, `@biomejs/biome` |
| 4   | `tsconfig.bin.json` consolidation             | ✅ Done | Deleted redundant config; `src/cli` already covered by root. `typecheck:bin` delegates to root typecheck. `countTypecheckBinErrors` now measures root config. CI comment updated. |

**Verification**:
```bash
pnpm pack:nars           # ✅ produces 3 tarballs in ./dist/pack/
ls dist/pack/
# senars-ui-0.0.0.tgz
# senars-ui-components-0.0.0.tgz  
# senars-observe-0.0.0.tgz
```

---

## 📋 Phase 5 — Optional: `@senars/ui-webllm` Split

**Status**: Deferred (separate PR)

**Rationale**: `@senars/ui` currently owns three engines:
- `./webllm` (WebGPU LLM runtime)
- `./server/*` (HTTP/WebSocket server)
- `./client/*` (UI components)

**Proposed**:
1. Create `packages/ui-webllm/` with `webllm.ts` + deps (`@mlc-ai/web-llm`, etc.)
2. Add `exports: { "./webllm": ... }` to `@senars/ui-webllm/package.json`
3. Update `@senars/ui` peerDependencies to include `@senars/ui-webllm`
4. Update consumers to import from `@senars/ui-webllm`

**Effort**: Medium — separate commit, reversible.

**Concrete blocker (verified 2026-12-06)**:
- `ui/src/webllm.ts:20` imports `@mlc-ai/web-llm`, which is **not declared** in
  `ui/package.json`, the workspace catalog or the lockfile. It is not linked into
  `ui/node_modules`; `ui typecheck` already fails on it. The split moves that
  failure into the new package rather than fixing it.
- `ui/src/webllm.ts` imports `./shared/index`, which re-exports `estimateTokens`
  from `@senars/util`. That path alias lives in `tsconfig.root.json`, not in
  `tsconfig.base.json`; `packages/*` extends the latter, so a straight move must
  also wire `@senars/util`.

**Steps for the separate PR**:
1. Add `@mlc-ai/web-llm` to `pnpm-workspace.yaml` catalog (0.2.89 is already in
   the local pnpm store, so no network fetch) and to `packages/ui-webllm/package.json`.
2. Create `packages/ui-webllm/` (`package.json`, `tsconfig.json`, `src/webllm.ts`)
   with `tsconfig.json` extending `tsconfig.root.json` to resolve `@senars/util`.
3. Move `ui/src/webllm.ts`; drop `./webllm` from `ui/package.json`.
4. Add `@senars/ui-webllm` to the root `package.json` (for the contract test),
   then `pnpm install`.
5. Update `tests/contracts/ui-webllm/stream-parity.test.ts` (`vi.mock` and
   `import`) to `@senars/ui-webllm`.
6. Verify `pnpm test:contracts` stays green and `pnpm check` is untouched.

This is deliberately not folded into this PR: it adds a dependency and a new
package, and `ui:typecheck` already has pre-existing failures unrelated to it.

---

## 📋 Additional Completed Work (Beyond Original Scope)

| Item | Status | Details |
|------|--------|---------|
| Main package exports | ✅ Done | Exports governance, metrics, tools/adapters, events, decision, kernel/terms/codec, lm/system-one/manifold, log/replay, log/store, schemas/cognitive-events, otel |
| ToolSet type exports | ✅ Done | Exported `ToolSet` from `tools/adapters/index.ts` |
| Type exports for observe | ✅ Done | Fixed `ScenarioProfile`, `SCENARIO_PROFILES`, `ScenarioSpec`, `ScenarioResult`, `ScenarioRunnerDeps`, `ShadowWorktreeManager` exports |
| tsconfig consolidation | ✅ Done | Observe uses `rootDir: ..` with full paths from root tsconfig |
| Internal type exports | ✅ Done | Exported `ModelRuleExecutionEntry`, `SerializedNARState` from their modules |

---

## 📊 Effort Estimate

| Phase | Files | LOC   | Risk   | Est. Time | Status |
| ----- | ----- | ----- | ------ | --------- | ------ |
| 1     | 6     | ~50   | Low    | 30 min    | ✅ Done |
| 2     | ~50   | ~2000 | Medium | 1-2 hr    | ✅ Done |
| 3     | 4     | ~80   | Low    | 30 min    | ✅ Done |
| 4     | 3     | ~10   | Low    | 15 min    | ✅ Done |
| 5     | ~5    | ~200  | Medium | 1 hr      | ⏸️ Deferred |
| Additional | ~30 | ~500 | Medium | 2-3 hr | ✅ Done |

**Total**: ~6 commits, ~5-6 hours. All reversible. No test logic changes.

---

## 🧭 Commit Sequence (actual)

```
31b85c1a  todo14: consolidate tsconfig.bin.json into root typecheck
a7ad19bf  todo14: fix TS2883 errors in observe build (explicit tool return types)
ad6e7926  todo14: complete all deferred work - observe build, all exports, typecheck fixes
6f9585f3  todo14: unblock pnpm check + add pack:nars script
70c2af9a  chore(docs): formatting fixes in NETENTION_endgame_clean.md
660bb570  chore(ci): whitespace/quote style fixes in workflow files
23dacb64  chore: commit pre-existing changes (docs, configs, autonomy, etc.)
70b188c3  docs: add TODO14.md with remaining work (typecheck, lint, publishing)
```

---

## ✅ Definition of Done

- [x] `pnpm typecheck` → exit 0
- [x] `pnpm lint` → exit 0
- [x] `pnpm exports:audit` → ✓ ok
- [x] `pnpm exports:audit --strict` → ✓ ok
- [x] `pnpm test` → 90+ passed
- [x] `pnpm check` → green (typecheck + lint + exports:audit + test:unit)
- [x] `pnpm pack:nars` → produces 3 tarballs
- [x] `@senars/observe` builds with `tsdown` → produces dist/ output