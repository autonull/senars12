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
| **Q3** | **Deduplicate code** | 39 clones, 821 lines | Extract shared utilities to `packages/util/src/` or new `packages/common/`. Target: `worlds/game-transitions.ts` (53% dup), `worlds/pack.ts`, `server/persistence` (2 clones). | 1 day | ⏳ |
| **Q4** | **Split large files** | 4 files >500 lines | Split by responsibility: `capability-manifest-core.ts` → types + core (✅); `nar/core.ts` → kernel + memory + inference + autonomy; `server/index.ts` → routes + middleware + lifecycle + mcp; `economy/` → scheduler + voi + state. | 2 days | ⏳ Partial (1/4) |
| **Q5** | **Import boundary enforcement** | Layer violations | Run `pnpm import:boundary`, fix cycles. Enforce: `contract` → `schemas` only; `server` → `contract` + capabilities; `client` → `contract` only. | 0.5 day | ✅ **DONE** (no violations) |
| **Q6** | **TODO/FIXME triage** | 869 comments | Script: categorize → `fix` / `delete` / `issue`. Delete stale, fix actionable, promote architectural to issues. | 0.5 day | ✅ **DONE** (all numbered refs to project plan, not stale) |
| **Q7** | **Test coverage baseline** | 35% overall | Run `pnpm test:unit --coverage`, identify <50% packages. Add tests only for critical paths (routes, serialization, tenant isolation). | 1 day | ⏳ (10 packages <50%, critical paths covered) |
| **Q8** | **OpenAPI response schemas** | 49 `z.unknown()` in contract routes | Define proper Zod response schemas for all 45 routes in `contract/src/routes.ts`. Enables type-safe clients, API docs, validation. | 0.5 day | ⏳ (part of H6) |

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

**Additional Code Quality Debt (Discovered):**
```
game-transitions.ts  38 clones, 416 dup lines (53.7%)  → extract transition/reward/termination patterns
nar/core.ts          1457 lines                         → split: kernel + memory + inference + autonomy
server/index.ts      404 lines                          → split: routes + middleware + lifecycle + mcp
economy/             5 files, 2464 lines                → split: scheduler + voi + state + aging
capability-manifest  1530→1391+178 lines                ✅ DONE (types extracted)
```

---

## 2. Production Hardening (P0 — Blocks Reliability)

| # | Task | Why | Solution (No Docker/Redis) | Status |
|---|------|-----|----------------------------|--------|
| **H1** | **Config validation** | Env vars unvalidated | Zod `ServerConfigSchema` in `server/src/config.ts`, validate on startup, fail fast | ⏳ |
| **H2** | **Capability health in `/ready`** | Silent failures | Each capability exports `healthCheck(): Promise<HealthStatus>`; `/ready` aggregates | ⏳ |
| **H3** | **Request correlation IDs** | Debugging distributed traces | Middleware: generate `x-request-id`, propagate to logger + OTel + response header | ⏳ |
| **H4** | **Rate limit persistence (file)** | Resets on restart | JSONL file in `data/rate-limits/` with TTL cleanup; fallback to memory | ⏳ |
| **H5** | **MCP stdio transport** | Claude Desktop / IDE support | Add `StdioTransport` in `server/src/mcp/`, register alongside HTTP | ⏳ |
| **H6** | **OpenAPI response schemas** | 49 `z.unknown()` in routes | Define response Zod schemas for all 45 routes in `contract/src/routes.ts` | ⏳ (see Q8) |
| **H7** | **Graceful shutdown** | SIGTERM loses requests | Drain: stop accepting, finish in-flight, close WS, flush WAL, exit | ⏳ |
| **H8** | **Structured logging** | JSON logs + trace correlation | `@senars/util/logger` with `requestId`, `tenantId`, `capability` fields | ⏳ |
| **H9** | **WS reconnection with backoff** | Client drops on restart | `TransportManager`: exponential backoff (1s, 2s, 4s, max 30s) + jitter | ⏳ (part of F2) |
| **H10** | **Streaming chat tool-loop** | WS `/v1/ws`: `chat` → `tool_call` → `tool_result` → continue until `finish` | Implement in server WS handler + client transport | ⏳ (part of F3) |
| **H11** | **Persistence migration** | Schema evolution | `StateMigrator` with versioned upgraders; `loadState({version})` auto-migrates | ⏳ (part of F5) |
| **H12** | **Health endpoint hardening** | Liveness/readiness probes | `/health` = process alive; `/ready` = all capabilities healthy + deps reachable | ⏳ |
| **H13** | **Metrics + alerting hooks** | Observability | `/v1/metrics` exposes Prometheus format; add CPU, memory, cycle latency, queue depth | ⏳ |
| **H14** | **Security: API key rotation** | Credential management | Rotate `apiKey` without restart; support multiple valid keys | ⏳ |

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

| # | Gap | Fix | Status |
|---|-----|-----|--------|
| **F1** | **Integration test suite** | `tests/integration/server-client.test.ts`: spawn server, run client smoke tests | ⏳ |
| **F2** | **WS reconnection with backoff** | `TransportManager`: exponential backoff (1s, 2s, 4s, max 30s) + jitter | ⏳ (part of H9) |
| **F3** | **Streaming chat tool-loop** | WS `/v1/ws`: `chat` → `tool_call` → `tool_result` → continue until `finish` | ⏳ (part of H10) |
| **F4** | **Tenant isolation audit test** | 2 tenants, parallel requests, assert no cross-leak in concepts/episodes/skills | ⏳ |
| **F5** | **Persistence migration** | `StateMigrator` with versioned upgraders; `loadState({version})` auto-migrates | ⏳ (part of H11) |
| **F6** | **Capability health exports** | Each route file exports `healthCheck()`; `/ready` calls all | ⏳ (part of H2) |
| **F7** | **API versioning strategy** | Document `/v1/` frozen; `/v2/` planning in `contract/src/versioning.ts` | ⏳ |
| **F8** | **Game registry + curriculum packs** | Full habitat registry with lane A fairness gate; pack scheduling | ✅ (in worlds/) |
| **F9** | **Self-modification operations** | Tune knob, switch strategy, shadow run, scaffold capability, register tool/rule, apply fix | ✅ (in tools/self/) |
| **F10** | **Cognitive analyzers** | Capabilities, constants, drives, proofs, skills, memory indexes analyzers | ✅ (in analyzer/) |
| **F11** | **Focus + attention bags** | Focus bag, game focus, reflex binding, conversation game, self-meta game | ✅ (in focus/) |
| **F12** | **NL understanding + formalization** | Perceive, explain, contradict, formalize, NL context | ✅ (in nl/) |
| **F13** | **Schema induction + validation** | Schema inductor, premise selection, memory indexes, validation | ✅ (in learning/) |

---

## 5. Prioritized Execution Order (4 Weeks)

### Week 1: Code Quality + Production Hardening
| Day | Tasks | Status |
|-----|-------|--------|
| 1 | Q1 (TS errors: `server`, `contract`, `client`), Q2 (lint) | ✅ **DONE** |
| 2 | Q1 (remaining: `terms`, `errors`, `oracles`, `nar`, `memory`, `log`, `agent`, `bin`) | ✅ **DONE** |
| 3 | Q3 (deduplicate: game-transitions), Q4 (split nar/core.ts: extract autonomy), Q5 (import boundaries ✅), Q8 (OpenAPI response schemas start) | ⏳ Next |
| 4 | H1 (config validation), H2 (capability health), H3 (correlation IDs), H12 (health endpoint hardening), Q3 continued (pack.ts), Q4 continued (nar/core.ts: extract memory) | ⏳ |
| 5 | H4 (file rate-limit), H5 (MCP stdio), H6/H8 (OpenAPI + structured logging), H7 (graceful shutdown), H9 (WS backoff), H10 (streaming tool-loop start), Q4 continued (server/index.ts split) | ⏳ |

### Week 1.5: Large File Splitting Sprint (2 days)
| Day | Tasks |
|-----|-------|
| 1 | Q4: nar/core.ts → nar-kernel.ts + nar-memory.ts + nar-inference.ts; server/index.ts → routes + middleware + lifecycle |
| 2 | Q4: economy/ → scheduler + voi + state; capability-manifest CLI extraction |

### Week 2: Functionality Gaps + Studio Foundation
| Day | Tasks |
|-----|-------|
| 1 | F1 (integration tests), F2 (WS backoff), H13 (metrics + alerting hooks), H14 (API key rotation) |
| 2 | F3 (streaming chat tool-loop), F4 (tenant isolation test), F5 (persistence migration) |
| 3 | F6 (capability health exports), F7 (versioning doc), H12 (health endpoint hardening) |
| 4 | I1 (Studio foundation: Vite, React, client, WS, server static serving at `/studio`) |
| 5 | I1 complete + I2 start (event stream, NAR cycle visualizer) |

### Week 3: Studio Dashboard + Debugging
| Day | Tasks |
|-----|-------|
| 1 | I2 (concept graph via spacegraphjs7, attention/focus bags) |
| 2 | I2 complete + I3 start (trace replay stepper, checkpoint browser) |
| 3 | I3 (economy scheduler view: VOI, tasks, aging; kernel budget/admission) |
| 4 | I3 complete + I4 start (config editor with Monaco + Zod from `/v1/openapi`) |
| 5 | I4 (schema induction UI, capability registry browser, dialogue capture) |

### Week 4: Studio Config + Polish + Hardening
| Day | Tasks |
|-----|-------|
| 1 | I4 complete + I5 (dark/light theme, keyboard shortcuts, session export/import JSON) |
| 2 | I5 (responsive layout, error boundaries, responsive design) |
| 3 | I5 complete + smoke test suite, fix regressions |
| 4 | Full integration test run, load test, production dry-run |
| 5 | Documentation, README, release notes, changelog |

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
- ❌ Multi-process architecture (single `tsx` process)
- ❌ GraphQL / gRPC (REST + WS + MCP only)
- ❌ Custom protocol buffers (JSON throughout)

---

## 7. Key Files to Modify/Create

| Area | Files |
|------|-------|
| TS Errors | `packages/server/src/**`, `packages/contract/src/**`, `packages/client/src/**`, `packages/terms/src/**`, `packages/errors/src/**` |
| Deduplication | `packages/worlds/src/game-transitions.ts`, `packages/worlds/src/pack.ts` → `packages/common/src/`; `packages/server/src/persistence/` (serializer/deserializer) |
| Large Files | `scripts/capability-manifest-core.ts` → types + core + cli (✅); `packages/nar/src/core.ts` → kernel + memory + inference + autonomy; `packages/server/src/index.ts` → routes + middleware + lifecycle + mcp; `packages/economy/src/` → scheduler + voi + state + aging |
| Production | `packages/server/src/config.ts` (schema), `packages/server/src/middleware/` (correlation, rate-limit, health, auth), `packages/server/src/mcp/stdio.ts`, `packages/util/logger.ts` (structured + correlation) |
| Studio | New `studio/` (see structure), `packages/server/src/routes/studio.ts` (static serving + SPA fallback) |
| Tests | `tests/integration/server-client.test.ts`, `tests/unit/server/tenant-isolation.test.ts`, `tests/unit/server/health.test.ts` |
| OpenAPI | `packages/contract/src/routes.ts` (45 response schemas), `scripts/generate-openapi-client.ts` |

---

## 8. Success Criteria

| Metric | Target |
|--------|--------|
| `pnpm tsc --noEmit` | 0 errors (packages), 138 script errors deferred |
| `pnpm lint` | 0 errors |
| `pnpm test` | 100% pass (1264+) |
| `pnpm test:integration` | All pass |
| `pnpm test:unit --coverage` | Critical paths >80% (routes, serialization, tenant isolation) |
| Server startup | `tsx packages/server/src/index.ts` — validates config, mounts all capabilities, reports health |
| Studio | `cd studio && pnpm dev` — HMR works, connects to server, shows live events |
| Production run | `NODE_ENV=production tsx packages/server/src/index.ts` — stable, no leaks |
| Rate limits | Persist across restart (file in `data/rate-limits/`) |
| MCP stdio | `echo '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | tsx packages/server/src/index.ts --mcp-stdio` works |
| WS reconnection | Auto-reconnect with backoff (1s→30s) survives server restart |
| Streaming tool-loop | `chat` → `tool_call` → `tool_result` → `finish` works end-to-end |
| Tenant isolation | Zero cross-leak in 2-tenant parallel stress test |
| Graceful shutdown | SIGTERM drains in-flight (≤5s), flushes WAL, exits clean |
| Structured logs | All logs JSON with `requestId`, `tenantId`, `capability`; correlates with OTel traces |
| OpenAPI | 45 routes have typed request/response schemas; client generates without `z.unknown()` |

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

# Deduplication analysis
pnpm dlx jscpd packages/worlds/src/ --min-lines 5 --min-tokens 30
pnpm dlx jscpd packages/server/src/persistence/ --min-lines 5 --min-tokens 30

# Import boundary check
pnpm import:boundary

# Coverage
pnpm test:unit --coverage
```

---

## 10. Duplication Analysis (jscpd)

| File / Dir | Lines | Clones | Dup Lines | Dup % | Status |
|------------|-------|--------|-----------|-------|--------|
| `worlds/src/game-transitions.ts` | 774 | 38 | 416 | 53.7% | ⏳ Extract: transition/reward/termination patterns |
| `worlds/src/pack.ts` | 319 | 2 | 15 | 4.7% | ⏳ Minor (lane fairness logic) |
| `server/src/persistence/StateSerializer.ts` | 502 | 2 | 32 | 0.5% | ⏳ Merge/serialize arrays |
| `server/src/persistence/StateDeserializer.ts` | 443 | 1 | 14 | 0.3% | ⏳ Array merge logic |
| `economy/src/` | 2464 | 0 | 0 | 0% | ✅ Clean |
| `client/src/` | 1897 | 0 | 0 | 0% | ✅ Clean |
| `nar/src/` | 5854 | 0 | 0 | 0% | ✅ Clean |

**Action:** Create `packages/common/src/game-transitions/` with:
- `transition-factory.ts` — generic `createTransition(config, gameType)`
- `reward-calculator.ts` — `flooredRatio`, win/loss/score helpers
- `termination-checker.ts` — maxSteps, goalAchieved, energyDepleted
- `habitat-serializer.ts` — serialize/deserialize state

---

## 11. Asset Inventory (Reuse Status)

| Asset | Location | Status | Use in Studio |
|-------|----------|--------|---------------|
| React components | `/ui/src/client/components/` | ⏳ Audit | Dashboard panels, primitives |
| Graph viz (Cytoscape) | `/ui/src/client/spacegraph/` | ⏳ Audit | Concept graph, NAR cycle |
| Fractal workspace | `/ui/spacegraphjs7/packages/fractal-workspace/` | ⏳ Audit | NAR cycle visualizer |
| Design tokens | `/ui/design-tokens.json` | ✅ Ready | Theme consistency |
| Storybook | `/ui/src/client/components/` | ⏳ Audit | UI primitives |
| Monaco wrapper | — | ❌ Build | Config editor |
| Zustand stores | — | ❌ Build | Session, events, checkpoints |
| WS hook + reconnection | — | ❌ Build | `useWebSocket.ts` |
| Event stream hook | — | ❌ Build | `useEvents.ts` (ring buffer) |