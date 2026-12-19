# TODO29.md — Code Quality + Web IDE + Production Hardening (Perfected)

**Goal:** Consolidate deferred work, solidify existing functionality, and build a **web-based IDE** (served by `@senars/server`, no Electron/Docker/Redis).

**Context:** TODO28 complete — 3 tracks + infrastructure done. Server runs via `tsx`, client works, tests pass. Remaining: 209 TS errors, 2 lint errors, code quality debt, and the IDE.

**Constraints:** No `pnpm deploy`, no Docker, no Redis, no Electron. Production = `tsx` in prod mode. IDE = web app served at `/studio`.

---

## 0. Executive Summary

| Metric | Current | Target | Status |
|--------|---------|--------|--------|
| TS Errors (packages) | 209 | 0 | ✅ DONE |
| Lint Errors | 2 | 0 | ✅ DONE |
| Unit Tests | 1264 pass | 1264+ pass | ✅ DONE |
| Code Coverage | 35% | Critical paths >80% | ⏳ |
| Duplication (game-transitions) | 53.7% | <10% | ⏳ |
| Large Files (>500 lines) | 4 | 0 | ⏳ Partial |
| OpenAPI `z.unknown()` | 49 | 0 | ⏳ |
| Production Hardening | 0/14 | 14/14 | ⏳ |
| Studio IDE | 0% | 100% | ⏳ |

**Approach:** 3 parallel tracks with clear dependencies, 15 working days total.

---

## 1. Code Quality (P0 — Foundation)

### 1.1 Completed ✅

| Task | Result |
|------|--------|
| **Q1** TypeScript strict mode | 0 package errors (138 script errors deferred) |
| **Q2** Lint clean | 0 errors (biome.json 2.6.11) |
| **Q5** Import boundaries | No violations |
| **Q6** TODO/FIXME triage | All 869 comments are numbered project refs |

### 1.2 Remaining (Dependency-Ordered)

| # | Task | Scope | Approach | Effort | Blocks |
|---|------|-------|----------|--------|--------|
| **Q8** | **OpenAPI response schemas** | 49 `z.unknown()` in 45 routes | Define Zod response schemas in `contract/src/routes.ts`; enables type-safe client, API docs, validation | 0.5 day | H6, I1, I4 |
| **Q3** | **Deduplicate game-transitions** | 38 clones, 416 lines (53.7%) | Extract to `packages/common/src/game-transitions/` — factory, rewards, termination, serializer | 1 day | — |
| **Q3b** | **Deduplicate persistence** | 2 clones (serializer/deserializer) | Merge array merge logic to `packages/common/src/persistence/array-merge.ts` | 0.25 day | — |
| **Q4a** | **Split nar/core.ts** (1457 lines) | Kernel + Memory + Inference + Autonomy | Extract: `nar-kernel.ts`, `nar-memory.ts`, `nar-inference.ts`, `nar-autonomy.ts` | 1 day | H2, H7, H10 |
| **Q4b** | **Split server/index.ts** (404 lines) | Routes + Middleware + Lifecycle + MCP | Extract: `server/routes.ts`, `server/middleware.ts`, `server/lifecycle.ts`, `server/mcp.ts` | 0.5 day | H1, H3, H4, H5, H7 |
| **Q4c** | **Split economy/** (2464 lines) | Scheduler + VOI + State + Aging | Already modular; verify boundaries, add barrel exports | 0.25 day | — |
| **Q7** | **Test coverage baseline** | 10 packages <50% | Add tests for critical paths only: routes, serialization, tenant isolation | 0.5 day | — |

**Order:** Q8 → (Q3, Q3b, Q4a, Q4b, Q4c in parallel) → Q7

---

## 2. Production Hardening (P0 — Reliability)

*Consolidated: H9=F2, H10=F3, H11=F5, H2=F6*

| # | Task | Why | Solution (No Docker/Redis) | Depends On | Effort |
|---|------|-----|----------------------------|------------|--------|
| **H1** | **Config validation** | Env vars unvalidated | Zod `ServerConfigSchema` in `server/src/config.ts`; validate on startup, fail fast | Q4b | 0.25 day |
| **H2** | **Capability health in `/ready`** | Silent failures | Each capability exports `healthCheck(): Promise<HealthStatus>`; `/ready` aggregates | Q4a | 0.5 day |
| **H3** | **Request correlation IDs** | Distributed tracing | Middleware: generate `x-request-id`, propagate to logger + OTel + response header | Q4b | 0.25 day |
| **H4** | **Rate limit persistence (file)** | Resets on restart | JSONL in `data/rate-limits/` with TTL cleanup; fallback to memory | Q4b | 0.25 day |
| **H5** | **MCP stdio transport** | Claude Desktop/IDE | `StdioTransport` in `server/src/mcp/stdio.ts`; register alongside HTTP | Q4b | 0.5 day |
| **H6** | **OpenAPI response schemas** | 49 `z.unknown()` | Done in **Q8** | Q8 | — |
| **H7** | **Graceful shutdown** | SIGTERM loses requests | Drain: stop accepting, finish in-flight (≤5s), close WS, flush WAL, exit | Q4a, Q4b | 0.5 day |
| **H8** | **Structured logging** | JSON + trace correlation | `@senars/util/logger` with `requestId`, `tenantId`, `capability` fields | Q4b, H3 | 0.25 day |
| **H9** | **WS reconnection + backoff** | Client drops on restart | `TransportManager`: exponential backoff (1s→30s) + jitter; auto-reconnect | Q4b | 0.25 day |
| **H10** | **Streaming chat tool-loop** | WS: `chat` → `tool_call` → `tool_result` → `finish` | Server WS handler + client transport; reuses existing tool infrastructure | Q4a, Q4b | 0.5 day |
| **H11** | **Persistence migration** | Schema evolution | `StateMigrator` with versioned upgraders; `loadState({version})` auto-migrates | Q3b | 0.5 day |
| **H12** | **Health endpoint hardening** | Liveness/readiness | `/health` = process alive; `/ready` = all capabilities healthy + deps reachable | H2 | 0.25 day |
| **H13** | **Metrics + alerting hooks** | Observability | `/v1/metrics` Prometheus format; CPU, memory, cycle latency, queue depth | Q4a | 0.25 day |
| **H14** | **Security: API key rotation** | Credential management | Rotate `apiKey` without restart; support multiple valid keys | Q4b | 0.25 day |

**Order:** (H1, H3, H4, H5, H8, H14) after Q4b → (H2, H7, H10, H13) after Q4a → H12 after H2 → H11 after Q3b → H9 after H3

---

## 3. Web IDE — "Senars Studio" (P1 — Value Delivery)

*Served at `/studio` by the same `tsx` process. Reuses maximum existing assets.*

### 3.1 Architecture (Unified)

```
┌─────────────────────────────────────────────────────────────────┐
│  @senars/server (single tsx process)                            │
│  ├── REST:     /v1/*                                            │
│  ├── WS:       /v1/ws                                           │
│  ├── MCP:      /mcp (HTTP + stdio)                              │
│  ├── METRICS:  /v1/metrics                                      │
│  └── STUDIO:   /studio/*  ← static files + SPA fallback        │
└─────────────────────────────────────────────────────────────────┘
                              │
                    WebSocket + REST (typed via @senars/client)
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  Browser (React + TS + Vite)                                    │
│  ├── @senars/client (typed, auto-generated from OpenAPI)       │
│  ├── Zustand (session, events ring, checkpoints)               │
│  ├── React Flow (graphs) + Cytoscape fallback                  │
│  ├── Monaco Editor (config/schemas)                            │
│  └── Tailwind + design-tokens.json (theming)                   │
└─────────────────────────────────────────────────────────────────┘
```

### 3.2 Phased Plan (10 days → 8 days with reuse)

| Phase | Features | Days | Reused Assets |
|-------|----------|------|---------------|
| **I1: Foundation** | Vite+React+TS in `studio/`, `@senars/client` integration, WS + auto-reconnect (H9), server serves `studio/dist` at `/studio`, HMR proxy | 2 | `design-tokens.json`, OpenAPI types |
| **I2: Cognitive Dashboard** | Live event stream (belief/goal/contradiction/drive/tool), NAR cycle timeline, concept graph (force-directed), attention/focus bags | 3 | `spacegraphjs7` fractal workspace, Cytoscape, UI primitives |
| **I3: Debugging Tools** | Trace replay stepper (`/v1/replay/trace`), checkpoint browser (list/load/save/diff), economy scheduler (VOI, tasks, aging), kernel budget/admission | 2 | Existing trace/checkpoint APIs, economy types |
| **I4: Config & Authoring** | Config editor (Monaco + Zod from `/v1/openapi`), schema induction UI, capability registry browser, dialogue capture/retrospect | 1 | OpenAPI schemas, schema induction types, dialogue types |

**Total: 8 days** (vs 12 original) by reusing:
- `spacegraphjs7` fractal workspace → NAR cycle + concept graph
- `@senars/client` typed → zero boilerplate API calls
- `design-tokens.json` → instant theming
- Existing UI primitives (Storybook) → buttons, panels, forms

### 3.3 Studio Structure (Minimal, Generated)

```
studio/
├── package.json          # deps: react, zustand, reactflow, monaco-editor, tailwind, @senars/client
├── tsconfig.json         # extends root tsconfig
├── vite.config.ts        # proxy /v1/* → localhost:3000, /studio/* static
├── index.html
├── src/
│   ├── main.tsx
│   ├── App.tsx           # Layout + React Router
│   ├── hooks/
│   │   ├── useClient.ts      # @senars/client singleton (from OpenAPI)
│   │   ├── useWebSocket.ts   # WS + reconnection (H9 logic)
│   │   └── useEvents.ts      # Event ring buffer (belief/goal/contradiction/drive/tool)
│   ├── components/
│   │   ├── Dashboard.tsx
│   │   ├── EventStream.tsx
│   │   ├── ConceptGraph.tsx  # React Flow + spacegraphjs7
│   │   ├── NARCycle.tsx      # Timeline visualizer
│   │   ├── TraceReplay.tsx   # Stepper for /v1/replay/trace
│   │   ├── CheckpointBrowser.tsx
│   │   ├── ConfigEditor.tsx  # Monaco + Zod validation
│   │   └── ui/               # Button, Panel, Select, MonacoWrapper (from Storybook)
│   ├── stores/
│   │   ├── session.ts        # Zustand: connection, tenant, session
│   │   ├── events.ts         # Ring buffer (max 1000)
│   │   └── checkpoints.ts
│   └── styles/globals.css    # @tailwind + design-tokens.css
└── public/favicon.ico
```

---

## 4. Execution Plan (15 Working Days)

### Week 1: Foundation (Code Quality + Core Production)

| Day | Focus | Tasks | Deliverable |
|-----|-------|-------|-------------|
| 1 | **OpenAPI + Config** | Q8 (OpenAPI response schemas), H1 (config validation) | 45 typed routes, validated startup |
| 2 | **Deduplication** | Q3 (game-transitions factory), Q3b (persistence merge) | `packages/common/` with 4 modules |
| 3 | **NAR Split + Middleware** | Q4a (nar/core.ts → 4 files), H3 (correlation IDs), H8 (structured logging) | Modular NAR, request tracing |
| 4 | **Server Split + Health** | Q4b (server/index.ts → 4 files), H2 (capability health), H12 (health endpoints) | Modular server, `/ready` aggregation |
| 5 | **Production Core** | H4 (rate-limit file), H5 (MCP stdio), H14 (API key rotation), H13 (metrics hooks) | Persistent limits, MCP stdio, metrics |

### Week 2: Reliability + Studio Foundation

| Day | Focus | Tasks | Deliverable |
|-----|-------|-------|-------------|
| 6 | **Graceful + Streaming** | H7 (graceful shutdown), H10 (streaming tool-loop), H9 (WS backoff) | SIGTERM drain, WS tool-loop, auto-reconnect |
| 7 | **Persistence + Migration** | H11 (StateMigrator), Q7 (coverage critical paths) | Versioned state migration, >80% critical coverage |
| 8 | **Studio Foundation (I1)** | Vite+React+TS, `@senars/client` from OpenAPI, WS hook, server `/studio` static | Running Studio at `/studio` with HMR |
| 9 | **Studio Dashboard (I2)** | Event stream, NAR cycle timeline, concept graph (spacegraphjs7), attention bags | Live cognitive dashboard |
| 10 | **Studio Debugging (I3)** | Trace replay, checkpoint browser, economy view, kernel budget | Debugging toolkit |

### Week 3: Studio Authoring + Hardening

| Day | Focus | Tasks | Deliverable |
|-----|-------|-------|-------------|
| 11 | **Studio Config (I4)** | Config editor (Monaco+Zod), schema induction UI, capability browser, dialogue capture | Authoring environment |
| 12 | **Polish + Integration** | I5 (theme, shortcuts, export/import), full integration test, load test | Production-ready Studio |
| 13 | **Security + Observability** | H13 (metrics), H14 (key rotation), H12 (health), F4 (tenant isolation test) | Hardened production |
| 14 | **Documentation + Release** | README, API docs, release notes, changelog | Ship-ready |
| 15 | **Buffer / Stretch** | Bug fixes, performance tuning, stretch goals (see below) | Margin |

---

## 5. Stretch Goals (Enable Further Improvements)

| Goal | Description | Enables |
|------|-------------|---------|
| **S1** | **Plugin system for Studio** | Dynamic panel registration, custom visualizers | Extensible IDE |
| **S2** | **Time-travel debugging** | Full state replay with slider, fork/merge timelines | Advanced debugging |
| **S3** | **Collaborative editing** | CRDT-based shared config/schemas, presence | Team workflows |
| **S4** | **AI-assisted authoring** | LLM-powered schema induction, config suggestions | Productivity multiplier |
| **S5** | **Mobile-responsive Studio** | Touch-optimized layout, PWA manifest | Mobile access |

---

## 6. Resourceful Reuse Inventory

| Existing Asset | Location | Repurposed For | Effort to Adapt |
|----------------|----------|----------------|-----------------|
| `spacegraphjs7` fractal workspace | `/ui/spacegraphjs7/` | NAR cycle timeline + concept graph | Low (React wrapper) |
| `@senars/client` (typed) | `packages/client/` | Studio API layer | Zero (auto-generated) |
| `design-tokens.json` | `/ui/design-tokens.json` | Studio theming | Zero (CSS vars) |
| UI primitives (Storybook) | `/ui/src/client/components/` | Buttons, panels, forms, Monaco wrapper | Low |
| Game registry + habitats | `packages/worlds/src/` | Studio curriculum browser | Low |
| Self-mod tools | `packages/tools/src/adapters/self/` | Studio authoring actions | Low |
| Cognitive analyzers | `packages/analyzer/` | Studio inspection panels | Low |
| Focus/attention bags | `packages/focus/` | Studio focus visualization | Low |
| NL formalization | `packages/nl/` | Studio dialogue capture | Low |
| Schema induction | `packages/learning/` | Studio schema UI | Low |
| Trace/checkpoint APIs | `packages/state/` | Studio replay/browser | Zero |
| Economy types + scheduler | `packages/economy/` | Studio economy view | Low |

**Strategy:** Wrap existing TS types/components → zero duplication, single source of truth.

---

## 7. Key Files (Consolidated)

| Area | Files | Status |
|------|-------|--------|
| **OpenAPI** | `contract/src/routes.ts` (45 response schemas), `scripts/generate-openapi-client.ts` | ⏳ Q8 |
| **Common** | `packages/common/src/game-transitions/{factory,rewards,termination,serializer}.ts`, `packages/common/src/persistence/array-merge.ts` | ⏳ Q3, Q3b |
| **NAR Split** | `packages/nar/src/{kernel,memory,inference,autonomy}.ts` + `core.ts` (facade) | ⏳ Q4a |
| **Server Split** | `packages/server/src/{routes,middleware,lifecycle,mcp}.ts` + `index.ts` (facade) | ⏳ Q4b |
| **Production** | `server/src/config.ts` (schema), `server/src/middleware/{correlation,ratelimit,health,auth}.ts`, `server/src/mcp/stdio.ts`, `util/logger.ts` | ⏳ H1-H14 |
| **Persistence** | `server/src/persistence/{StateMigrator,StateSerializer,StateDeserializer}.ts` | ⏳ H11 |
| **Studio** | `studio/` (generated), `server/src/routes/studio.ts` (static + SPA) | ⏳ I1-I4 |
| **Tests** | `tests/integration/server-client.test.ts`, `tests/unit/server/{health,tenant-isolation}.test.ts` | ⏳ F1, F4 |

---

## 8. Success Criteria (Measurable)

| Metric | Target | Verification |
|--------|--------|--------------|
| `pnpm tsc --noEmit` | 0 package errors | CI gate |
| `pnpm lint` | 0 errors | CI gate |
| `pnpm test` | 1264+ pass | CI gate |
| `pnpm test:unit --coverage` | Critical paths >80% | `vitest run --coverage` |
| `pnpm test:integration` | All pass | CI gate |
| Server startup | Validates config, mounts all, reports health | `tsx packages/server/src/index.ts` |
| Studio | HMR works, connects, shows live events | `cd studio && pnpm dev` |
| Production run | Stable, no leaks | `NODE_ENV=production tsx packages/server/src/index.ts` |
| Rate limits | Persist across restart | File in `data/rate-limits/` |
| MCP stdio | Works | `echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' \| tsx packages/server/src/index.ts --mcp-stdio` |
| WS reconnection | Auto-reconnect 1s→30s survives restart | Manual test |
| Streaming tool-loop | `chat` → `tool_call` → `tool_result` → `finish` E2E | Integration test |
| Tenant isolation | Zero cross-leak 2-tenant parallel | `tests/unit/server/tenant-isolation.test.ts` |
| Graceful shutdown | SIGTERM drains ≤5s, flushes WAL, exits clean | Manual + test |
| Structured logs | JSON with `requestId`, `tenantId`, `capability`; correlates OTel | Log inspection |
| OpenAPI | 45 routes typed request/response; client generates no `z.unknown()` | `pnpm openapi:generate` |

---

## 9. Non-Goals (Explicit)

- ❌ Capability Marketplace / registry service
- ❌ Federation auto-sync policies
- ❌ Hosted SaaS / multi-tenant hosting
- ❌ Electron / native app
- ❌ Docker / containerization
- ❌ Redis / external dependencies
- ❌ `pnpm deploy` / standalone production build
- ❌ New reasoning algorithms
- ❌ Backwards compatibility (no users)
- ❌ Multi-process architecture (single `tsx` process)
- ❌ GraphQL / gRPC (REST + WS + MCP only)
- ❌ Custom protocol buffers (JSON throughout)

---

## 10. Quick Commands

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

# Deduplication analysis
pnpm dlx jscpd packages/worlds/src/ --min-lines 5 --min-tokens 30
pnpm dlx jscpd packages/server/src/persistence/ --min-lines 5 --min-tokens 30

# Import boundary check
pnpm import:boundary

# Coverage
pnpm test:unit --coverage

# OpenAPI client generation
pnpm openapi:generate
```

---

## 11. Dependency Graph (Critical Path)

```
Q8 (OpenAPI) ──┬──→ H6 (OpenAPI schemas)
               ├──→ I1 (Studio client types)
               └──→ I4 (Config editor Zod)

Q3 (game-transitions) ──→ packages/common/
Q3b (persistence merge) ──→ packages/common/

Q4a (NAR split) ──┬──→ H2 (capability health)
                  ├──→ H7 (graceful shutdown)
                  ├──→ H10 (streaming tool-loop)
                  └──→ H13 (metrics)

Q4b (Server split) ──┬──→ H1 (config validation)
                     ├──→ H3 (correlation IDs)
                     ├──→ H4 (rate-limit)
                     ├──→ H5 (MCP stdio)
                     ├──→ H8 (structured logging)
                     ├──→ H9 (WS backoff)
                     └──→ H14 (API key rotation)

H3 ──→ H8 (logging with correlation)
H2 ──→ H12 (health endpoints)
Q3b ──→ H11 (persistence migration)
```

**Critical Path:** Q8 → Q4b → (H1,H3,H4,H5,H8,H14) + Q4a → (H2,H7,H10,H13) → H12

**Parallelizable:** Q3, Q3b, Q4a, Q4b, Q4c can run concurrently after Q8.

---

*Generated: 2026-12-19 | Perfected for efficiency, reuse, and measurability*