import { Hono } from 'hono';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { checkAllCapabilitiesHealth } from '../routes';

let metricsServerStarted = false;
let cognitiveStateUpdateInterval: ReturnType<typeof setInterval> | null = null;

async function getMetricsAsText(): Promise<string> {
  return `# HELP senars_up Senars server up
# TYPE senars_up gauge
senars_up 1
# HELP senars_requests_total Total requests
# TYPE senars_requests_total counter
senars_requests_total 0
`;
}

async function getMetricsAsJson(): Promise<any> {
  return { senars_up: 1, senars_requests_total: 0 };
}

async function startMetricsServer(options?: any): Promise<void> {
  return Promise.resolve();
}

async function stopMetricsServer(): Promise<void> {
  return Promise.resolve();
}

function updateCognitiveStateMetrics(state: any): void { }

export function createMetricsRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const metrics = new Hono();

      metrics.get('/metrics', async (c) => {
        const accept = c.req.header('Accept') || '';
        if (accept.includes('application/json')) {
          const metricsJson = await getMetricsAsJson();
          return c.json(metricsJson);
        }
        const metricsText = await getMetricsAsText();
        return c.text(metricsText, 200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
      });

      metrics.get('/metrics.json', async (c) => {
        const metricsJson = await getMetricsAsJson();
        return c.json(metricsJson);
      });

      metrics.get('/ready', async (c) => {
        const capabilityHealth = await checkAllCapabilitiesHealth();
        const healthyCount = capabilityHealth.filter(h => h.healthy).length;
        const allHealthy = capabilityHealth.every(h => h.healthy);
        
        return c.json({
          status: allHealthy ? 'ready' : 'degraded',
          timestamp: Date.now(),
          checks: {
            metrics: true,
            capabilities: capabilityHealth.length,
            healthyCapabilities: healthyCount,
            capabilityDetails: capabilityHealth,
          },
        }, allHealthy ? 200 : 503);
      });

      metrics.get('/health', async (c) => {
        return c.json({ status: 'ok', timestamp: Date.now(), uptime: process.uptime() });
      });

      metrics.post('/cognitive-state/start', async (c) => {
        if (cognitiveStateUpdateInterval) return c.json({ status: 'already_running' });
        const body = await c.req.json().catch(() => ({ intervalMs: 10000 }));
        const { intervalMs } = body;
        cognitiveStateUpdateInterval = setInterval(() => {
          updateCognitiveStateMetrics({
            beliefCount: 0,
            goalCount: 0,
            drives: { competence: 0.5, coherence: 0.5, autonomy: 0.5 },
            focusWeights: {},
            activeCycles: 0,
            activeTasks: {}
          });
        }, intervalMs);
        return c.json({ status: 'started', intervalMs });
      });

      metrics.post('/cognitive-state/stop', async (c) => {
        if (cognitiveStateUpdateInterval) {
          clearInterval(cognitiveStateUpdateInterval);
          cognitiveStateUpdateInterval = null;
        }
        return c.json({ status: 'stopped' });
      });

      metrics.post('/server/start', async (c) => {
        if (metricsServerStarted) return c.json({ status: 'already_running' });
        const options = await c.req.json().catch(() => ({}));
        await startMetricsServer(options);
        metricsServerStarted = true;
        return c.json({ status: 'started', port: options.port ?? 9090 });
      });

      metrics.post('/server/stop', async (c) => {
        if (!metricsServerStarted) return c.json({ status: 'not_running' });
        await stopMetricsServer();
        metricsServerStarted = false;
        return c.json({ status: 'stopped' });
      });

      app.route('/v1/metrics', metrics);
    }
  };
}