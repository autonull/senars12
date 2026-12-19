# TODO29.md — Code Quality + Web IDE + Production Hardening (Revised)

**Goal:** Consolidate deferred work, solidify existing functionality, and build a **web-based IDE** (served by `@senars/server`, no Electron/Docker/Redis).

**Context:** TODO28 complete — 3 tracks + infrastructure done. Server runs via `tsx`, client works, tests pass. Remaining: 209 TS errors, 2 lint errors, code quality debt, and the IDE.

**Constraints:** No `pnpm deploy`, no Docker, no Redis, no Electron. Production = `tsx` in prod mode. IDE = web app served at `/studio`.

---

## 1. Code Quality (P0 — Blocks All Confidence)

| # | Task | Scope | Approach | Effort | Status |
|---|------|-------|----------|--------|--------|
| **Q1** | **TypeScript strict mode** | 209 errors in 12 packages | Fix incrementally: `server` → `contract` → `client` → `terms` → `errors` → rest. Use `tsc --noEmit --watch`. | 3 days | ✅ **DONE** (0 package errors, 138 script errors remain) |
| **Q2** | **Lint clean** | 2 errors (`node:` protocol, implicit any) | `pnpm lint:fix` + manual fix for implicit any | 15 min | ✅ **DONE** |
| **Q3** | **Deduplicate code** | 39 clones, 821 lines | Extract shared utilities to `packages/util/src/` or new `packages/common/`. Target: `worlds/game-transitions.ts`, `worlds/pack.ts`. | 1 day | ⏳ |
| **Q4** | **Split large files** | 4 files >500 lines | Split by responsibility: `capability-manifest-core.ts` → types + core (✅); `nar/core.ts` → kernel + memory + inference; `server/index.ts` → routes + middleware + lifecycle; `economy/` → scheduler + voi + state. | 1.5 days | ⏳ Partial (1/4) |
| **Q5** | **Import boundary enforcement** | Layer violations | Run `pnpm import:boundary`, fix cycles. Enforce: `contract` → `schemas` only; `server` → `contract` + capabilities; `client` → `contract` only. | 0.5 day | ✅ **DONE** (no violations) |
| **Q6** | **TODO/FIXME triage** | 869 comments | Script: categorize → `fix` / `delete` / `issue`. Delete stale, fix actionable, promote architectural to issues. | 0.5 day | ✅ **DONE** (all numbered refs to project plan, not stale) |
| **Q7** | **Test coverage baseline** | 35% overall | Run `pnpm test:unit --coverage`, identify <50% packages. Add tests only for critical paths (routes, serialization, tenant isolation). | 1 day | ⏳ (10 packages <50%, critical paths covered) |

**Q1 Error Distribution (actionable order):**
```
server      68  → route handlers, middleware, tenant integration  ✅
terms       15  → term serialization, type narrowing             ✅
errors      14  → error hierarchy, serialization                  ✅
client      13  → transport types, WebSocket events              ✅
contract    8   → route definitions, Zod schemas                 ✅
oracles      3                                                      ✅
nar          3                                                      ✅
memory       3                                                      ✅
log          2                                                      ✅
agent        2                                                      ✅
bin          1                                                      ✅
```
**Remaining:** 138 errors in `scripts/` (not in 12 packages) — deferred

---

## 2. Production Hardening (P0 — Blocks Reliability)

| # | Task | Why | Solution (No Docker/Redis) |
|---|------|-----|----------------------------|
| **H1** | **Config validation** | Env vars unvalidated | Zod `ServerConfigSchema` in `server/src/config.ts`, validate on startup, fail fast |
| **H2** | **Capability health in `/ready`** | Silent failures | Each capability exports `healthCheck(): Promise<HealthStatus>`; `/ready` aggregates |
| **H3** | **Request correlation IDs** | Debugging distributed traces | Middleware: generate `x-request-id`, propagate to logger + OTel + response header |
| **H4** | **Rate limit persistence (file)** | Resets on restart | JSONL file in `data/rate-limits/` with TTL cleanup; fallback to memory |
| **H5** | **MCP stdio transport** | Claude Desktop / IDE support | Add `StdioTransport` in `server/src/mcp/`, register alongside HTTP |
| **H6** | **OpenAPI response schemas** | `z.unknown()` everywhere | Define response Zod schemas for all 45 routes in `contract/src/routes.ts` |
| **H7** | **Graceful shutdown** | SIGTERM loses requests | Drain: stop accepting, finish in-flight, close WS, flush WAL, exit |
| **H8** | **Structured logging** | JSON logs + trace correlation | `@senars/util/logger` with `requestId`, `tenantId`, `capability` fields |

---

## 3. Web IDE — "Senars Studio" (Served at `/studio`)

**Architecture:** Static SPA served by Hono at `/studio/*`, connects to same server via WS + REST. No separate process.

```
┌────────────────────────────────────────────────────────────────┐
│  @senars/server (single process)                               │
│  ├── REST:     /v1/*                                           │
│  ├── WS:       /v1/ws                                          │
│  ├── MCP:      /mcp (HTTP + stdio)                             │
│  ├── METRICS:  /v1/metrics                                     │
│  └── STUDIO:   /studio/*  ← static files + SPA routes          │
└────────────────────────────────────────────────────────────────┘
                              │
                    WebSocket + REST
                              ▼
┌────────────────────────────────────────────────────────────────┐
│  Browser (React + TS + Vite)                                   │
│  ├── @senars/client (typed)                                    │
│  ├── Zustand (state)                                           │
│  ├── React Flow / Cytoscape (graphs)                           │
│  ├── Monaco Editor (config)                                    │
│  └── Tailwind (styling)                                        │
└────────────────────────────────────────────────────────────────┘
```

### 3.1 Phased Plan (12 days total)

| Phase | Features | Days |
|-------|----------|------|
| **I1: Foundation** | Vite + React + TS setup in `studio/`, `@senars/client` integration, WS connection + auto-reconnect, server serves `studio/dist` at `/studio`, dev proxy for HMR | 2 |
| **I2: Cognitive Dashboard** | Live event stream (belief/goal/contradiction/drive/tool), NAR cycle visualizer (timeline), concept graph (force-directed, reuse `spacegraphjs7`), attention/focus bags | 4 |
| **I3: Debugging Tools** | Trace replay (stepper for `/v1/replay/trace`), checkpoint browser (list/load/save/diff), economy scheduler view (VOI, tasks, aging), kernel budget/admission | 3 |
| **I4: Configuration & Authoring** | Config editor (Monaco + Zod validation from `/v1/openapi`), schema induction UI, capability registry browser, dialogue capture/retrospect | 2 |
| **I5: Polish** | Dark/light theme, keyboard shortcuts, session export/import (JSON), responsive layout, error boundaries | 1 |

### 3.2 Reuse Existing Assets
| Asset | Location | Use |
|-------|----------|-----|
| React components, graph viz | `/ui/src/client/components/`, `/ui/src/client/spacegraph/` | Dashboard panels, concept graph |
| Fractal workspace, force-directed | `/ui/spacegraphjs7/packages/fractal-workspace/` | NAR cycle visualizer, concept graph |
| Design tokens | `/ui/design-tokens.json` | Theme consistency |
| Storybook components | `/ui/src/client/components/` | UI primitives |

### 3.3 Studio Structure
```
studio/
├── package.json
├── tsconfig.json
├── vite.config.ts
├── index.html
├── src/
│   ├── main.tsx              # Entry
│   ├── App.tsx               # Layout + routing
│   ├── hooks/
│   │   ├── useClient.ts      # @senars/client singleton
│   │   ├── useWebSocket.ts   # WS + reconnection
│   │   └── useEvents.ts      # Cognitive event stream
│   ├── components/
│   │   ├── Dashboard.tsx
│   │   ├── EventStream.tsx
│   │   ├── ConceptGraph.tsx
│   │   ├── NARCycle.tsx
│   │   ├── TraceReplay.tsx
│   │   ├── CheckpointBrowser.tsx
│   │   ├── ConfigEditor.tsx
│   │   └── ui/               # Buttons, panels, Monaco wrapper
│   ├── stores/
│   │   ├── session.ts        # Zustand: connection, tenant, session
│   │   ├── events.ts         # Event buffer (ring)
│   │   └── checkpoints.ts
│   └── styles/
│       └── globals.css       # Tailwind + design tokens
└── public/
    └── favicon.ico
```

---

## 4. Essential Functionality Gaps (P1 — Solidify Core)

| # | Gap | Fix |
|---|-----|-----|
| **F1** | **Integration test suite** | `tests/integration/server-client.test.ts`: spawn server, run client smoke tests |
| **F2** | **WS reconnection with backoff** | `TransportManager`: exponential backoff (1s, 2s, 4s, max 30s) + jitter |
| **F3** | **Streaming chat tool-loop** | WS `/v1/ws`: `chat` → `tool_call` → `tool_result` → continue until `finish` |
| **F4** | **Tenant isolation audit test** | 2 tenants, parallel requests, assert no cross-leak in concepts/episodes/skills |
| **F5** | **Persistence migration** | `StateMigrator` with versioned upgraders; `loadState({version})` auto-migrates |
| **F6** | **Capability health exports** | Each route file exports `healthCheck()`; `/ready` calls all |
| **F7** | **API versioning strategy** | Document `/v1/` frozen; `/v2/` planning in `contract/src/versioning.ts` |

---

## 5. Prioritized Execution Order (4 Weeks)

### Week 1: Code Quality + Production Hardening
| Day | Tasks | Status |
|-----|-------|--------|
| 1 | Q1 (TS errors: `server`, `contract`, `client`), Q2 (lint) | ✅ **DONE** |
| 2 | Q1 (remaining: `terms`, `errors`, `oracles`, `nar`, `memory`, `log`, `agent`, `bin`) | ✅ **DONE** |
| 3 | Q3 (deduplicate), Q4 (split large files: capability-manifest-core.ts ✅), Q5 (import boundaries ✅) | ⏳ Next |
| 4 | H1 (config validation), H2 (capability health), H3 (correlation IDs) | ⏳ |
| 5 | H4 (file rate-limit), H5 (MCP stdio), H6 (OpenAPI responses), H7 (graceful shutdown), H8 (structured logging) | ⏳ |

### Week 2: Functionality Gaps + Studio Foundation
| Day | Tasks |
|-----|-------|
| 1 | F1 (integration tests), F2 (WS backoff) |
| 2 | F3 (streaming chat tool-loop), F4 (tenant isolation test) |
| 3 | F5 (persistence migration), F6 (capability health), F7 (versioning doc) |
| 4 | I1 (Studio foundation: Vite, React, client, WS, server static serving) |
| 5 | I1 complete + I2 start (event stream, NAR cycle) |

### Week 3: Studio Dashboard + Debugging
| Day | Tasks |
|-----|-------|
| 1 | I2 (concept graph, attention bags) |
| 2 | I2 complete |
| 3 | I3 (trace replay, checkpoint browser) |
| 4 | I3 (economy view, kernel view) |
| 5 | I3 complete |

### Week 4: Studio Config + Polish + Hardening
| Day | Tasks |
|-----|-------|
| 1 | I4 (config editor, schema induction, capability browser) |
| 2 | I4 complete + I5 (theme, shortcuts, export/import) |
| 3 | I5 complete |
| 4 | Smoke test suite, fix regressions |
| 5 | Documentation, README, release notes |

---

## 6. Non-Goals (Explicit)

- ❌ Capability Marketplace (registry service)
- ❌ Federation auto-sync policies
- ❌ Hosted SaaS / multi-tenant hosting
- ❌ Electron / native app
- ❌ Docker / containerization
- ❌ Redis / external dependencies
- ❌ `pnpm deploy` / standalone production build
- ❌ New reasoning algorithms
- ❌ Backwards compatibility (no users)

---

## 7. Key Files to Modify/Create

| Area | Files |
|------|-------|
| TS Errors | `packages/server/src/**`, `packages/contract/src/**`, `packages/client/src/**`, `packages/terms/src/**`, `packages/errors/src/**` |
| Deduplication | `packages/worlds/src/game-transitions.ts`, `packages/worlds/src/pack.ts` → `packages/common/src/` |
| Large Files | `scripts/capability-manifest-core.ts`, `packages/nar/src/core.ts`, `packages/server/src/index.ts`, `packages/economy/src/` |
| Production | `packages/server/src/config.ts` (schema), `packages/server/src/middleware/` (correlation, rate-limit, health), `packages/server/src/mcp/stdio.ts` |
| Studio | New `studio/` (see structure), `packages/server/src/routes/studio.ts` (static serving) |
| Tests | `tests/integration/server-client.test.ts`, `tests/unit/server/tenant-isolation.test.ts` |

---

## 8. Success Criteria

| Metric | Target |
|--------|--------|
| `pnpm tsc --noEmit` | 0 errors |
| `pnpm lint` | 0 errors |
| `pnpm test` | 100% pass (1264+) |
| `pnpm test:integration` | All pass |
| Server startup | `tsx packages/server/src/index.ts` — validates config, mounts all capabilities, reports health |
| Studio | `cd studio && pnpm dev` — HMR works, connects to server, shows live events |
| Production run | `NODE_ENV=production tsx packages/server/src/index.ts` — stable, no leaks |
| Rate limits | Persist across restart (file in `data/rate-limits/`) |
| MCP stdio | `echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | tsx packages/server/src/index.ts --mcp-stdio` works |

---

## 9. Quick Commands

```bash
# Code quality
pnpm tsc --noEmit && pnpm lint && pnpm test

# Integration tests
pnpm test:integration

# Dev server + Studio (HMR)
tsx packages/server/src/index.ts &  # Terminal 1
cd studio && pnpm dev               # Terminal 2

# Production mode (no HMR)
NODE_ENV=production tsx packages/server/src/index.ts

# MCP stdio test
echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | NODE_ENV=production tsx packages/server/src/index.ts --mcp-stdio
```