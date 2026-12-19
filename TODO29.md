# TODO29.md — Code Quality + IDE Webapp + Production Hardening

**Goal:** Consolidate deferred work, solidify existing functionality, and build the IDE webapp (local-first, not SaaS).

**Context:** TODO28 complete — 3 tracks + infrastructure done. Server runs, client works, tests pass. Remaining: 209 TS errors, 2 lint errors, code quality debt, and the IDE webapp.

---

## 1. Code Quality (Must Fix — Blocks Confidence)

| # | Area | Scope | Effort | Priority |
|---|------|-------|--------|----------|
| **Q1** | **TypeScript strict mode** | 209 errors across 12 packages (68 in `server`, 15 `terms`, 14 `errors`, 13 `client`, 8 `contract`, 3 `oracles`/`nar`/`memory`, 2 `log`/`agent`, 1 `bin`) | 3-5 days | **P0** |
| **Q2** | **Lint clean** | 2 errors (`server/src/index.ts` node: protocol, `economy.ts` implicit any) | 30 min | **P0** |
| **Q3** | **Duplicate code** | 39 clones, 821 lines (`worlds/src/game-transitions.ts`, `worlds/src/pack.ts`, others) | 2 days | **P1** |
| **Q4** | **Large file splitting** | >500 lines: `scripts/capability-manifest-core.ts` (1530), `packages/nar/src/core.ts` (1458), `packages/server/src/index.ts` (1400+), `packages/economy/src/*.ts` | 2 days | **P1** |
| **Q5** | **TODO/FIXME triage** | 869 comments — categorize: fix / delete / promote to issue | 1 day | **P2** |
| **Q6** | **Test coverage** | 35% overall — target <50% uncovered in core packages | 2 days | **P2** |
| **Q7** | **Import boundary enforcement** | `pnpm import:boundary` — ensure no circular / layer violations | 1 day | **P1** |

**Q1 Breakdown (Top 5 packages):**
```
server      68  — route handlers, middleware, tenant integration
terms       15  — term serialization, type narrowing
errors      14  — error hierarchy, serialization
client      13  — transport types, WebSocket events
contract    8   — route definitions, Zod schemas
```

---

## 2. Production Hardening (Must Fix — Blocks Deploy)

| # | Task | Why | Effort |
|---|------|-----|--------|
| **H1** | **Production build works** | `node dist/index.mjs` exits immediately — pnpm workspace symlinks point to source, not dist. Need `pnpm deploy` or Docker multi-stage. | 1 day |
| **H2** | **Config schema validation** | Server accepts env vars but no schema validation on startup. Add Zod schema for `ServerConfig`. | 0.5 day |
| **H3** | **Graceful degradation** | If capability fails to load, server continues but no health signal. Add capability health to `/ready`. | 0.5 day |
| **H4** | **Request tracing** | OTel middleware exists but no request-ID propagation to logs. Add correlation IDs. | 0.5 day |
| **H5** | **Rate limit persistence** | In-memory only — resets on restart. Add Redis-backed or file-backed option. | 1 day |
| **H6** | **MCP stdio transport** | Only HTTP MCP works. Add stdio for Claude Desktop / IDE integration. | 1 day |
| **H7** | **OpenAPI spec completeness** | 45 routes defined but many return `z.unknown()`. Add response schemas for all capability routes. | 1 day |

---

## 3. IDE Webapp — "Senars Studio" (Local-First)

**Vision:** Local Electron/React app connecting to `npx @senars/server` — visualize cognitive state, debug NAR cycles, inspect beliefs/goals/skills, replay traces, edit configs.

### 3.1 Architecture
```
┌─────────────────────────────────────────────────────────────┐
│  Senars Studio (Electron + React + Vite)                    │
│  ├── Main: spawns @senars/server child process              │
│  ├── Renderer: React + WebSocket to server                  │
│  └── Preload: typed IPC bridge (contract types)             │
└─────────────────────────────────────────────────────────────┘
                              │
                    WebSocket + REST
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  @senars/server (existing, unchanged)                       │
│  ├── REST: /v1/*                                            │
│  ├── WS:  /v1/ws (cognitive events, chat)                   │
│  └── MCP: /mcp (tool inspection)                            │
└─────────────────────────────────────────────────────────────┘
```

### 3.2 Phased Plan

| Phase | Features | Effort |
|-------|----------|--------|
| **I1: Foundation** | Electron + Vite + React + TS setup, `@senars/client` integration, server spawn/management, WebSocket connection + reconnection | 3 days |
| **I2: Cognitive Dashboard** | Real-time belief/goal/contradiction/drive/tool event stream, NAR cycle visualizer (input → inference → output), concept graph (force-directed), attention/focus bags | 5 days |
| **I3: Debugging Tools** | Trace replay (step through `/v1/replay`), checkpoint browser (load/save state), economy scheduler view (VOI, tasks), kernel budget/admission | 4 days |
| **I4: Configuration & Authoring** | Config editor (Zod-validated, from `/v1/openapi`), schema induction UI, capability registry browser, dialogue capture/retrospect | 3 days |
| **I5: Polish** | Dark/light theme, keyboard shortcuts, export/import sessions, plugin API for custom views | 2 days |

**Total: ~17 days (3.5 weeks)**

### 3.3 Tech Stack
- **Electron 30+** (security, context isolation)
- **React 18 + TypeScript 7** (strict)
- **Vite** (HWS, fast builds)
- **@senars/client** (typed API)
- **Zustand** (state)
- **React Flow / Cytoscape** (graphs)
- **Monaco Editor** (config editing)
- **Tailwind CSS** (styling)

### 3.4 Reuse Existing UI Assets
- `/ui/src/client/` — React components, graph viz, spacegraph
- `/ui/spacegraphjs7/` — fractal workspace, force-directed layouts
- `/ui/src/server/` — existing Electron main process (if any)

---

## 4. Essential Functionality Gaps (Solidify Core)

| # | Gap | Impact | Fix |
|---|-----|--------|-----|
| **F1** | **No integration test suite** | Can't verify server+client together in CI | Add `tests/integration/server-client.test.ts` with real server |
| **F2** | **WebSocket reconnection** | Client `TransportManager` has auto-failover but no WS-specific backoff | Add exponential backoff + jitter |
| **F3** | **Streaming chat parity** | REST `/v1/chat` returns mock; WS chat streams but no tool-call loop | Implement full tool-call → result → continue loop |
| **F4** | **Tenant isolation audit** | `tenant:{id}:` prefix added but not verified end-to-end | Add test: 2 tenants, verify no cross-leak |
| **F5** | **Persistence migration** | Version field exists but no migration logic | Add `StateMigrator` with versioned upgrader |
| **F6** | **Capability health endpoints** | `/ready` doesn't check capability init status | Each capability exports `healthCheck()` |
| **F7** | **API versioning** | No version in routes — breaking changes impossible | Add `/v1/` prefix (done), plan `/v2/` strategy |

---

## 5. Prioritized Execution Order

### Week 1: Code Quality + Production Hardening (P0/P1)
```
Day 1-2: Q1 (TS errors) — start with server, contract, client (core packages)
Day 3:   Q2 (lint), Q3 (duplicates), Q4 (large files)
Day 4:   H1 (prod build), H2 (config validation), H3 (capability health)
Day 5:   H4 (request tracing), H7 (OpenAPI completeness)
```

### Week 2: Production Hardening + Functionality Gaps
```
Day 1-2: H5 (rate limit persistence), H6 (MCP stdio)
Day 3-4: F1 (integration tests), F2 (WS reconnection), F3 (streaming chat)
Day 5:   F4 (tenant isolation audit), F5 (persistence migration), F6 (capability health)
```

### Week 3-5: IDE Webapp (Phases I1-I3)
```
Week 3:  I1 (Foundation) + I2 start (Cognitive Dashboard)
Week 4:  I2 complete + I3 (Debugging Tools)
Week 5:  I4 (Configuration), I5 (Polish)
```

### Week 6: Hardening + Release
```
- Soak test (24h)
- Docker multi-arch build
- Electron app packaging (nsis/dmg/appimage)
- Documentation + README
```

---

## 6. Non-Goals (Explicit)

- ❌ Capability Marketplace (registry service)
- ❌ Federation auto-sync policies
- ❌ Hosted SaaS / multi-tenant hosting
- ❌ Visual IDE as a service
- ❌ New reasoning algorithms
- ❌ Backwards compatibility (no users)

---

## 7. Key Files to Modify

| Area | Files |
|------|-------|
| TS Errors | `packages/server/src/**`, `packages/contract/src/**`, `packages/client/src/**`, `packages/terms/src/**`, `packages/errors/src/**` |
| Duplicates | `packages/worlds/src/game-transitions.ts`, `packages/worlds/src/pack.ts` |
| Large Files | `scripts/capability-manifest-core.ts`, `packages/nar/src/core.ts`, `packages/server/src/index.ts` |
| Production Build | `package.json` (add `deploy` script), `Dockerfile` (multi-stage) |
| IDE Webapp | New: `studio/` (Electron app), reuse `/ui/src/client/**`, `/ui/spacegraphjs7/**` |

---

## 8. Success Criteria

| Metric | Target |
|--------|--------|
| `pnpm tsc --noEmit` | 0 errors |
| `pnpm lint` | 0 errors |
| `pnpm test` | 100% pass |
| Production server | `node dist/index.mjs` runs 24h+ |
| IDE Webapp | Launches, connects to local server, shows live cognitive events |
| Docker image | `<500MB`, multi-arch, starts in <10s |

---

## 9. Quick Start (After TODO29)

```bash
# 1. Code quality
pnpm tsc --noEmit && pnpm lint && pnpm test

# 2. Production build
pnpm deploy --prod /tmp/senars-prod && node /tmp/senars-prod/packages/server/dist/index.mjs

# 3. IDE Webapp (dev)
cd studio && pnpm dev  # spawns server + Electron

# 4. Deploy
docker buildx build --platform linux/amd64,linux/arm64 -t ghcr.io/senars/server .
docker run -p 3000:3000 ghcr.io/senars/server

# 5. Studio release
cd studio && pnpm build:electron  # .dmg / .exe / .AppImage
```