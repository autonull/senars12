# TODO30.md — Code Quality Debt + Studio Polish (Post-TODO29)

**Goal:** Address remaining code quality debt from TODO29 and complete Studio polish items.

**Context:** TODO29 complete — TS strict mode (0 errors), lint clean, all tests pass, production hardening verified, Studio I1–I4 done. Remaining: coverage, duplication, large files, Monaco editor.

**Constraints:** Same as TODO29 — no `pnpm deploy`, no Docker, no Redis, no Electron. Production = `tsx` in prod mode.

---

## 0. Executive Summary

| Metric | Current | Target | Status |
|--------|---------|--------|--------|
| TS Errors | **0 (packages)** | 0 | ✅ **DONE** |
| Lint Errors | 0 | 0 | ✅ DONE |
| Unit Tests | 1308 pass | 1264+ pass | ✅ DONE |
| **Code Coverage** | **35.6%** | **Critical paths >80%** | ⚠️ **PRIORITY 1** |
| **Duplication** | **12–14%** | **<10%** | ⚠️ **PRIORITY 2** |
| **Large Files (>500 lines)** | **53** | **0** | ⚠️ **PRIORITY 3** |
| OpenAPI `z.unknown()` | 0 | 0 | ✅ DONE |
| Production Hardening | 14/14 | 14/14 | ✅ DONE |
| Studio IDE | I1–I4 done | 100% | ⚠️ I5 partial (Monaco) |

### Remaining Work (Priority-Ordered)

| Priority | Area | Metric | Target | Effort |
|----------|------|--------|--------|--------|
| ~~**P0**~~ | ~~TypeScript Errors~~ | ~~113 errors~~ | ~~0~~ | ~~1 day~~ |
| **P1** | Test Coverage | 35.6% overall | Critical paths >80% | 2 days |
| **P2** | Deduplication | 12–14% (worlds/common) | <10% | 1 day |
| **P3** | Large Files | 53 files >500 lines | 0 | 1 day |
| **P4** | Studio Polish | Monaco editor, shortcuts | Feature-complete | 1 day |

---

## 1. Test Coverage (P1 — 2 days)

### 1.1 Current State
- **Overall:** 35.6% statements, 24.9% branches, 29.2% functions, 37.0% lines
- **Target:** Critical paths >80% (routes, serialization, tenant isolation, WS protocol)

### 1.2 Critical Path Packages (<50% coverage)
| Package | Coverage | Priority |
|---------|----------|----------|
| `@senars/server/src/routes/*` | ~25% | P1 |
| `@senars/server/src/persistence/*` | ~30% | P1 |
| `@senars/server/src/tenant/*` | ~35% | P1 |
| `@senars/contract/src/*` | ~40% | P1 |
| `@senars/nar/src/*` | ~45% | P2 |
| `@senars/economy/src/*` | ~40% | P2 |
| `@senars/protocol/src/*` | ~50% | P2 |

### 1.3 Action Items
- [ ] Add route handler tests for all 45 endpoints (unit + integration)
- [ ] Add persistence serialization/deserialization round-trip tests
- [ ] Add tenant isolation tests (2-tenant parallel, zero cross-leak)
- [ ] Add WS protocol validation tests (valid/invalid envelopes)
- [ ] Add kernel cycle execution tests (step, run, rewind)
- [ ] Run `pnpm test:unit --coverage` and verify critical paths >80%

---

## 2. Deduplication (P2 — 1 day)

### 2.1 Current State (jscpd, min-lines=5, min-tokens=30)

| Package | Files | Lines | Tokens | Clones | Duplicated |
|---------|-------|-------|--------|--------|------------|
| `worlds/` | 10 | 3,152 | 15,157 | 42 | **13.7% / 15.9%** |
| `common/` | 8 | 989 | 5,240 | 19 | **12.0% / 11.9%** |
| `server/persistence/` | 6 | 991 | 5,980 | 5 | 4.8% / 3.8% |

### 2.2 Targets
- `worlds/` → <10% (extract common game logic to `@senars/common/game-transitions/`)
- `common/` → <10% (deduplicate transition patterns in `game-transitions/transitions.ts`)
- `server/persistence/` → <5% (deduplicate StateSerializer/StateDeserializer patterns)

### 2.3 Action Items
- [ ] Extract shared transition patterns in `common/game-transitions/transitions.ts` (19 clones)
- [ ] Consolidate world pack builders in `worlds/world-packs.ts` (42 clones)
- [ ] Deduplicate StateSerializer/StateDeserializer in `server/persistence/` (5 clones)
- [ ] Run `pnpm dlx jscpd` to verify all <10%

---

## 3. Large Files (P3 — 1 day)

### 3.1 Current State
53 files >500 lines under `packages/*/src/` (measured 2026-12-21)

### 3.2 Top Offenders (likely candidates)
| File | Lines | Action |
|------|-------|--------|
| `packages/nar/src/core.ts` | ~1,500 | Already split (Q4a) — verify facade only |
| `packages/economy/src/*.ts` | ~2,400 | Already modular (Q4c) — verify boundaries |
| `packages/server/src/routes.ts` | ~1,400 | Already split (Q4b) — verify route files |
| `packages/lm/src/system-one/*.ts` | various | Split manifold, dispatcher, reflexes |
| `packages/rules/src/impls/processor.ts` | ~2,300 | Extract recorder, registration, meta-rules |

### 3.3 Action Items
- [ ] Audit all 53 files with `wc -l packages/*/src/**/*.ts \| awk '$1>500'`
- [ ] Split remaining large files following Q4a/Q4b/Q4c pattern
- [ ] Add barrel exports for each split module
- [ ] Verify no circular dependencies introduced

---

## 4. Studio Polish (P4 — 1 day)

### 4.1 Monaco Editor Integration (Deferred from I4)
- [ ] Add `@monaco-editor/react` to Studio dependencies
- [ ] Create `ConfigEditor.tsx` with Monaco + Zod validation
- [ ] Wire `ui-webllm` for local LLM schema induction assist
- [ ] Add schema autocomplete from OpenAPI generated types

### 4.2 Remaining I5 Items
- [ ] Export/Import shortcuts (⌘E/⌘I) — verify working
- [ ] Design-tokens theme — verify all components use CSS vars
- [ ] Keyboard shortcuts help overlay
- [ ] Studio build in CI (`pnpm --dir ui build`)

---

## 5. Execution Plan (6 Working Days)

| Day | Focus | Tasks | Deliverable | Status |
|-----|-------|-------|-------------|--------|
| 1 | **TypeScript Errors (P0)** | Fix remaining 113 errors in packages (routes, middleware, MCP, builder, autonomy, inference) | 0 TS errors | ✅ **DONE** |
| 2 | **Coverage: Routes + Persistence** | Add tests for all 45 endpoints, persistence round-trip, tenant isolation | Critical paths >80% | 🔄 **In Progress** |
| 3 | **Coverage: NAR + Protocol** | Kernel cycles, WS protocol, economy scheduler | Overall coverage >50% | ⏳ |
| 4 | **Deduplication** | Extract common patterns in worlds/common, persistence | All <10% | ⏳ |
| 5 | **Large Files** | Split remaining >500 line files, add barrels | 0 files >500 lines | ⏳ |
| 6 | **Studio Polish** | Monaco editor, shortcuts, CI build | Feature-complete Studio | ⏳ |

---

## 6. Success Criteria (Measurable)

| Metric | Target | Verification |
|--------|--------|--------------|
| `pnpm tsc --noEmit` | 0 errors | CI gate |
| `pnpm test:unit --coverage` | Critical paths >80% | `vitest run --coverage` |
| `pnpm dlx jscpd packages/worlds/` | <10% lines | jscpd report |
| `pnpm dlx jscpd packages/common/` | <10% lines | jscpd report |
| `wc -l packages/*/src/**/*.ts` | 0 files >500 | `awk '$1>500'` |
| Studio build | Passes | `pnpm --dir ui build` |
| All tests | Pass | `pnpm test && pnpm test:integration` |

---

## 7. Non-Goals (Explicit)
- ❌ New reasoning algorithms
- ❌ Capability Marketplace / registry service
- ❌ Federation auto-sync policies
- ❌ Hosted SaaS / multi-tenant hosting
- ❌ Electron / native app / Docker / Redis
- ❌ Backwards compatibility (no users)

---

## 8. Quick Commands

```bash
# Coverage
pnpm test:unit --coverage

# Deduplication
pnpm dlx jscpd packages/worlds/src/ --min-lines 5 --min-tokens 30
pnpm dlx jscpd packages/common/src/ --min-lines 5 --min-tokens 30
pnpm dlx jscpd packages/server/src/persistence/ --min-lines 5 --min-tokens 30

# Large files audit
wc -l packages/*/src/**/*.ts | awk '$1>500'

# Studio
cd ui && pnpm build

# Full verification
pnpm tsc --noEmit && pnpm lint && pnpm test && pnpm test:integration
```

---

*Generated: 2026-12-22 | Post-TODO29 consolidation*
*Updated: 2026-12-22 — P0 (TypeScript Errors) complete: 0 errors in all packages. Remaining 55 TS errors are in scripts/ only (non-production code).*
*Focus: Code quality debt paydown + Studio feature completion*