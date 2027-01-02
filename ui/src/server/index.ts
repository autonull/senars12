import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer } from 'node:http';
import { extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  Agent,
  CognitiveEvent,
  IncomingFromClient,
  IncomingFromServer,
} from '@senars/core';
import { IncomingFromClient as IncomingFromClientSchema } from '@senars/core';
import { LM_PROVIDER_NAMES } from '@senars/lm';
import type { AgentBackend } from '@senars/protocol/index';
import { handleMetricsRequest } from '@senars/metrics';
import { termParser } from '@senars/terms';
import { DEFAULT_CONFIG } from '@senars/types';
import { lmResilienceDefaults } from '@senars/config';
import { adaptiveDefaults } from '@senars/config/adaptive';
import { envBool, envPositive } from '@senars/config/env';
import { makeId } from '@senars/util/id';
import { type RawData, WebSocket, WebSocketServer } from 'ws';
import { createNarBackend } from './backends/nar';
import { BackendRegistry } from './backends/registry';
import type { ConnectionManagerLike } from './connection-bridge';
import { broadcastAgentSnapshot, sendAgentSnapshot } from './runs-handlers';
import { buildConfigSchema } from './config-schema';
import { dispatchGraphEvent, type ReducerContext } from './event-reducers';
import {
  getProtocolCatalog,
  type HandlerContext,
  handleClientMessage,
  initializeHandlers,
} from './handler-registry';
import { narOf, pathOf, sendJson } from './http-utils';
import { handleMermaidExport } from './mermaid-export';
import { BOOTSTRAP_SCENARIO, loadScenario, type Scenario } from './scenarios';
import {
  ASK_RUN_CYCLES,
  aggregateChatResponse,
  applyConfigUpdates,
  applyLmSwitch,
  broadcastCognitiveEvent,
  broadcastConfigSchema,
  clearTestState,
  DEFAULT_RUN_CYCLES,
  errorFrame,
  providerCatalog,
  type RevisionEntry,
  respondReasoning,
  runCycles,
  sendLmStatus,
  sendNodeHistory,
  sendStateSnapshot,
  testState,
} from './server-utils';
import { mergeSpendSummaries, type SpendSummary, spendTerminations } from './spend-terminations';
import { handleTestEndpoints, type TestEndpointsContext } from './test-endpoints';
import { UnifiedGraphProjection } from './UnifiedGraphProjection';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DIST_DIR = resolve(__dirname, '../../dist/client');
const DEFAULT_PORT = envPositive('PORT', 3000);

const mimeTypes: Record<string, string> = {
  '.html': 'text/html',
  '': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
};

async function serveStatic(req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = pathOf(req);
  const rel = url === '/' ? 'index.html' : decodeURIComponent(url.slice(1));
  let filePath = resolve(DIST_DIR, rel);
  // A resolved path that escapes the dist root is a traversal attempt, not a file.
  if (relative(DIST_DIR, filePath).startsWith('..')) return false;
  // A path with no extension is a directory: serve its `index.html` (app entry).
  if (extname(filePath) === '') filePath = resolve(filePath, 'index.html');
  const ext = extname(filePath);
  try {
    const content = await readFile(filePath);
    res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
    res.end(content);
    return true;
  } catch {
    return false;
  }
}

/** Connect-style middleware (Vite dev middleware in middleware mode). */
type RequestMiddleware = (
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void
) => void;

/** Frozen production fallback: serve the built client straight off disk; old routes are 404. */
async function serveBuiltClient(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (await serveStatic(req, res)) return;
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('Not found');
}

/**
 * Serve the client dynamically from source through Vite's dev middleware, so the
 * test/dev server needs no `dist/` build step. Production still serves the built
 * client from disk.
 */
async function createDevClient(): Promise<
  { middleware: RequestMiddleware; close: () => Promise<void> } | undefined
> {
  if (process.env.NODE_ENV === 'production') return undefined;
  try {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      configFile: resolve(__dirname, '../../vite.config.ts'),
      root: resolve(__dirname, '../client'),
      appType: 'mpa',
      optimizeDeps: { noDiscovery: true },
      server: {
        middlewareMode: true,
        // Vite 8 reads `server.ws`; `hmr: false` no longer disables the client
        // socket, and the pinned config would point it at port 5173.
        hmr: false,
        ws: false,
        fs: { allow: [resolve(__dirname, '../../..')] },
      },
    });
    return { middleware: vite.middlewares as RequestMiddleware, close: () => vite.close() };
  } catch (err) {
    console.warn(
      'Vite dev middleware unavailable, falling back to built client:',
      (err as Error).message
    );
    return undefined;
  }
}

function createServerWithProjection(
  agent?: Agent,
  devMiddleware?: RequestMiddleware,
  backendOptions?: {
    backends?: AgentBackend[];
    activeBackendId?: string;
    connections?: ConnectionManagerLike;
    workspaceRoot?: string;
  }
): {
  server: ReturnType<typeof createServer>;
  projection?: UnifiedGraphProjection;
  wss: WebSocketServer;
  cognitiveWss: WebSocketServer;
  cognitiveClients: Set<WebSocket>;
  backends: BackendRegistry;
} {
  const projection = agent ? new UnifiedGraphProjection() : undefined;
  const currentNarConfig: Record<string, unknown> = {
    ...DEFAULT_CONFIG,
    adaptive: { ...adaptiveDefaults },
    lm: { ...lmResilienceDefaults, timeouts: { ...lmResilienceDefaults.timeouts } },
  };
  const nar = () => narOf(agent);
  const backends = new BackendRegistry(
    backendOptions?.backends ??
      (agent ? [createNarBackend(agent, nar, { workspaceRoot: backendOptions?.workspaceRoot })] : []),
    backendOptions?.activeBackendId
  );
  let activeScenario: Scenario | undefined = agent ? BOOTSTRAP_SCENARIO : undefined;
  let derivationsWindow = 0;
  const lastTelemetryAt = { t: Date.now() };

  if (agent && projection) {
    const reducerCtx: ReducerContext = {
      projection,
      beliefs: () => nar()?.getBeliefs?.() ?? [],
    };
    agent.on('*', (event: CognitiveEvent) => {
      if (event.type === 'derivation.made') derivationsWindow++;
      if (event.type === 'cycle') broadcastCycleState(event.payload);
      dispatchGraphEvent(event, reducerCtx);
      broadcastCognitiveEvent(event);
    });
  }

  const httpServer = createServer(async (req, res) => {
    const url = pathOf(req);
    if (await handleMetricsRequest(req, res)) return;
    if (url === '/health' || url === '/ready') {
      sendJson(res, 200, { status: 'ok', ready: true, agent: !!agent });
      return;
    }
    if (url === '/api/observe/export/mermaid' && req.method === 'POST') {
      await handleMermaidExport(req, res);
      return;
    }
    if (await handleTestEndpoints(req, res, makeTestContext())) return;
    if (devMiddleware) {
      devMiddleware(req, res, () => {
        serveBuiltClient(req, res).catch(() => {
          if (!res.headersSent) res.writeHead(500);
          res.end();
        });
      });
      return;
    }
    await serveBuiltClient(req, res);
  });

  const wss = new WebSocketServer({ noServer: true });
  const pingSentAt = new Map<WebSocket, number>();
  const latency = new Map<WebSocket, number>();

  // Cognitive stream WebSocket server (O2: WS /cognitive-stream)
  const cognitiveWss = new WebSocketServer({ noServer: true });
  const cognitiveClients = new Set<WebSocket>();

  cognitiveWss.on('connection', (ws: WebSocket) => {
    cognitiveClients.add(ws);
    ws.on('close', () => cognitiveClients.delete(ws));
    ws.on('error', () => cognitiveClients.delete(ws));
  });

  function clearTestState(): void {
    testState.concepts = [];
    testState.chatHistory = [];
    testState.derivations = [];
    testState.connected = false;
  }

  function resetView(): void {
    projection?.reset();
    clearTestState();
    derivationsWindow = 0;
    lastTelemetryAt.t = Date.now();
    latency.clear();
  }

  async function applyScenario(scenario: Scenario, clearEngine = true): Promise<void> {
    activeScenario = scenario;
    if (clearEngine) nar()?.clearMemory?.();
    resetView();
    const engine = nar();
    if (engine) await loadScenario(engine, scenario);
  }

  const reloadActiveScenario = async (): Promise<void> => {
    resetView();
    if (activeScenario) await applyScenario(activeScenario);
  };

  const makeTestContext = (): TestEndpointsContext => ({
    projection,
    agent,
    backends,
    reloadActiveScenario,
    resetToBootstrap: async () => {
      if (agent) await applyScenario(BOOTSTRAP_SCENARIO);
      else resetView();
    },
    loadNamedScenario: (scenario) => applyScenario(scenario),
  });

  function errorFrame(
    code: 'invalid_message' | 'not_available' | 'internal',
    message: string,
    context?: Record<string, unknown>
  ): IncomingFromServer {
    return { type: 'server.error', code, message, context };
  }

  function sendStateSnapshot(ws: WebSocket): void {
    if (!projection || ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: 'state.snapshot',
        seqId: projection.seq,
        data: {
          graph: projection.graphSnapshot(),
          workingMemory:
            nar()
              ?.getBeliefs?.()
              .map((b) => b.term.toString()) ?? [],
          config: buildConfigSchema(currentNarConfig),
        },
      })
    );
  }

  function broadcastCognitiveEvent(event: CognitiveEvent): void {
    const msg = JSON.stringify({ type: 'cognitive.events', events: [event] });
    // Broadcast to main WebSocket clients (full protocol)
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    }
    // Broadcast to cognitive stream clients (dedicated streaming endpoint)
    for (const client of cognitiveClients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    }
  }

  /**
   * Relay the kernel heartbeat as a `cycle.state` frame (CORE.19 C2.2). The bus
   * already emits one `cycle` cognitive event per cycle; this projects it to the
   * frame consumers already read, so the UI is pushed the state instead of having
   * to poll a control message.
   */
  function broadcastCycleState(
    payload: Extract<CognitiveEvent, { type: 'cycle' }>['payload']
  ): void {
    const msg = JSON.stringify({
      type: 'cycle.state',
      state: payload.state,
      cycleCount: payload.cycle,
      phase: payload.phase,
      activeTasks: payload.activeTasks,
      budget: payload.budget,
    } satisfies IncomingFromServer);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) client.send(msg);
    }
  }

  function sendNodeHistory(ws: WebSocket, term: string): void {
    let history: RevisionEntry[] = [];
    try {
      history = nar()?.getRevisionHistory?.(termParser.parse(term)) ?? [];
    } catch {
      history = [];
    }
    if (ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: 'node.history',
        term,
        history: history.map(({ truth, stampId, timestamp, source }) => ({
          truth,
          stampId,
          timestamp,
          source,
        })),
      })
    );
  }

  /**
   * The provider registry the engine accepts (§0.6 `LmProvider`). The engine owns
   * this list; the browser side decides what it can additionally run in-process
   * (`webllm`), which is why the kind travels with the entry. Labels are the
   * client's business — the UI owns presentation.
   */
  const BROWSER_PROVIDERS = new Set(['webllm']);

  const providerCatalog = () => {
    // No LM service (e.g. the test server) ⇒ no availability judgement, so the UI
    // leaves providers selectable rather than disabling all of them.
    const availability = nar()?.getLMClient?.()?.getCatalog?.();
    return LM_PROVIDER_NAMES.map((id) => ({
      id,
      kind: BROWSER_PROVIDERS.has(id) ? 'browser' : 'engine',
      ...(availability
        ? { available: availability.find((entry) => entry.id === id)?.available ?? false }
        : {}),
    }));
  };

  function sendLmStatus(ws: WebSocket): void {
    const lm = nar()?.getLMClient?.() ?? {};
    if (ws.readyState !== WebSocket.OPEN) return;
    ws.send(
      JSON.stringify({
        type: 'lm.status',
        data: {
          provider: lm.provider ?? 'none',
          model: lm.model,
          available: lm.available ?? false,
          stats: typeof lm.getStats === 'function' ? lm.getStats() : {},
          providers: providerCatalog(),
        },
      })
    );
  }

  /**
   * Apply a provider switch and answer with the resulting status, so routing is
   * observable rather than assumed: the engine's LM client is fixed at boot, so a
   * request it cannot honour shows up as an unchanged provider rather than as a
   * silent success.
   */
  function applyLmSwitch(ws: WebSocket, provider: string, model?: string): void {
    const known = LM_PROVIDER_NAMES.includes(provider as (typeof LM_PROVIDER_NAMES)[number]);
    if (!known) {
      ws.send(
        JSON.stringify(
          errorFrame('invalid_message', `Unknown LM provider "${provider}"`, {
            provider,
            providers: LM_PROVIDER_NAMES,
          })
        )
      );
      return;
    }
    // Every configured provider is already built, so this re-points the default
    // chain in place — no rebuild, and other providers stay concurrently usable.
    const lm = nar()?.getLMClient?.();
    if (lm?.selectProvider) lm.selectProvider(provider, model);
    else nar()?.setConfig?.({ lm: { provider } });
    sendLmStatus(ws);
  }

  function broadcastConfigSchema(): void {
    const schema = buildConfigSchema(currentNarConfig);
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({ type: 'config.schema', data: schema }));
      }
    }
  }

  function applyConfigUpdates(updates: Partial<typeof currentNarConfig>): void {
    const engine = nar();
    if (!engine?.setConfig) return;
    engine.setConfig(updates);
    Object.assign(currentNarConfig, updates);
    broadcastConfigSchema();
  }

  /** The in-flight `reasoning.run`; a new run or an abort cancels it. */
  const activeRun = { current: undefined as AbortController | undefined };

  function respondReasoning(
    ws: WebSocket,
    ok: boolean,
    message?: string,
    seqId?: number,
    extra?: {
      answer?: {
        answer?: string;
        frequency?: number;
        confidence?: number;
        hasDerivation?: boolean;
      };
      termination?: Array<{ scope: string; reason: string }>;
    }
  ): void {
    if (ws.readyState !== WebSocket.OPEN) return;
    const response: IncomingFromServer = {
      type: 'reasoning.control.response',
      ok,
      message,
      seqId,
      answer: extra?.answer,
      termination: extra?.termination,
    };
    ws.send(JSON.stringify(response));
  }

  // Initialize the handler registry with the server's context
  const handlerCtx: HandlerContext = {
    agent,
    backends,
    projection,
    ws: null as unknown as WebSocket, // Will be set per-message
    nar,
    activeRun,
    wss,
    currentNarConfig,
    connections: backendOptions?.connections,
    DEFAULT_RUN_CYCLES,
    ASK_RUN_CYCLES,
  };
  initializeHandlers(
    agent,
    projection,
    nar,
    activeRun,
    wss,
    currentNarConfig,
    DEFAULT_RUN_CYCLES,
    ASK_RUN_CYCLES
  );

  let subscribedBackend: AgentBackend | undefined;
  let unsubscribeBackend: (() => void) | undefined;
  let unsubscribeEmit: (() => void) | undefined;
  const syncBackendSubscription = (): void => {
    const backend = backends.active();
    if (backend === subscribedBackend) return;
    unsubscribeBackend?.();
    unsubscribeEmit?.();
    subscribedBackend = backend;
    unsubscribeBackend = backend?.onUpdate?.(() => {
      if (backends.active() === backend) broadcastAgentSnapshot(wss, backend, backends);
    });
    unsubscribeEmit = backend?.onEmit?.((delta) => {
      for (const client of wss.clients) {
        if (client.readyState === WebSocket.OPEN) {
          client.send(JSON.stringify({ type: 'chat.agent.stream', delta }));
        }
      }
    });
  };
  httpServer.on('close', () => {
    unsubscribeBackend?.();
    unsubscribeEmit?.();
  });

  wss.on('connection', (ws: WebSocket) => {
    ws.send(JSON.stringify({ type: 'config.schema', data: buildConfigSchema(currentNarConfig) }));

    if (projection || backends.active()) {
      const sender = (msg: IncomingFromServer) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
      };
      if (projection) {
        projection.mount(sender);
        projection.sendInitialState();
      }
      if (backends.active()) {
        ws.send(JSON.stringify({ type: 'agent.backends', backends: backends.descriptors() }));
      }
      if (backends.active()?.capabilities.supports.adaptiveStatus) {
        sendAgentSnapshot(ws, backends.active()!, backends);
      }

      ws.on('pong', () => {
        const sent = pingSentAt.get(ws);
        if (sent) latency.set(ws, Date.now() - sent);
      });
      ws.on('error', (e: Error) => {
        console.error('[WS] Connection error:', e.message);
      });
      ws.on('message', (raw: RawData) => {
        const text = raw.toString();
        if (text === 'ping') {
          ws.send('pong');
          return;
        }
        let json: unknown;
        try {
          json = JSON.parse(text);
        } catch {
          ws.send(JSON.stringify(errorFrame('invalid_message', 'Malformed JSON')));
          return;
        }
        // Validate using the protocol catalog (single source of truth)
        const catalog = getProtocolCatalog();
        if (catalog) {
          const validation = catalog.validate(json);
          if (!validation.success) {
            ws.send(
              JSON.stringify(
                errorFrame(
                  'invalid_message',
                  validation.error ?? 'Message failed protocol validation'
                )
              )
            );
            return;
          }
        }
        handlerCtx.ws = ws;
        handleClientMessage(handlerCtx, json as IncomingFromClient);
        syncBackendSubscription();
      });
      ws.on('close', () => {
        projection?.unmount(sender);
        pingSentAt.delete(ws);
        latency.delete(ws);
      });
    } else {
      testState.connected = true;
      if (testState.concepts.length > 0) {
        ws.send(
          JSON.stringify({
            type: 'cognitive.delta',
            seqId: 1,
            lens: 'belief',
            ops: testState.concepts.map((c, i) => ({
              action: 'add_node',
              id: `concept:${i}`,
              data: {
                id: `concept:${i}`,
                label: c.term,
                nodeType: 'nar:concept',
                priority: c.f,
                confidence: c.c,
              },
            })),
          })
        );
      }
      ws.on('message', (raw: RawData) => {
        if (raw.toString() === 'ping') {
          ws.send('pong');
          return;
        }
        try {
          const msg = JSON.parse(raw.toString());
          if (msg.type === 'chat.user' && msg.content) {
            testState.chatHistory.push({ role: 'user', content: msg.content });
            testState.chatHistory.push({ role: 'agent', content: `Echo: ${msg.content}` });
            ws.send(
              JSON.stringify({
                type: 'chat.agent.complete',
                messageId: makeId(),
                content: `Echo: ${msg.content}`,
              })
            );
          }
        } catch {
          /* malformed */
        }
      });
      ws.on('close', () => {
        testState.connected = false;
      });
    }
  });

  const telemetryTimer = setInterval(() => {
    const now = Date.now();
    const elapsed = Math.max((now - lastTelemetryAt.t) / 1000, 0.001);
    const reasoningHz = derivationsWindow / elapsed;
    derivationsWindow = 0;
    lastTelemetryAt.t = now;
    const snapshot = projection?.graphSnapshot();
    const cognitive = snapshot
      ? {
          activeConcepts: snapshot.nodes.length,
          totalConcepts: nar()?.attentionReport?.().total ?? snapshot.nodes.length,
          derivationsPerSec: reasoningHz,
          contradictionCount: snapshot.nodes.filter((n) => n.isContradiction).length,
          workingMemorySize: nar()?.getBeliefs?.().length ?? 0,
        }
      : undefined;
    for (const client of wss.clients) {
      if (client.readyState !== WebSocket.OPEN) continue;
      client.ping();
      pingSentAt.set(client, now);
      client.send(
        JSON.stringify({
          type: 'telemetry',
          metrics: {
            reasoning_hz: reasoningHz,
            tokens_per_sec: 0,
            memory_mb: Math.round(process.memoryUsage().rss / 1048576),
            ws_latency_ms: latency.get(client) ?? 0,
          },
          cognitive,
        })
      );
    }
  }, 1000);

  // The kernel emits `derivation.record` on the one bus (CORE.19 C3.4), bridged
  // to the cognitive event the agent subscription above broadcasts — so the UI
  // no longer drains the recorder to mint one.

  httpServer.on('upgrade', (request, socket, head) => {
    const url = request.url ?? '';
    if (url === '/cognitive-stream') {
      cognitiveWss.handleUpgrade(request, socket, head, (ws) =>
        cognitiveWss.emit('connection', ws, request)
      );
    } else if (url.startsWith('/ws') || url === '/') {
      wss.handleUpgrade(request, socket, head, (ws) => wss.emit('connection', ws, request));
    } else {
      socket.destroy();
    }
  });

  httpServer.on('close', () => {
    clearInterval(telemetryTimer);
  });

  return { server: httpServer, projection, wss, cognitiveWss, cognitiveClients, backends };
}

export interface StartUIOptions {
  port?: number;
  host?: string;
  bootstrap?: boolean;
  backends?: AgentBackend[];
  activeBackendId?: string;
  connections?: ConnectionManagerLike;
  workspaceRoot?: string;
}

export interface TestServer {
  address(): { port: number };

  close(): Promise<void>;
}

export async function startUI(agent?: Agent, opts: StartUIOptions = {}): Promise<TestServer> {
  const port = opts.port ?? DEFAULT_PORT;
  const dev = await createDevClient();
  return new Promise((resolve) => {
    const { server, projection, wss, cognitiveWss, cognitiveClients, backends } =
      createServerWithProjection(
      agent,
      dev?.middleware,
      {
        backends: opts.backends,
        activeBackendId: opts.activeBackendId,
        connections: opts.connections,
        workspaceRoot: opts.workspaceRoot,
      }
    );
    const host = opts.host ?? (envBool('CI') ? '0.0.0.0' : 'localhost');
    server.listen({ port, host, reusePort: true }, () => {
      const addr = server.address();
      const actualPort = addr && typeof addr === 'object' ? addr.port : port;
      console.log(`${agent ? 'Agent UI' : 'Test server'} running on http://${host}:${actualPort}`);
      resolve({
        address: () => ({ port: actualPort }),
        close: async () => {
          if (projection) {
            projection.unmount();
          }
          backends.dispose();
          for (const client of wss.clients) client.terminate();
          wss.close();
          for (const client of cognitiveClients) client.terminate();
          cognitiveWss.close();
          await new Promise<void>((r) => server.close(() => r()));
          await dev?.close();
        },
      });
    });
  });
}

export async function startTestServer(): Promise<TestServer> {
  return startUI();
}

export async function startAgentUI(agent: Agent, opts: StartUIOptions = {}): Promise<TestServer> {
  return startUI(agent, opts);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  startTestServer().catch(console.error);
}
