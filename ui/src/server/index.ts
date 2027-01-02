import { readFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer } from 'node:http';
import { extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  Agent,
  CognitiveEvent,
  GraphNodeData,
  IncomingFromClient,
  IncomingFromServer,
  LensSpec,
} from '@senars/core';
import { IncomingFromClient as IncomingFromClientSchema } from '@senars/core';
import { LM_PROVIDER_NAMES } from '@senars/lm';
import type { AgentBackend } from '@senars/protocol/index';
import { handleMetricsRequest } from '@senars/metrics';
import { termParser } from '@senars/terms';
import { DEFAULT_CONFIG } from '@senars/types';
import { asBeliefTruth } from '@senars/terms/truth';
import { lmResilienceDefaults } from '@senars/config';
import { adaptiveDefaults } from '@senars/config/adaptive';
import { envBool, envPositive } from '@senars/config/env';
import { makeId } from '@senars/util/id';
import { splitLines } from '@senars/util/text';
import { type RawData, WebSocket, WebSocketServer } from 'ws';
import { createNarBackend } from './backends/nar';
import { BackendRegistry } from './backends/registry';
import type { ConnectionManagerLike } from './connection-bridge';
import { broadcastAgentSnapshot, sendAgentSnapshot } from './runs-handlers';
import { applyConfigField, buildConfigSchema } from './config-schema';
import { dispatchGraphEvent, type ReducerContext } from './event-reducers';
import {
  getProtocolCatalog,
  type HandlerContext,
  handleClientMessage,
  initializeHandlers,
} from './handler-registry';
import {
  BOOTSTRAP_SCENARIO,
  loadScenario,
  type Scenario,
  scenarioById,
  scenarioIds,
} from './scenarios';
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
  type NarLike,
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
import { type GraphEdge, UnifiedGraphProjection } from './UnifiedGraphProjection';

const __dirname = fileURLToPath(new URL('.', import.meta.url));
const DIST_DIR = resolve(__dirname, '../../dist/client');
const DEFAULT_PORT = envPositive('PORT', 3000);
const TEST_ENDPOINTS = envBool('SENARS_TEST_ENDPOINTS', process.env.NODE_ENV !== 'production');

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

function narOf(agent?: Agent): NarLike | undefined {
  return (agent?.engines.get('nar') as { nar?: NarLike } | undefined)?.nar;
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' });
  res.end(JSON.stringify(body));
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk: Buffer) => {
      body += chunk;
    });
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

async function readJson<T>(req: IncomingMessage): Promise<T> {
  return JSON.parse(await readBody(req)) as T;
}

function pathOf(req: IncomingMessage): string {
  return (req.url ?? '/').split('?')[0] ?? '/';
}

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

/** Handle mermaid export requests (`senars observe export --format mermaid`). */
async function handleMermaidExport(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    const body = await readJson<{ scope?: string; external?: boolean; direction?: string }>(req);
    const { scope = '@senars/', external = false, direction = 'TB' } = body;

    // Generate package dependency graph using pnpm
    const { execa } = await import('execa');
    const { stdout } = await execa('pnpm', ['ls', '--json', '--depth', '5', '--recursive'], {
      cwd: process.cwd(),
      reject: false,
    });

    if (!stdout) {
      sendJson(res, 500, { error: 'Failed to get package list from pnpm' });
      return;
    }

    const packages = JSON.parse(stdout);
    const mermaid = generateMermaidGraphFromPackages(packages, {
      scope,
      external,
      threshold: 0,
      direction,
    });
    res.writeHead(200, { 'Content-Type': 'text/plain' });
    res.end(mermaid);
  } catch (err) {
    console.error('[MermaidExport] Error:', err);
    sendJson(res, 500, { error: 'Failed to generate mermaid graph' });
  }
}

function generateMermaidGraphFromPackages(
  packages: any[],
  options: { scope: string; external: boolean; threshold: number; direction: string }
): string {
  const { scope, external, threshold, direction } = options;
  const lines: string[] = [];
  lines.push(`graph ${direction}`);
  lines.push('  %% Package dependency graph');
  lines.push('  %% Generated by `senars observe export --format mermaid`');

  const pkgMap = new Map<string, any>();
  for (const pkg of packages) {
    if (pkg && pkg.name) pkgMap.set(pkg.name, pkg);
  }

  let filtered = Array.from(pkgMap.values()).filter((p) => p && p.name);
  if (scope) {
    filtered = filtered.filter((p) => p.name.startsWith(scope));
  }
  if (!external) {
    filtered = filtered.filter((p) => p.name.startsWith('@senars/') || p.name === 'senars');
  }

  for (const pkg of filtered) {
    const name = sanitize(pkg.name);
    const version = pkg.version || 'unknown';
    const size = pkg.size || 0;
    const label = `${pkg.name}@${version}${size ? ` (${formatBytes(size)})` : ''}`;
    lines.push(`  ${name}["${escapeLabel(label)}"]`);
  }

  const edgeSet = new Set<string>();
  for (const pkg of filtered) {
    const from = sanitize(pkg.name);
    if (pkg.dependencies) {
      for (const [depName, depPkg] of Object.entries(pkg.dependencies as Record<string, any>)) {
        const depActualName = depPkg?.from || depName;
        if (!filtered.some((p) => p.name === depActualName)) continue;
        const to = sanitize(depActualName);
        const edgeKey = `${from} --> ${to}`;
        if (!edgeSet.has(edgeKey)) {
          edgeSet.add(edgeKey);
          lines.push(`  ${from} --> ${to}`);
        }
      }
    }
  }

  const senarsPackages = filtered.filter((p) => p.name.startsWith('@senars/'));
  if (senarsPackages.length > 1) {
    lines.push('  subgraph "senars"');
    for (const pkg of senarsPackages) {
      lines.push(`    ${sanitize(pkg.name)}`);
    }
    lines.push('  end');
  }

  return lines.join('\n');
}

function sanitize(name: string): string {
  return name.replace(/[@/]/g, '_').replace(/-/g, '_');
}

function escapeLabel(label: string): string {
  return label.replace(/"/g, '\\"');
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes}B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)}KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)}MB`;
}

/** Server-side handles the deterministic test endpoints drive. */
type TestContext = {
  projection?: UnifiedGraphProjection;
  agent?: Agent;
  backends?: BackendRegistry;
  /** Clear the engine, reset the view, then reload the active scenario. */
  reloadActiveScenario: () => Promise<void>;
  /** Force the baseline scenario and reload it — parallel-isolation reset. */
  resetToBootstrap: () => Promise<void>;
  /** Clear the engine, reset the view, then load `scenario`. */
  loadNamedScenario: (scenario: Scenario) => Promise<void>;
};

async function handleTestEndpoints(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: TestContext
): Promise<boolean> {
  const { projection, agent, backends } = ctx;
  const url = pathOf(req);
  if (!TEST_ENDPOINTS || !url.startsWith('/test/')) return false;

  try {
    if (url === '/test/reset' && req.method === 'POST') {
      await ctx.reloadActiveScenario();
      sendJson(res, 200, { success: true, seq: projection?.seq ?? 0 });
      return true;
    }

    if (url === '/test/reset-all' && req.method === 'POST') {
      if (backends?.ids().includes('nar')) backends.select('nar');
      await ctx.resetToBootstrap();
      sendJson(res, 200, { success: true, seq: projection?.seq ?? 0 });
      return true;
    }

    if (url === '/test/scenarios' && req.method === 'GET') {
      sendJson(res, 200, { scenarios: scenarioIds() });
      return true;
    }

    if (url === '/test/scenario' && req.method === 'POST') {
      const { id } = await readJson<{ id: string }>(req);
      const scenario = scenarioById(id);
      if (!scenario) {
        sendJson(res, 404, { success: false, error: `Unknown scenario: ${id}` });
        return true;
      }
      await ctx.loadNamedScenario(scenario);
      sendJson(res, 200, { success: true, id: scenario.id });
      return true;
    }

    if (url === '/test/step' && req.method === 'POST') {
      const { cycles } = await readJson<{ cycles?: number }>(req).catch(() => ({ cycles: 1 }));
      const nar = narOf(agent);
      if (!nar?.run) {
        sendJson(res, 200, { success: false, error: 'No NAR engine with run() available' });
        return true;
      }
      nar.run(cycles ?? 1);
      sendJson(res, 200, { success: true, seq: projection?.seq ?? 0 });
      return true;
    }

    if (url === '/test/pause' && req.method === 'POST') {
      narOf(agent)?.getSelfAnalyzer?.()?.stop?.();
      const processor = narOf(agent)?.getProcessor?.();
      const recorder = processor?.getRecorder?.();
      if (recorder) recorder.drain();
      sendJson(res, 200, { success: true, paused: true });
      return true;
    }

    if (url === '/test/resume' && req.method === 'POST') {
      narOf(agent)?.getSelfAnalyzer?.()?.start?.();
      sendJson(res, 200, { success: true, paused: false });
      return true;
    }

    if (url === '/test/inject-event' && req.method === 'POST') {
      // Explicitly synthetic: only a test harness may push an event the engine did
      // not produce. Labelled `synthetic` so it can never be mistaken for real state.
      const { event } = await readJson<{ event: CognitiveEvent }>(req);
      if (!agent || !event || typeof event.type !== 'string') {
        sendJson(res, 400, { success: false, error: 'An event with a string `type` is required' });
        return true;
      }
      agent.emitCognitive({ ...event, synthetic: true } as unknown as CognitiveEvent);
      sendJson(res, 200, { success: true });
      return true;
    }

    if (url === '/test/seed-graph' && req.method === 'POST') {
      const { concepts } = await readJson<{ concepts: typeof testState.concepts }>(req);
      testState.concepts = concepts;
      if (projection) {
        const nodes: GraphNodeData[] = concepts.map((c, i) => ({
          id: `concept:${i}`,
          term: c.term,
          label: c.term,
          nodeType: 'nar:concept',
          priority: c.f,
          confidence: c.c,
        }));
        projection.applyDelta({ nodes, edges: [] });
      }
      sendJson(res, 200, { success: true, count: concepts.length });
      return true;
    }

    if (url === '/test/inject-chat' && req.method === 'POST') {
      const { stream, complete } = await readJson<{ stream: string; complete: string }>(req);
      testState.chatHistory.push({ role: 'user', content: stream });
      testState.chatHistory.push({ role: 'agent', content: complete });
      sendJson(res, 200, { success: true });
      return true;
    }

    if (url === '/test/inject-derivation' && req.method === 'POST') {
      const { conclusion, frequency, confidence } = await readJson<{
        conclusion: string;
        frequency?: number;
        confidence?: number;
      }>(req);
      testState.derivations.push({
        conclusion,
        frequency: frequency ?? 0.85,
        confidence: confidence ?? 0.9,
      });
      projection?.applyDelta({
        nodes: [
          {
            id: conclusion,
            term: conclusion,
            label: conclusion,
            nodeType: 'nar:concept',
            priority: frequency ?? 0.85,
            confidence: confidence ?? 0.9,
          },
        ],
        edges: [],
      });
      sendJson(res, 200, { success: true });
      return true;
    }

    if (url === '/test/pre-bootstrap' && req.method === 'POST') {
      testState.connected = true;
      sendJson(res, 200, { success: true });
      return true;
    }

    if (url === '/test/state' && req.method === 'GET') {
      sendJson(res, 200, testState);
      return true;
    }

    if (url === '/test/session-save' && req.method === 'POST') {
      if (!agent?.sessionManager) {
        sendJson(res, 200, { success: false, error: 'No session manager' });
        return true;
      }
      agent.sessionManager
        .snapshot()
        .then(() => sendJson(res, 200, { success: true }))
        .catch((e: Error) => sendJson(res, 200, { success: false, error: e.message }));
      return true;
    }

    if (url === '/test/session-load' && req.method === 'POST') {
      if (!agent?.sessionManager) {
        sendJson(res, 200, { success: false, error: 'No session manager' });
        return true;
      }
      agent.sessionManager
        .restore()
        .then(() => sendJson(res, 200, { success: true }))
        .catch((e: Error) => sendJson(res, 200, { success: false, error: e.message }));
      return true;
    }

    if (url === '/test/import-beliefs' && req.method === 'POST') {
      const { statements, narsese } = await readJson<{ statements?: string[]; narsese?: string }>(
        req
      );
      const lines = statements ?? splitLines(narsese ?? '');
      const nar = narOf(agent);
      if (!nar?.believe || !nar.run) {
        sendJson(res, 200, { success: false, error: 'No NAR engine with believe() available' });
        return true;
      }
      for (const stmt of lines) {
        await nar.believe(stmt);
        nar.run(3);
      }
      sendJson(res, 200, { success: true, count: lines.length });
      return true;
    }

    if (url === '/test/export-beliefs' && req.method === 'GET') {
      const beliefs = narOf(agent)?.getBeliefs?.() ?? [];
      sendJson(res, 200, {
        beliefs: beliefs.map((b) => ({ term: b.term.toString(), truth: asBeliefTruth(b.truth) })),
        count: beliefs.length,
      });
      return true;
    }

    if (url === '/test/seed-metta' && req.method === 'POST') {
      if (!projection) {
        sendJson(res, 200, { success: false, error: 'No projection available' });
        return true;
      }
      // Clear existing state
      projection.applyDelta({ nodes: [], edges: [] });
      // Seed MeTTa atoms and skills as graph nodes
      const nodes: GraphNodeData[] = [
        {
          id: 'metta:atom:animal',
          nodeType: 'metta:atom',
          label: '(animal $x)',
          term: '(animal $x)',
          priority: 0.5,
          confidence: 0.9,
        },
        {
          id: 'metta:atom:robin',
          nodeType: 'metta:atom',
          label: '(robin)',
          term: '(robin)',
          priority: 0.5,
          confidence: 0.95,
        },
        {
          id: 'metta:skill:match',
          nodeType: 'metta:skill',
          label: 'match',
          term: 'match',
          priority: 0.5,
          confidence: 1,
        },
      ];
      const edges: GraphEdge[] = [
        {
          source: 'metta:atom:robin',
          target: 'metta:atom:animal',
          type: 'metta:pattern-match',
          confidence: 0.9,
        },
        {
          source: 'metta:skill:match',
          target: 'metta:atom:animal',
          type: 'metta:skill-execution',
          confidence: 1,
        },
      ];
      projection.applyDelta({ nodes, edges });
      sendJson(res, 200, { success: true, nodes: nodes.length, edges: edges.length });
      return true;
    }

    if (url === '/test/seed-gates' && req.method === 'POST') {
      if (!agent) {
        sendJson(res, 200, { success: false, error: 'No agent available' });
        return true;
      }
      // Emit budget/gate cognitive events through the real agent
      const t = Date.now();
      const events: CognitiveEvent[] = [
        {
          type: 'budget.exhausted',
          timestamp: t,
          correlationId: 'budget-1',
          engine: 'nar',
          payload: {
            budgetType: 'memory',
            remaining: 0,
            limit: 1000,
            terminationReason: 'memory-budget',
          },
        },
        {
          type: 'egress.gate.rejected',
          timestamp: t + 1,
          correlationId: 'gate-1',
          engine: 'nar',
          payload: { gate: 'risk', score: 0.42, detail: 'below threshold' },
        },
        {
          type: 'policy.violation',
          timestamp: t + 2,
          correlationId: 'policy-1',
          engine: 'nar',
          payload: {
            policyId: 'safety',
            violationType: 'unauthorized-tool',
            severity: 'block',
            detail: 'blocked',
          },
        },
      ];
      for (const event of events) {
        agent.emitCognitive(event);
      }
      sendJson(res, 200, { success: true, events: events.length });
      return true;
    }
  } catch (e: unknown) {
    sendJson(res, 400, { success: false, error: (e as Error).message });
    return true;
  }

  return false;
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

  const makeTestContext = (): TestContext => ({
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
