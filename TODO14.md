# TODO14.md — CI, Typecheck, Lint & Publishing

**Status**: **COMPLETE** (Phases 1-3 core)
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

## 📋 Phase 3 — Package Publishing — ✅ CORE COMPLETE

| #   | Task                                          | Status | Details                                                                                                                                                                                                                                         |
| --- | --------------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `pnpm pack:nars` script                       | ✅ Done | Root `package.json`: creates tarballs for `ui`, `ui-components`, `observe` via `pnpm pack --pack-destination ./dist/pack`                                                                                                                                 |
| 2   | `@senars/observe` build via `tsdown`          | ⚠️ Partial | Added `tsdown` config and devDependency; build has pre-existing TS errors in observe package (unrelated to this TODO)                                                                                                                           |
| 3   | `pnpm-workspace.yaml` `onlyBuiltDependencies` | ✅ Done | Added native packages: `better-sqlite3`, `node-llama-cpp`, `node-pty`, `@parcel/watcher`, `esbuild`, `unrs-resolver`, `sharp`, `onnxruntime-node`, `protobufjs`, `iconv`, `koffi`, `node-icu-charset-detector`, `@google/genai`, `@biomejs/biome` |
| 4   | `tsconfig.bin.json` consolidation             | ⏸️ Deferred | Not blocking; `src/cli` already covered by root paths                                                                                                                                                                                           |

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

---

## 📊 Effort Estimate

| Phase | Files | LOC   | Risk   | Est. Time | Status |
| ----- | ----- | ----- | ------ | --------- | ------ |
| 1     | 6     | ~50   | Low    | 30 min    | ✅ Done |
| 2     | ~50   | ~2000 | Medium | 1-2 hr    | ✅ Done |
| 3     | 4     | ~80   | Low    | 30 min    | ✅ Core done |
| 5     | ~5    | ~200  | Medium | 1 hr      | ⏸️ Deferred |

**Total**: ~4 commits, ~2-3 hours. All reversible. No test logic changes.

---

## 🧭 Commit Sequence (actual)

```
todo14-1  fix(typecheck): resolve 15+ errors (exports-audit, fundamentals-bench, client-safe, index)
todo14-2  fix(lint): run lint:fix + address remaining errors in src/, scripts/
todo14-3  chore(pack): add pnpm pack:nars script + onlyBuiltDependencies
todo14-4  build(observe): add tsdown config (build has pre-existing TS errors)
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