import { routes, type RouteDefinition } from './routes';
import type { ClientConfig, TenantConfig, Tenant, CognitiveState, CheckpointMetadata, PersistenceOptions } from './schemas';

export interface FetchOptions {
  method: string;
  path: string;
  params?: Record<string, string>;
  query?: Record<string, string>;
  body?: unknown;
  headers?: Record<string, string>;
}

export function buildUrl(config: ClientConfig, route: RouteDefinition, params?: Record<string, string>): string {
  const baseUrl = config.url.replace(/\/$/, '');
  let path: string = route.path;

  if (params) {
    for (const [key, value] of Object.entries(params)) {
      path = path.replace(`:${key}`, encodeURIComponent(value));
    }
  }

  let url = `${baseUrl}${path}`;

  if (route.query && route.query !== undefined) {
    // Query params are passed at call time
  }

  return url;
}

export function buildFetchOptions(config: ClientConfig, route: RouteDefinition, options: {
  params?: Record<string, string>;
  query?: Record<string, string | undefined>;
  body?: unknown;
  headers?: Record<string, string>;
}): RequestInit {
  const headers: Record<string, string> = {
    'Authorization': `Bearer ${config.apiKey}`,
    'Content-Type': 'application/json',
    ...options.headers
  };

  if (config.tenantId) headers['X-Tenant-ID'] = config.tenantId;
  if (config.sessionId) headers['X-Session-ID'] = config.sessionId;

  const init: RequestInit = {
    method: route.method.toUpperCase(),
    headers
  };

  if (options.body !== undefined && route.method !== 'get') {
    init.body = JSON.stringify(options.body);
  }

  return init;
}

export async function fetchTyped<T>(
  config: ClientConfig,
  routeName: string,
  options: {
    params?: Record<string, string>;
    query?: Record<string, string | undefined>;
    body?: unknown;
    headers?: Record<string, string>;
  } = {}
): Promise<T> {
  const route = routes[routeName as keyof typeof routes] as RouteDefinition;
  let url = buildUrl(config, route, options.params);

  if (options.query) {
    const searchParams = new URLSearchParams();
    for (const [key, value] of Object.entries(options.query)) {
      if (value !== undefined) {
        searchParams.append(key, value);
      }
    }
    const queryString = searchParams.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }

  const init = buildFetchOptions(config, route, options);
  const response = await fetch(url, init);

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`HTTP ${response.status}: ${error}`);
  }

  const contentType = response.headers.get('content-type');
  if (contentType?.includes('application/json')) {
    return response.json() as Promise<T>;
  }
  return response.text() as Promise<T>;
}

export function createTypedClient(config: ClientConfig) {
  return {
    // Core
    health: () => fetchTyped<{ healthy: boolean; version: string; uptime: number }>(config, 'health'),
    ready: () => fetchTyped<{ ready: boolean; capabilities: Array<{ healthy: boolean; name: string }> }>(config, 'ready'),
    capabilities: () => fetchTyped<{ capabilities: Array<{ healthy: boolean; name: string; message?: string }> }>(config, 'capabilities'),

    // Chat
    chat: (messages: any[], tools?: any[], model?: string) =>
      fetchTyped<{ response: string }>(config, 'chat', { body: { messages, tools, model, stream: false } }),

    // Tools
    tool: (name: string, args: Record<string, unknown>) =>
      fetchTyped<{ result: string; args: Record<string, unknown> }>(config, 'toolExecute', { params: { name }, body: args }),

    // State
    saveState: (body?: unknown) => fetchTyped<{ state: Record<string, unknown>; timestamp: number }>(config, 'stateSave', { body }),
    loadState: (body?: unknown) => fetchTyped<{ success: boolean }>(config, 'stateLoad', { body }),

    // Admin - Tenants
    listTenants: () => fetchTyped<{ tenants: Tenant[] }>(config, 'tenantsList'),
    createTenant: (tenantConfig: TenantConfig) => fetchTyped<Tenant>(config, 'tenantCreate', { body: tenantConfig }),
    getTenant: (id: string) => fetchTyped<Tenant | null>(config, 'tenantGet', { params: { id } }),
    updateTenant: (id: string, tenantConfig: Partial<TenantConfig>) => fetchTyped<Tenant>(config, 'tenantUpdate', { params: { id }, body: tenantConfig }),
    deleteTenant: (id: string) => fetchTyped<{ success: boolean }>(config, 'tenantDelete', { params: { id } }),
    getTenantContext: (id: string) => fetchTyped<{ tenantId: string; quotas: TenantConfig['quotas']; namespacePrefix: string } | null>(config, 'tenantContext', { params: { id } }),
    getTenantStats: (id: string) => fetchTyped<{ stats: Tenant['stats']; quotas: TenantConfig['quotas']; usagePercent: Record<string, number> } | null>(config, 'tenantStats', { params: { id } }),
    checkQuota: (tenantId: string, resource: string, requested: number) =>
      fetchTyped<{ allowed: boolean }>(config, 'quotaCheck', { body: { tenantId, resource, requested } }),

    // Persistence
    savePersistence: (tenantId: string, sessionId: string, subsystems: Record<string, unknown>, opts?: any) =>
      fetchTyped<{ state: CognitiveState; metadata: CheckpointMetadata }>(config, 'persistenceSave', { body: { tenantId, sessionId, subsystems, ...opts } }),
    loadPersistence: (tenantId: string, sessionId: string, opts?: any) =>
      fetchTyped<CognitiveState | null>(config, 'persistenceLoad', { body: { tenantId, sessionId, ...opts } }),
    listCheckpoints: (tenantId: string, sessionId?: string) =>
      fetchTyped<Array<{ type: string; version: number; timestamp: number; file: string }>>(config, 'persistenceCheckpoints', { query: { tenantId, sessionId } }),
    getCheckpoint: (tenantId: string, sessionId: string, version: number) =>
      fetchTyped<CognitiveState | null>(config, 'persistenceCheckpoint', { params: { version: String(version) }, query: { tenantId, sessionId } }),

    // Metrics
    getMetrics: () => fetchTyped<string>(config, 'metrics'),
    getMetricsJson: () => fetchTyped<Record<string, unknown>>(config, 'metricsJson'),

    // OpenAPI
    getOpenApiJson: () => fetchTyped<Record<string, unknown>>(config, 'openapiJson'),
    getOpenApiYaml: () => fetchTyped<string>(config, 'openapiYaml'),

    // Capabilities
    dialogueCapture: (body: unknown) => fetchTyped<{ turnId: string }>(config, 'dialogueCapture', { body }),
    narInitialize: (body?: unknown) => fetchTyped<{ status: string }>(config, 'narInitialize', { body }),
    kernelInitialize: (body?: unknown) => fetchTyped<{ status: string }>(config, 'kernelInitialize', { body }),
    memoryInitialize: (body?: unknown) => fetchTyped<{ status: string }>(config, 'memoryInitialize', { body }),
    toolsInitialize: () => fetchTyped<{ status: string }>(config, 'toolsInitialize'),
    toolsExecute: (name: string, args: Record<string, unknown>) =>
      fetchTyped<{ success: boolean; result?: unknown; error?: string }>(config, 'toolsExecute', { body: { name, args } }),
    economyInitialize: (body?: unknown) => fetchTyped<{ status: string }>(config, 'economyInitialize', { body }),
    focusInitialize: (body?: unknown) => fetchTyped<{ status: string }>(config, 'focusInitialize', { body }),
    federationArtifactsPin: (content: string, metadata?: Record<string, unknown>) =>
      fetchTyped<{ status: string }>(config, 'federationArtifactsPin', { body: { content, metadata } }),
    imaginationTreadmillInitialize: (body?: unknown) => fetchTyped<{ status: string }>(config, 'imaginationTreadmillInitialize', { body }),
    lensesBuiltin: () => fetchTyped<Record<string, unknown>>(config, 'lensesBuiltin'),
    cortexInitialize: (body?: unknown) => fetchTyped<{ status: string }>(config, 'cortexInitialize', { body }),
    replayTraceInitialize: (body?: unknown) => fetchTyped<{ status: string }>(config, 'replayTraceInitialize', { body }),
    configLoad: (body?: unknown) => fetchTyped<Record<string, unknown>>(config, 'configLoad', { body })
  };
}