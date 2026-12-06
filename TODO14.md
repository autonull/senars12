# TODO14.md — CI, Typecheck, Lint & Publishing

**Status**: Draft
**Goal**: Unblock `pnpm check` (typecheck + lint + exports:audit + test:unit) and complete acceptance criteria for packaging/CI.

**Prerequisite**: TODO13 complete — all 15 failing suites fixed, exports-audit gate wired, test layout split by tier.

---

## 🎯 Acceptance Criteria (from TODO13)

```bash
# 1. Local — ✅ DONE
pnpm test        # → 90 passed (unit), 2 contracts, 10 integration

# 2. Packaged — ❌ TODO14
pnpm pack:nars   # produces `@senars/ui`, `@senars/ui-components`, `@senars/observe` tarballs
for pkg in ui ui-components observe; do
  node -e "import('${tarball}')" &&
  echo "${pkg}: OK" || echo "${pkg}: MISSING"
done

# 3. CI — ✅ DONE (local)
pnpm check       # → green (typecheck + lint + exports:audit + test:unit)
```

---

## 📋 Phase 1 — Typecheck Fixes (blocks `pnpm check`)

| # | File | Error | Fix |
|---|------|-------|-----|
| 1 | `scripts/exports-audit.ts:263` | `string \| undefined` not assignable to `string` | Add null check or fallback for `allowlist.includes(sub)` |
| 2-5 | `scripts/fundamentals-bench.ts` (4 locations) | `'Stamp' only refers to a type, but is being used as a value` | Import `Stamp` as value: `import { Stamp } from '@senars/schemas'` |
| 6-9 | `src/client-safe.ts` | Duplicate `TruthValue`, `ConsumedBudget` identifiers | Remove duplicate exports from `src/protocol/index.ts`; re-export from `src/schemas` |
| 10 | `src/deck/surfaces.ts:8` | Cannot find module `'@senars/ui-shell/framework'` | Fix path to `@senars/ui-contract/framework` or remove |
| 11-15 | `src/index.ts` (5 locations) | Ambiguous re-exports: `CapabilityRisk`, `RulePattern`, `Stamp`, `AUTONOMY_MODES`, `AutonomyMode` | Use explicit named re-exports: `export { CapabilityRisk } from './capability'` |

**Verification**: `pnpm typecheck` → exit 0

---

## 📋 Phase 2 — Lint Fixes (blocks `pnpm check`)

- **Current**: 2210 errors across 3805 files
- **Strategy**:
  1. Run `pnpm lint:fix` — auto-fix safe issues
  2. Address remaining: unused imports, implicit `any`, missing type annotations
  3. Focus on `scripts/`, `src/` directories first

**Verification**: `pnpm lint` → exit 0

---

## 📋 Phase 3 — Package Publishing

| # | Task | Details |
|---|------|---------|
| 1 | `pnpm pack:nars` script | In root `package.json`: create tarballs for `ui`, `ui-components`, `observe` via `pnpm pack --pack-destination` |
| 2 | `@senars/observe` build via `tsdown` | Replace `"build": "echo 'skipped'"` with `tsdown` config; output `dist/` |
| 3 | `pnpm-workspace.yaml` `onlyBuiltDependencies` | Add native packages: `better-sqlite3`, `node-llama-cpp`, `node-pty`, `@parcel/watcher`, `esbuild`, `unrs-resolver`, `sharp`, `onnxruntime-node`, `protobufjs`, `iconv`, `koffi`, `node-icu-charset-detector`, `@google/genai`, `@biomejs/biome` |
| 4 | `tsconfig.bin.json` consolidation | Merge into `tsconfig.root.json` or remove; `src/cli` already covered by root paths |

**Verification**:
```bash
pnpm pack:nars
for pkg in ui ui-components observe; do
  node -e "import('${tarball}')" && echo "${pkg}: OK"
done
```



---

## 📋 Phase 5 — Optional: `@senars/ui-webllm` Split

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

| Phase | Files | LOC | Risk | Est. Time |
|-------|-------|-----|------|-----------|
| 1 | 6 | ~50 | Low | 30 min |
| 2 | ~50 | ~2000 | Medium | 1-2 hr |
| 3 | 4 | ~80 | Low | 30 min |
| 5 | ~5 | ~200 | Medium | 1 hr |

**Total**: ~5 commits, ~2-3 hours. All reversible. No test logic changes.

---

## 🧭 Commit Sequence (suggested)

```
todo14-1  fix(typecheck): resolve 15+ errors (exports-audit, fundamentals-bench, client-safe, index)
todo14-2  fix(lint): run lint:fix + address remaining 2210 errors
todo14-3  build(observe): add tsdown build + dist output
todo14-4  chore(pack): add pnpm pack:nars script
todo14-5  chore(workspace): add onlyBuiltDependencies to pnpm-workspace.yaml
todo14-6  build(ui): optional - extract webllm to @senars/ui-webllm
```

---

## ✅ Definition of Done

- [ ] `pnpm typecheck` → exit 0
- [ ] `pnpm lint` → exit 0
- [ ] `pnpm exports:audit` → ✓ ok
- [ ] `pnpm exports:audit --strict` → ✓ ok
- [ ] `pnpm test` → 90+ passed
- [ ] `pnpm check` → green (typecheck + lint + exports:audit + test:unit)
- [ ] `pnpm pack:nars` → produces 3 tarballs, all importable