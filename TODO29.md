# TODO29.md — Production Hardening & Remaining Work (Post-TODO28)

**Goal:** Address all remaining limitations from TODO28, achieve production-ready distributed build, and organize ongoing maintenance work.

**Context:** TODO28 v2.0 complete (2026-12-18). Core server/client functional with tsx runtime. Three blockers remain for production deployment.

---

## Status Update (2026-12-18)

### ✅ WORKING (Development)
- **All tests pass**: 1264 unit, 56 integration, 9 contract
- **Core packages build**: `@senars/contract`, `@senars/client`, `@senars/server` + 27 dependencies
- **Development server** (tsx): All endpoints verified (health, ready, metrics, OpenAPI, tenant CRUD, persistence)
- **Client SDK**: save/load, chat, admin, persistence APIs functional

### ⚠️ BLOCKED (Production Build)
| Blocker | Status | Root Cause |
|---------|--------|------------|
| **B1: Built server fails** | ❌ | `@senars/util` multi-entry build creates subpath files that resolve `@senars/errors` via pnpm symlinks to source (not dist). Node.js can't execute TypeScript source. |
| **B2: Full workspace build** | ⚠️ Partial | 28/79 core packages built. Cycles in turbo config prevent `pnpm turbo build`. |
| **B3: OpenAPI client gen** | ❌ | `openapi-typescript@7.x` incompatible with TS 7.x. |

### 🔧 Root Cause Analysis (B1)
```
@senars/server (alwaysBundle: ['@senars/*']) 
  → bundles @senars/util (multi-entry, 321 files)
    → each subpath file imports @senars/errors
      → pnpm symlink: packages/util/node_modules/@senars/errors → ../../../errors (SOURCE)
      → Node.js tries to execute TypeScript source → ERR_UNSUPPORTED_TYPESCRIPT_SYNTAX
```

**Fix requires**: Either (a) build all packages with `pnpm pack`/`pnpm deploy` to create production node_modules pointing to dist, or (b) use Docker multi-stage build that installs from source.

---

## 0. Critical Blockers (Must Fix for Production)

| # | Blocker | Impact | Effort | Approach |
|---|---------|--------|--------|----------|
| B1 | **Built server fails** | Cannot run `node packages/server/dist/index.mjs` | 1 day | Docker multi-stage build OR `pnpm deploy` |
| B2 | **Full workspace build** | Cannot publish to npm / deploy Docker | 2 days | Fix turbo cycles + automate package configs |
| B3 | **OpenAPI client gen blocked** | No generated TS client for consumers | 0.5 days | Switch to `orval` or downgrade TS for gen |

---

## 1. Blocker B1: Fix Built Server Output

### Root Cause
`@senars/util` built as multi-entry (321 files). Each subpath file has `import ... from '@senars/errors'`. At runtime, Node.js resolves `@senars/errors` via pnpm workspace symlink to SOURCE directory (not dist), causing TypeScript syntax error.

### Verified Workarounds
| Approach | Works? | Notes |
|----------|--------|-------|
| `tsx` dev runtime | ✅ | TypeScript executed directly |
| Docker multi-stage build | 🔄 TBD | Build from source in clean environment |
| `pnpm deploy --prod` | 🔄 TBD | Creates production node_modules with dist |
| Single-entry @senars/util | ⚠️ | Requires changing all subpath imports |

### Recommended: Docker Multi-Stage Build
```dockerfile
# Build stage
FROM node:22-alpine AS builder
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm run --filter @senars/server build
# ... build all deps in order

# Runtime stage  
FROM node:22-alpine
WORKDIR /app
COPY --from=builder /app/packages/server/dist ./dist
COPY --from=builder /app/packages/*/dist ./node_modules/@senars/
# ... copy all workspace dist outputs
CMD ["node", "dist/index.mjs", "--config", "server.yaml"]
```

---

## 2. Blocker B2: Full Workspace Build & Publish

### Progress (2026-12-18)
- ✅ 28 core packages built with `scripts/build-core.ts`
- ✅ Package configs fixed: `main`, `types`, `exports`, `build` script, `tsdown.config.ts`
- ❌ Turbo cycles prevent `pnpm turbo build`

### Turbo Cycle Fix Needed
```json
// turbo.json - remove cycles
"tasks": {
  "build": { "dependsOn": [] }  // Remove "^build" to break cycles
}
```

### Remaining Packages to Build (51)
```
@senars/admit, @senars/autonomy, @senars/capability, @senars/cli, @senars/codec,
@senars/commands, @senars/cooperation, @senars/decision, @senars/drives,
@senars/eval, @senars/facade, @senars/faculties, @senars/feedback, @senars/game,
@senars/governance, @senars/imagination, @senars/io, @senars/lenses,
@senars/log, @senars/lm, @senars/loop, @senars/mcp, @senars/metta,
@senars/mining, @senars/motor, @senars/nl, @senars/oracles, @senars/ports,
@senars/profiles, @senars/proposal, @senars/query, @senars/reason,
@senars/reflex, @senars/resources, @senars/rl, @senars/rlfp, @senars/rules,
@senars/schemas, @senars/self, @senars/state, @senars/stream, @senars/surface,
@senars/task, @senars/verification, @senars/vite-config, @senars/worlds,
@senars/ui-components, @senars/ui-webllm, @senars/cortex, @senars/federation,
@senars/replay, @senars/tenant, @senars/persistence, @senars/mcp
```

---

## 3. Blocker B3: OpenAPI Client Generation

### Workaround: Use `orval`
```bash
pnpm add -D orval
# Create orval.config.ts
pnpm orval
```

---

## 4. Remaining TODO28 Items

| Item | Status | Next Action |
|------|--------|-------------|
| Tenant isolation (all routes) | ⚠️ Partial | Add `tenant:{id}:` prefix to all 18 capability routes |
| `@senars/agent` build (zod locale) | ⚠️ Mitigated | `dts: false` works |
| Full repo typecheck | ⚠️ ~200 errors | Fix core first; defer test/ui |
| Large file splitting | 📋 Deferred | `core.ts` (1458), `capability-manifest-core.ts` (1530) |
| Duplicate code cleanup | 📋 Deferred | 39 clones, 821 lines (jscpd) |
| TODO triage | 📋 Deferred | 869 TODO/FIXME/XXX |

---

## 5. Proposed Milestones

### Week 1: Unblock Production Build
| Day | Task |
|-----|------|
| 1 | Create Dockerfile with multi-stage build |
| 2 | Test Docker build locally |
| 3 | Fix turbo cycles, automate remaining package builds |
| 4 | Implement orval for OpenAPI client gen |
| 5 | Verify Docker image runs correctly |

### Week 2: Hardening
| Day | Task |
|-----|------|
| 1-2 | Complete tenant isolation for all 18 capability routes |
| 3 | Fix core package typecheck errors |
| 4 | Security: API key rotation, request limits, CORS |
| 5 | Observability: health deps, metrics cardinality |

### Week 3: Polish & Release
| Day | Task |
|-----|------|
| 1 | CLI polish: `senars serve`, config discovery |
| 2 | Benchmark automation + baseline |
| 3 | Documentation: API reference, deployment guide |
| 4 | Release candidate: tag, publish to ghcr.io |
| 5 | TODO triage + large file splitting |

---

## 6. Quick Reference

### Current Working Commands (Development)
```bash
# Development (tsx runtime - WORKS)
node --experimental-vm-modules node_modules/.pnpm/tsx@4.23.16/node_modules/tsx/dist/cli.mjs --tsconfig tsconfig.root.json packages/server/src/index.ts --config server.yaml

# Testing
pnpm test:unit      # 1264 pass
pnpm test:integration  # 56 pass
pnpm test:contracts    # 9 pass

# Core packages (WORK)
pnpm run --filter @senars/contract build
pnpm run --filter @senars/client build  
pnpm run --filter @senars/server build
```

### Broken Commands (Production)
```bash
# Built server runtime (BLOCKED by B1)
node packages/server/dist/index.mjs --config server.yaml

# Full workspace build (BLOCKED by B2)
pnpm turbo build

# OpenAPI client gen (BLOCKED by B3)
pnpm openapi:generate
```

---

## 7. Session Startup Checklist

```bash
# 1. Verify current state
cd /home/me/senars12
pnpm test:unit 2>&1 | tail -5

# 2. Create Dockerfile for production build
# 3. Test Docker build
# 4. Proceed with remaining items
```