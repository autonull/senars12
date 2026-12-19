import { Hono } from 'hono';
import type { CapabilityRoutes, HealthStatus } from '../index';
import { checkAllCapabilitiesHealth } from '../routes';
import { createLogger } from '@senars/util/logger';

const logger = createLogger({ scope: 'server:metrics' });

let metricsServerStarted = false;
let cognitiveStateUpdateInterval: ReturnType<typeof setInterval> | null = null;

const metrics = {
  httpRequestsTotal: 0,
  httpRequestsDuration: new Map<string, number[]>(),
  wsConnectionsActive: 0,
  wsMessagesReceived: 0,
  wsMessagesSent: 0,
  cycleLatencyMs: new Map<string, number[]>(),
  queueDepth: 0,
  tenantCount: 0,
  activeTenants: 0,
  toolsExecuted: 0,
  toolErrors: 0,
  startTime: Date.now(),
};

function recordHttpRequest(method: string, path: string, status: number, durationMs: number): void {
  metrics.httpRequestsTotal++;
  const key = `${method} ${path}`;
  const durations = metrics.httpRequestsDuration.get(key) ?? [];
  durations.push(durationMs);
  if (durations.length > 1000) durations.shift();
  metrics.httpRequestsDuration.set(key, durations);
}

function recordCycleLatency(operation: string, latencyMs: number): void {
  const latencies = metrics.cycleLatencyMs.get(operation) ?? [];
  latencies.push(latencyMs);
  if (latencies.length > 1000) latencies.shift();
  metrics.cycleLatencyMs.set(operation, latencies);
}

export function getMetricsCollector() {
  return {
    recordHttpRequest,
    recordCycleLatency,
    incrementWsConnections: () => metrics.wsConnectionsActive++,
    decrementWsConnections: () => metrics.wsConnectionsActive = Math.max(0, metrics.wsConnectionsActive - 1),
    incrementWsMessagesReceived: () => metrics.wsMessagesReceived++,
    incrementWsMessagesSent: () => metrics.wsMessagesSent++,
    setQueueDepth: (depth: number) => { metrics.queueDepth = depth; },
    setTenantCount: (count: number) => { metrics.tenantCount = count; },
    setActiveTenants: (count: number) => { metrics.activeTenants = count; },
    incrementToolsExecuted: () => metrics.toolsExecuted++,
    incrementToolErrors: () => metrics.toolErrors++,
  };
}

async function getMetricsAsText(): Promise<string> {
  const mem = process.memoryUsage();
  const cpu = process.cpuUsage();
  const uptime = process.uptime();
  
  const lines: string[] = [
    '# HELP senars_up Senars server up',
    '# TYPE senars_up gauge',
    'senars_up 1',
    '',
    '# HELP senars_uptime_seconds Server uptime in seconds',
    '# TYPE senars_uptime_seconds gauge',
    `senars_uptime_seconds ${uptime.toFixed(3)}`,
    '',
    '# HELP senars_memory_bytes Memory usage in bytes',
    '# TYPE senars_memory_bytes gauge',
    `senars_memory_bytes{type="rss"} ${mem.rss}`,
    `senars_memory_bytes{type="heapUsed"} ${mem.heapUsed}`,
    `senars_memory_bytes{type="heapTotal"} ${mem.heapTotal}`,
    `senars_memory_bytes{type="external"} ${mem.external}`,
    '',
    '# HELP senars_cpu_seconds_total CPU usage in seconds',
    '# TYPE senars_cpu_seconds_total counter',
    `senars_cpu_seconds_total{type="user"} ${(cpu.user / 1e6).toFixed(3)}`,
    `senars_cpu_seconds_total{type="system"} ${(cpu.system / 1e6).toFixed(3)}`,
    '',
    '# HELP senars_http_requests_total Total HTTP requests',
    '# TYPE senars_http_requests_total counter',
    `senars_http_requests_total ${metrics.httpRequestsTotal}`,
    '',
    '# HELP senars_http_request_duration_seconds HTTP request duration in seconds',
    '# TYPE senars_http_request_duration_seconds histogram',
  ];

  for (const [key, durations] of metrics.httpRequestsDuration) {
    if (durations.length === 0) continue;
    const sorted = [...durations].sort((a, b) => a - b);
    const sum = sorted.reduce((a, b) => a + b, 0);
    const count = sorted.length;
    const avg = sum / count;
    const p50 = sorted[Math.floor(count * 0.5)];
    const p95 = sorted[Math.floor(count * 0.95)];
    const p99 = sorted[Math.floor(count * 0.99)];
    const max = sorted[count - 1];
    
    const labels = key.replace(/\s+/g, '_').replace(/[^a-zA-Z0-9_]/g, '');
    lines.push(`senars_http_request_duration_seconds_sum{route="${labels}"} ${(sum / 1000).toFixed(6)}`);
    lines.push(`senars_http_request_duration_seconds_count{route="${labels}"} ${count}`);
    lines.push(`senars_http_request_duration_seconds_bucket{route="${labels}",le="0.05"} ${sorted.filter(d => d <= 50).length}`);
    lines.push(`senars_http_request_duration_seconds_bucket{route="${labels}",le="0.1"} ${sorted.filter(d => d <= 100).length}`);
    lines.push(`senars_http_request_duration_seconds_bucket{route="${labels}",le="0.5"} ${sorted.filter(d => d <= 500).length}`);
    lines.push(`senars_http_request_duration_seconds_bucket{route="${labels}",le="1.0"} ${sorted.filter(d => d <= 1000).length}`);
    lines.push(`senars_http_request_duration_seconds_bucket{route="${labels}",le="+Inf"} ${count}`);
  }

  lines.push('');
  lines.push('# HELP senars_ws_connections_active Active WebSocket connections');
  lines.push('# TYPE senars_ws_connections_active gauge');
  lines.push(`senars_ws_connections_active ${metrics.wsConnectionsActive}`);
  lines.push('');
  lines.push('# HELP senars_ws_messages_total Total WebSocket messages');
  lines.push('# TYPE senars_ws_messages_total counter');
  lines.push(`senars_ws_messages_total{direction="received"} ${metrics.wsMessagesReceived}`);
  lines.push(`senars_ws_messages_total{direction="sent"} ${metrics.wsMessagesSent}`);
  lines.push('');
  lines.push('# HELP senars_cycle_latency_seconds Cognitive cycle latency in seconds');
  lines.push('# TYPE senars_cycle_latency_seconds histogram');
  
  for (const [op, latencies] of metrics.cycleLatencyMs) {
    if (latencies.length === 0) continue;
    const sorted = [...latencies].sort((a, b) => a - b);
    const sum = sorted.reduce((a, b) => a + b, 0);
    const count = sorted.length;
    const labels = op.replace(/[^a-zA-Z0-9_]/g, '');
    lines.push(`senars_cycle_latency_seconds_sum{operation="${labels}"} ${(sum / 1000).toFixed(6)}`);
    lines.push(`senars_cycle_latency_seconds_count{operation="${labels}"} ${count}`);
    lines.push(`senars_cycle_latency_seconds_bucket{operation="${labels}",le="0.01"} ${sorted.filter(d => d <= 10).length}`);
    lines.push(`senars_cycle_latency_seconds_bucket{operation="${labels}",le="0.05"} ${sorted.filter(d => d <= 50).length}`);
    lines.push(`senars_cycle_latency_seconds_bucket{operation="${labels}",le="0.1"} ${sorted.filter(d => d <= 100).length}`);
    lines.push(`senars_cycle_latency_seconds_bucket{operation="${labels}",le="0.5"} ${sorted.filter(d => d <= 500).length}`);
    lines.push(`senars_cycle_latency_seconds_bucket{operation="${labels}",le="1.0"} ${sorted.filter(d => d <= 1000).length}`);
    lines.push(`senars_cycle_latency_seconds_bucket{operation="${labels}",le="+Inf"} ${count}`);
  }

  lines.push('');
  lines.push('# HELP senars_queue_depth Current queue depth');
  lines.push('# TYPE senars_queue_depth gauge');
  lines.push(`senars_queue_depth ${metrics.queueDepth}`);
  lines.push('');
  lines.push('# HELP senars_tenants_total Total tenants');
  lines.push('# TYPE senars_tenants_total gauge');
  lines.push(`senars_tenants_total ${metrics.tenantCount}`);
  lines.push('');
  lines.push('# HELP senars_tenants_active Active tenants');
  lines.push('# TYPE senars_tenants_active gauge');
  lines.push(`senars_tenants_active ${metrics.activeTenants}`);
  lines.push('');
  lines.push('# HELP senars_tools_executed_total Total tools executed');
  lines.push('# TYPE senars_tools_executed_total counter');
  lines.push(`senars_tools_executed_total ${metrics.toolsExecuted}`);
  lines.push('');
  lines.push('# HELP senars_tool_errors_total Total tool errors');
  lines.push('# TYPE senars_tool_errors_total counter');
  lines.push(`senars_tool_errors_total ${metrics.toolErrors}`);

  return lines.join('\n') + '\n';
}

async function getMetricsAsJson(): Promise<any> {
  const mem = process.memoryUsage();
  const cpu = process.cpuUsage();
  const uptime = process.uptime();
  
  return {
    senars_up: 1,
    uptime_seconds: uptime,
    memory_bytes: mem,
    cpu_seconds: { user: cpu.user / 1e6, system: cpu.system / 1e6 },
    http_requests_total: metrics.httpRequestsTotal,
    ws_connections_active: metrics.wsConnectionsActive,
    ws_messages_received: metrics.wsMessagesReceived,
    ws_messages_sent: metrics.wsMessagesSent,
    queue_depth: metrics.queueDepth,
    tenants_total: metrics.tenantCount,
    tenants_active: metrics.activeTenants,
    tools_executed: metrics.toolsExecuted,
    tool_errors: metrics.toolErrors,
    http_latency: Object.fromEntries(
      Array.from(metrics.httpRequestsDuration.entries()).map(([key, durations]) => {
        if (durations.length === 0) return [key, null];
        const sorted = [...durations].sort((a, b) => a - b);
        return [key, {
          count: sorted.length,
          avg_ms: sorted.reduce((a, b) => a + b, 0) / sorted.length,
          p50_ms: sorted[Math.floor(sorted.length * 0.5)],
          p95_ms: sorted[Math.floor(sorted.length * 0.95)],
          p99_ms: sorted[Math.floor(sorted.length * 0.99)],
          max_ms: sorted[sorted.length - 1],
        }];
      })
    ),
    cycle_latency: Object.fromEntries(
      Array.from(metrics.cycleLatencyMs.entries()).map(([op, latencies]) => {
        if (latencies.length === 0) return [op, null];
        const sorted = [...latencies].sort((a, b) => a - b);
        return [op, {
          count: sorted.length,
          avg_ms: sorted.reduce((a, b) => a + b, 0) / sorted.length,
          p50_ms: sorted[Math.floor(sorted.length * 0.5)],
          p95_ms: sorted[Math.floor(sorted.length * 0.95)],
          p99_ms: sorted[Math.floor(sorted.length * 0.99)],
          max_ms: sorted[sorted.length - 1],
        }];
      })
    ),
  };
}

async function startMetricsServer(options?: any): Promise<void> {
  return Promise.resolve();
}

async function stopMetricsServer(): Promise<void> {
  return Promise.resolve();
}

function updateCognitiveStateMetrics(state: any): void { 
  if (state.queueDepth !== undefined) metrics.queueDepth = state.queueDepth;
  if (state.activeTenants !== undefined) metrics.activeTenants = state.activeTenants;
}

export function createMetricsRoutes(): CapabilityRoutes {
  return {
    mount(app: Hono) {
      const metricsRoute = new Hono();

      metricsRoute.get('/metrics', async (c) => {
        const accept = c.req.header('Accept') || '';
        if (accept.includes('application/json')) {
          const metricsJson = await getMetricsAsJson();
          return c.json(metricsJson);
        }
        const metricsText = await getMetricsAsText();
        return c.text(metricsText, 200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
      });

      metricsRoute.get('/metrics.json', async (c) => {
        const metricsJson = await getMetricsAsJson();
        return c.json(metricsJson);
      });

      metricsRoute.get('/ready', async (c) => {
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

      metricsRoute.get('/health', async (c) => {
        return c.json({ status: 'ok', timestamp: Date.now(), uptime: process.uptime() });
      });

      metricsRoute.post('/cognitive-state/start', async (c) => {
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

      metricsRoute.post('/cognitive-state/stop', async (c) => {
        if (cognitiveStateUpdateInterval) {
          clearInterval(cognitiveStateUpdateInterval);
          cognitiveStateUpdateInterval = null;
        }
        return c.json({ status: 'stopped' });
      });

      metricsRoute.post('/server/start', async (c) => {
        if (metricsServerStarted) return c.json({ status: 'already_running' });
        const options = await c.req.json().catch(() => ({}));
        await startMetricsServer(options);
        metricsServerStarted = true;
        return c.json({ status: 'started', port: options.port ?? 9090 });
      });

      metricsRoute.post('/server/stop', async (c) => {
        if (!metricsServerStarted) return c.json({ status: 'not_running' });
        await stopMetricsServer();
        metricsServerStarted = false;
        return c.json({ status: 'stopped' });
      });

      app.route('/v1/metrics', metricsRoute);
    }
  };
}