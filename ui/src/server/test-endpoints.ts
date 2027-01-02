import type { IncomingMessage, ServerResponse } from 'node:http';
import { envBool } from '@senars/config/env';
import type { Agent, CognitiveEvent, GraphNodeData } from '@senars/core';
import { asBeliefTruth } from '@senars/terms/truth';
import { splitLines } from '@senars/util/text';
import type { BackendRegistry } from './backends/registry';
import { narOf, pathOf, readJson, sendJson } from './http-utils';
import { scenarioById, scenarioIds, type Scenario } from './scenarios';
import { testState } from './server-utils';
import type { GraphEdge, UnifiedGraphProjection } from './UnifiedGraphProjection';

const TEST_ENDPOINTS = envBool('SENARS_TEST_ENDPOINTS', process.env.NODE_ENV !== 'production');

/** Server-side handles the deterministic test endpoints drive. */
export type TestEndpointsContext = {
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

export async function handleTestEndpoints(
  req: IncomingMessage,
  res: ServerResponse,
  ctx: TestEndpointsContext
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
