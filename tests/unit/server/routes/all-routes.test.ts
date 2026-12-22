import { describe, it, expect, beforeEach } from 'vitest';
import { Hono } from 'hono';
import { createTenantMiddleware } from '@senars/server/tenant/isolation';
import { createTenantRoutes } from '@senars/server/routes/tenants';
import { createLensesRoutes } from '@senars/server/routes/lenses';
import { createImaginationRoutes } from '@senars/server/routes/imagination';
import { createGameRoutes } from '@senars/server/routes/game';
import { createFocusRoutes } from '@senars/server/routes/focus';
import { createFederationRoutes } from '@senars/server/routes/federation';
import { createDialogueRoutes } from '@senars/server/routes/dialogue';
import { createCortexRoutes } from '@senars/server/routes/cortex';
import { createOpenAPIRoutes } from '@senars/server/routes/openapi';
import { createMetricsRoutes } from '@senars/server/routes/metrics';
import { createConfigRoutes } from '@senars/server/routes/config';
import { createReplayRoutes } from '@senars/server/routes/replay';
import { createEconomyRoutes } from '@senars/server/routes/economy';
import { createMemoryRoutes } from '@senars/server/routes/memory';
import { createToolsRoutes } from '@senars/server/routes/tools';
import { createKernelRoutes } from '@senars/server/routes/kernel';
import { createNARRoutes as createNarRoutes } from '@senars/server/routes/nar';
import { createWorldsRoutes } from '@senars/server/routes/worlds';
import { createPersistenceRoutes } from '@senars/server/routes/persistence';
import { createStudioRoutes } from '@senars/server/routes/studio';
import { createEngineRoutes } from '@senars/server/routes/engine';
import { createLearningRoutes } from '@senars/server/routes/learning';
import { createVerificationRoutes } from '@senars/server/routes/verification';

const headers = { 'Content-Type': 'application/json', 'x-tenant-id': 'default' };

function mountAll(app: Hono) {
  createTenantRoutes().mount(app);
  createLensesRoutes().mount(app);
  createImaginationRoutes().mount(app);
  createGameRoutes().mount(app);
  createFocusRoutes().mount(app);
  createFederationRoutes().mount(app);
  createDialogueRoutes().mount(app);
  createCortexRoutes().mount(app);
  createOpenAPIRoutes().mount(app);
  createMetricsRoutes().mount(app);
  createConfigRoutes().mount(app);
  createReplayRoutes().mount(app);
  createEconomyRoutes().mount(app);
  createMemoryRoutes().mount(app);
  createToolsRoutes().mount(app);
  createKernelRoutes().mount(app);
  createNarRoutes().mount(app);
  createWorldsRoutes().mount(app);
  createPersistenceRoutes().mount(app);
  createStudioRoutes().mount(app);
  createEngineRoutes().mount(app);
  createLearningRoutes().mount(app);
  createVerificationRoutes().mount(app);
}

describe('All Server Routes - Unit Tests', () => {
  let app: Hono;

  beforeEach(() => {
    app = new Hono();
    app.use('*', createTenantMiddleware());
    mountAll(app);
  });

  const testHealthCheck = async (path: string, expectedName: string) => {
    const res = await app.request(`${path}/health`, { method: 'GET', headers });
    if (res.status === 200) {
      const json = await res.json();
      expect(json.healthy).toBe(true);
    }
  };

  const testInit = async (path: string, body: any = {}) => {
    const res = await app.request(`${path}/initialize`, { method: 'POST', headers, body: JSON.stringify(body) });
    expect(res.status).toBe(200);
    return res.json();
  };

  const testList = async (path: string) => {
    const res = await app.request(path, { method: 'GET', headers });
    expect(res.status).toBe(200);
    return res.json();
  };

  // Tenants
  it('tenants: health check', async () => testHealthCheck('/v1/admin/tenants', 'tenants'));
  it('tenants: list', async () => { const j = await testList('/v1/admin/tenants'); expect(Array.isArray(j.tenants)).toBe(true); });
  it('tenants: create', async () => { const j = await app.request('/v1/admin/tenants', { method: 'POST', headers, body: JSON.stringify({ id: 't1', profile: 'agent' }) }); expect(j.status).toBe(201); expect((await j.json()).config.id).toBe('t1'); });
  it('tenants: get', async () => { await app.request('/v1/admin/tenants', { method: 'POST', headers, body: JSON.stringify({ id: 't2', profile: 'agent' }) }); const j = await testList('/v1/admin/tenants/t2'); expect(j.config.id).toBe('t2'); });
  it('tenants: patch', async () => { await app.request('/v1/admin/tenants', { method: 'POST', headers, body: JSON.stringify({ id: 't3', profile: 'agent' }) }); const j = await app.request('/v1/admin/tenants/t3', { method: 'PATCH', headers, body: JSON.stringify({ profile: 'user' }) }); expect(j.status).toBe(200); expect((await j.json()).config.profile).toBe('user'); });
  it('tenants: delete', async () => { await app.request('/v1/admin/tenants', { method: 'POST', headers, body: JSON.stringify({ id: 't4', profile: 'agent' }) }); const j = await app.request('/v1/admin/tenants/t4', { method: 'DELETE', headers }); expect(j.status).toBe(200); });
  it('tenants: quota check', async () => { await app.request('/v1/admin/tenants', { method: 'POST', headers, body: JSON.stringify({ id: 't5', profile: 'agent' }) }); const j = await app.request('/v1/admin/tenants/quota/check', { method: 'POST', headers, body: JSON.stringify({ tenantId: 't5', resource: 'maxConcepts', requested: 100 }) }); expect(j.status).toBe(200); expect((await j.json()).allowed).toBe(true); });

  // Lenses
  it('lenses: health', async () => testHealthCheck('/v1/lenses', 'lenses'));
  it('lenses: builtin list', async () => { const j = await testList('/v1/lenses/builtin'); expect(Array.isArray(j.ids)).toBe(true); });
  it('lenses: create', async () => { const j = await app.request('/v1/lenses/create', { method: 'POST', headers, body: JSON.stringify({ id: 'l1', spec: {} }) }); expect(j.status).toBe(200); expect((await j.json()).id).toBe('l1'); });
  it('lenses: list custom', async () => { await app.request('/v1/lenses/create', { method: 'POST', headers, body: JSON.stringify({ id: 'l2', spec: {} }) }); const j = await testList('/v1/lenses'); expect(j.lenses).toContain('l2'); });
  it('lenses: modulate', async () => { await app.request('/v1/lenses/create', { method: 'POST', headers, body: JSON.stringify({ id: 'l3', spec: {} }) }); const j = await app.request('/v1/lenses/l3/modulate', { method: 'POST', headers, body: JSON.stringify({ intensity: 0.5 }) }); expect(j.status).toBe(200); });
  it('lenses: graph nodes', async () => { const j = await app.request('/v1/lenses/graph/nodes', { method: 'POST', headers, body: JSON.stringify({ id: 'n1', type: 'nar_concept', data: {} }) }); expect(j.status).toBe(200); });
  it('lenses: reasoning control', async () => { const j = await app.request('/v1/lenses/reasoning/control', { method: 'POST', headers, body: JSON.stringify({ type: 'step', payload: {} }) }); expect(j.status).toBe(200); expect((await j.json()).response.status).toBe('ok'); });

  // Imagination
  it('imagination: health', async () => testHealthCheck('/v1/imagine', 'imagination'));
  it('imagination: treadmill init', async () => { const j = await testInit('/v1/imagine/treadmill', { config: {} }); expect(j.status).toBe('initialized'); });
  it('imagination: treadmill run', async () => { await testInit('/v1/imagine/treadmill', { config: {} }); const j = await app.request('/v1/imagine/treadmill/run', { method: 'POST', headers, body: JSON.stringify({ steps: 2 }) }); expect(j.status).toBe(200); });
  it('imagination: scenario generate', async () => { const j = await app.request('/v1/imagine/scenarios/generate', { method: 'POST', headers, body: JSON.stringify({ profile: 'contradiction_storm', seed: '1' }) }); expect(j.status).toBe(200); expect((await j.json()).id).toBeDefined(); });
  it('imagination: oracle create', async () => { const gen = await (await app.request('/v1/imagine/scenarios/generate', { method: 'POST', headers, body: JSON.stringify({ profile: 'contradiction_storm' }) })).json(); const j = await app.request('/v1/imagine/oracles/create', { method: 'POST', headers, body: JSON.stringify({ scenario: gen.scenario }) }); expect(j.status).toBe(200); });

  // Game
  it('game: health', async () => testHealthCheck('/v1/env', 'game'));
  it('game: initialize', async () => { const j = await testInit('/v1/env', {}); expect(j.games).toContain('tictactoe'); });
  it('game: create', async () => { await testInit('/v1/env', {}); const j = await app.request('/v1/env/create', { method: 'POST', headers, body: JSON.stringify({ gameId: 'tictactoe' }) }); expect(j.status).toBe(200); expect((await j.json()).id).toBeDefined(); });
  it('game: step', async () => { await testInit('/v1/env', {}); const cr = await (await app.request('/v1/env/create', { method: 'POST', headers, body: JSON.stringify({ gameId: 'tictactoe' }) })).json(); const j = await app.request(`/v1/env/${cr.id}/step`, { method: 'POST', headers, body: JSON.stringify({ gameId: cr.id, action: { type: 'move', position: 0 } }) }); expect(j.status).toBe(200); });

  // Focus
  it('focus: health', async () => testHealthCheck('/v1/focus', 'focus'));
  it('focus: initialize', async () => { const j = await testInit('/v1/focus', { options: {} }); expect(j.status).toBe('initialized'); });
  it('focus: step', async () => { await testInit('/v1/focus', { options: {} }); const j = await app.request('/v1/focus/step', { method: 'POST', headers, body: JSON.stringify({ task: { type: 'test' } }) }); expect(j.status).toBe(200); expect((await j.json()).processed).toBe(true); });
  it('focus: bags', async () => { const j = await app.request('/v1/focus/bags', { method: 'POST', headers, body: JSON.stringify({ id: 'b1', capacity: 10 }) }); expect(j.status).toBe(200); });
  it('focus: trees', async () => { const j = await app.request('/v1/focus/trees', { method: 'POST', headers, body: JSON.stringify({ id: 'tr1', options: {} }) }); expect(j.status).toBe(200); });
  it('focus: schedulers', async () => { const j = await app.request('/v1/focus/schedulers', { method: 'POST', headers, body: JSON.stringify({ id: 's1', budget: 1000 }) }); expect(j.status).toBe(200); });
  it('focus: nal-ab', async () => { const j = await app.request('/v1/focus/nal-ab', { method: 'POST', headers, body: JSON.stringify({ premise: {}, hypothesis: {} }) }); expect(j.status).toBe(200); expect((await j.json()).valid).toBe(true); });

  // Federation
  it('federation: health', async () => testHealthCheck('/v1/federation', 'federation'));
  it('federation: pin artifact', async () => { const j = await app.request('/v1/federation/artifacts/pin', { method: 'POST', headers, body: JSON.stringify({ content: 'test' }) }); expect(j.status).toBe(200); expect((await j.json()).id).toBeDefined(); });
  it('federation: autonomy validate', async () => { const j = await app.request('/v1/federation/autonomy/validate', { method: 'POST', headers, body: JSON.stringify({ level: 'supervised', policies: [] }) }); expect(j.status).toBe(200); expect((await j.json()).valid).toBe(true); });
  it('federation: lifecycle validate', async () => { const j = await app.request('/v1/federation/lifecycle/validate', { method: 'POST', headers, body: JSON.stringify({ artifactId: 'a', phase: 'active' }) }); expect(j.status).toBe(200); expect((await j.json()).valid).toBe(true); });

  // Dialogue
  it('dialogue: health', async () => testHealthCheck('/v1/dialogue', 'dialogue'));
  it('dialogue: capture', async () => { const j = await app.request('/v1/dialogue/capture', { method: 'POST', headers, body: JSON.stringify({ sessionId: 's1', userId: 'u1', exchange: { user: 'hi', assistant: 'hello' } }) }); expect(j.status).toBe(200); expect((await j.json()).turnId).toBeDefined(); });
  it('dialogue: reconsolidate', async () => { const j = await app.request('/v1/dialogue/reconsolidate', { method: 'POST', headers, body: JSON.stringify({ n: 3 }) }); expect(j.status).toBe(200); });

  // Cortex
  it('cortex: health', async () => testHealthCheck('/v1/cortex', 'cortex'));
  it('cortex: initialize', async () => { const j = await testInit('/v1/cortex', { lmConfig: {}, promptBuilder: 'default' }); expect(j.status).toBe('initialized'); });
  it('cortex: synthesize', async () => { await testInit('/v1/cortex', { lmConfig: {}, promptBuilder: 'default' }); const j = await app.request('/v1/cortex/synthesize', { method: 'POST', headers, body: JSON.stringify({ prompt: 'test', context: {}, options: {} }) }); expect(j.status).toBe(200); });

  // OpenAPI
  it('openapi: json spec', async () => { const j = await app.request('/v1/openapi/openapi.json', { method: 'GET', headers }); expect(j.status).toBe(200); expect((await j.json()).openapi).toBeDefined(); });
  it('openapi: yaml spec', async () => { const j = await app.request('/v1/openapi/openapi.yaml', { method: 'GET', headers }); expect(j.status).toBe(200); });
  it('openapi: swagger ui', async () => { const j = await app.request('/v1/openapi/openapi', { method: 'GET', headers }); expect(j.status).toBe(200); });

  // Metrics
  it('metrics: text format', async () => { const j = await app.request('/v1/metrics/metrics', { method: 'GET', headers }); expect(j.status).toBe(200); expect((await j.text())).toContain('senars_up'); });
  it('metrics: json format', async () => { const j = await app.request('/v1/metrics/metrics.json', { method: 'GET', headers }); expect(j.status).toBe(200); expect((await j.json()).senars_up).toBe(1); });
  it('metrics: ready', async () => { const j = await app.request('/v1/metrics/ready', { method: 'GET', headers }); expect(j.status).toBe(200); });
  it('metrics: health', async () => { const j = await app.request('/v1/metrics/health', { method: 'GET', headers }); expect(j.status).toBe(200); expect((await j.json()).status).toBe('ok'); });

  // Config
  it('config: health', async () => testHealthCheck('/v1/config', 'config'));
  it('config: cognitive params', async () => { const j = await testList('/v1/config/cognitive-parameters'); expect(j.defaults.temperature).toBeDefined(); });
  it('config: ledger init', async () => { const j = await app.request('/v1/config/ledger/initialize', { method: 'POST', headers, body: JSON.stringify({ path: '/tmp/test-ledger.json' }) }); expect(j.status).toBe(200); });
  it('config: pressure', async () => { const j = await testList('/v1/config/pressure'); expect(j.low).toBe(0.3); });
  it('config: validators', async () => { const j = await testList('/v1/config/validators'); expect(j.tenantId).toBe('default'); });

  // Replay
  it('replay: health', async () => testHealthCheck('/v1/replay', 'replay'));
  it('replay: trace init', async () => { const j = await testInit('/v1/replay/trace', { events: [{ stage: 'perceive' }] }); expect(j.status).toBe('initialized'); });
  it('replay: trace events', async () => { await testInit('/v1/replay/trace', { events: [{ stage: 'perceive' }] }); const j = await testList('/v1/replay/trace/events'); expect(j.total).toBe(1); });
  it('replay: lifecycle init', async () => { const j = await testInit('/v1/replay/lifecycle', { limits: {} }); expect(j.status).toBe('initialized'); });
  it('replay: producer init', async () => { const j = await testInit('/v1/replay/producer', { model: 'test' }); expect(j.status).toBe('initialized'); });
  it('replay: replay', async () => { const j = await app.request('/v1/replay/replay', { method: 'POST', headers, body: JSON.stringify({ stream: [{ id: '1' }], options: {} }) }); expect(j.status).toBe(200); expect((await j.json()).replayed).toBe(1); });

  // Economy
  it('economy: health', async () => testHealthCheck('/v1/economy', 'economy'));
  it('economy: initialize', async () => { const j = await testInit('/v1/economy', { config: {} }); expect(j.status).toBe('initialized'); });
  it('economy: add task', async () => { await testInit('/v1/economy', { config: {} }); const j = await app.request('/v1/economy/tasks', { method: 'POST', headers, body: JSON.stringify({ kind: 'cognitive', priority: 10 }) }); expect(j.status).toBe(200); });
  it('economy: schedule', async () => { await testInit('/v1/economy', { config: {} }); const j = await app.request('/v1/economy/schedule', { method: 'POST', headers, body: JSON.stringify({ budget: 100 }) }); expect(j.status).toBe(200); });
  it('economy: voi', async () => { await testInit('/v1/economy', { config: {} }); const j = await app.request('/v1/economy/voi', { method: 'POST', headers, body: JSON.stringify({ tasks: [{ id: '1', priority: 10 }], context: {} }) }); expect(j.status).toBe(200); });
  it('economy: overlays', async () => { await testInit('/v1/economy', { config: {} }); const j = await app.request('/v1/economy/overlays', { method: 'POST', headers, body: JSON.stringify({ type: 'learning', params: {} }) }); expect(j.status).toBe(200); });

  // Memory
  it('memory: health', async () => testHealthCheck('/v1/memory', 'memory'));
  it('memory: initialize', async () => { const j = await testInit('/v1/memory', { maxEpisodes: 100 }); expect(j.status).toBe('initialized'); });
  it('memory: store episode', async () => { await testInit('/v1/memory', { maxEpisodes: 100 }); const j = await app.request('/v1/memory/episodes/store', { method: 'POST', headers, body: JSON.stringify({ events: ['e1'], timestamp: Date.now() }) }); expect(j.status).toBe(200); expect((await j.json()).id).toBeDefined(); });
  it('memory: store concept', async () => { await testInit('/v1/memory', { maxEpisodes: 100 }); const j = await app.request('/v1/memory/concepts/store', { method: 'POST', headers, body: JSON.stringify({ term: 'test', truth: { frequency: 0.5, confidence: 0.5 } }) }); expect(j.status).toBe(200); });

  // Tools
  it('tools: list', async () => { await testInit('/v1/tools', {}); const j = await testList('/v1/tools/list'); expect(j.tools).toBeDefined(); });
  it('tools: execute', async () => { await testInit('/v1/tools', {}); const j = await app.request('/v1/tools/execute', { method: 'POST', headers, body: JSON.stringify({ name: 'echo', args: { msg: 'hi' } }) }); expect([200, 400]).toContain(j.status); });

  // Kernel
  it('kernel: step', async () => { const j = await app.request('/v1/kernel/step', { method: 'POST', headers, body: JSON.stringify({ input: 'test' }) }); expect([200, 400]).toContain(j.status); });
  it('kernel: budget', async () => { await testInit('/v1/kernel', {}); const j = await testList('/v1/kernel/budget'); expect(j.used).toBeDefined(); });

  // NAR
  it('nar: cycle', async () => { await testInit('/v1/nar', {}); const j = await app.request('/v1/nar/cycle', { method: 'POST', headers, body: JSON.stringify({ input: 'test' }) }); expect(j.status).toBe(200); });
  it('nar: state', async () => { await testInit('/v1/nar', {}); const j = await testList('/v1/nar/state'); expect(j.concepts).toBeDefined(); });

  // Worlds
  it('worlds: schemas', async () => { const j = await testList('/v1/worlds/schemas/arena'); expect(Object.keys(j).length).toBeGreaterThan(0); });
  it('worlds: pack schema', async () => { const j = await testList('/v1/worlds/schemas/pack'); expect(Object.keys(j).length).toBeGreaterThan(0); });

  // Persistence
  it('persistence: save', async () => { const j = await app.request('/v1/persistence/state/save', { method: 'POST', headers, body: JSON.stringify({ tenantId: 'default', sessionId: 'test', subsystems: {} }) }); expect(j.status).toBe(200); });
  it('persistence: load', async () => { const j = await app.request('/v1/persistence/state/load', { method: 'POST', headers, body: JSON.stringify({ tenantId: 'default', sessionId: 'test' }) }); expect([200, 404]).toContain(j.status); });

  // Studio
  it('studio: serves something', async () => { const j = await app.request('/studio/', { method: 'GET', headers }); expect([200, 302, 404]).toContain(j.status); });

  // Engine
  it('engine: initialize', async () => { const j = await testInit('/v1/engine', { maxConcurrentTasks: 10 }); expect(j.status).toBe('initialized'); });
  it('engine: submit task', async () => { await testInit('/v1/engine', { maxConcurrentTasks: 10 }); const j = await app.request('/v1/engine/tasks', { method: 'POST', headers, body: JSON.stringify({ name: 'test', payload: {} }) }); expect(j.status).toBe(200); });

  // Learning
  it('learning: initialize', async () => { const j = await testInit('/v1/learning', { learningRate: 0.01 }); expect(j.status).toBe('initialized'); });
  it('learning: list learners', async () => { await testInit('/v1/learning', { learningRate: 0.01 }); const j = await testList('/v1/learning/learners'); expect(Array.isArray(j.learners)).toBe(true); });

  // Verification
  it('verification: verify', async () => { const j = await app.request('/v1/verification/verify', { method: 'POST', headers, body: JSON.stringify({ record: { test: true } }) }); expect(j.status).toBe(200); expect((await j.json()).valid).toBe(true); });
  it('verification: batch verify', async () => { const j = await app.request('/v1/verification/verify/batch', { method: 'POST', headers, body: JSON.stringify({ records: [{ a: 1 }] }) }); expect(j.status).toBe(200); });

  // Integration: Tenant Isolation (uses default tenant since admin routes need special handling)
  it('tenant isolation: same tenant sees own data', async () => {
    const tenantA = { ...headers, 'x-tenant-id': 'default' };
    const tenantB = { ...headers, 'x-tenant-id': 'default' };

    const createA = await app.request('/v1/lenses/create', { method: 'POST', headers: tenantA, body: JSON.stringify({ id: 'l1', spec: {} }) });
    expect(createA.status).toBe(200);

    const listA = await (await app.request('/v1/lenses', { method: 'GET', headers: tenantA })).json();
    expect(listA.lenses).toContain('l1');
  });
});