import { routes, type RouteDefinition } from './routes';
import type { ClientConfig } from './schemas';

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
    health: () => fetchTyped(config, 'health'),
    ready: () => fetchTyped(config, 'ready'),
    capabilities: () => fetchTyped(config, 'capabilities'),

    // Chat
    chat: (messages: any[], tools?: any[], model?: string) =>
      fetchTyped(config, 'chat', { body: { messages, tools, model, stream: false } }),

    // Tools
    tool: (name: string, args: Record<string, unknown>) =>
      fetchTyped(config, 'toolExecute', { params: { name }, body: args }),

    // State
    saveState: (body?: unknown) => fetchTyped(config, 'stateSave', { body }),
    loadState: (body?: unknown) => fetchTyped(config, 'stateLoad', { body }),

    // Admin - Tenants
    listTenants: () => fetchTyped(config, 'tenantsList'),
    createTenant: (tenantConfig: any) => fetchTyped(config, 'tenantCreate', { body: tenantConfig }),
    getTenant: (id: string) => fetchTyped(config, 'tenantGet', { params: { id } }),
    updateTenant: (id: string, tenantConfig: any) => {
      const body: Record<string, any> = {};
      if (tenantConfig.profile !== undefined) body.profile = tenantConfig.profile;
      if (tenantConfig.quotas !== undefined) body.quotas = tenantConfig.quotas;
      return fetchTyped(config, 'tenantUpdate', { params: { id }, body });
    },
    deleteTenant: (id: string) => fetchTyped<{ success: boolean }>(config, 'tenantDelete', { params: { id } }),
    getTenantContext: (id: string) => fetchTyped(config, 'tenantContext', { params: { id } }),
    getTenantStats: (id: string) => fetchTyped(config, 'tenantStats', { params: { id } }),
    checkQuota: (tenantId: string, resource: string, requested: number) =>
      fetchTyped(config, 'quotaCheck', { body: { tenantId, resource, requested } }),

    // Persistence
    savePersistence: (tenantId: string, sessionId: string, subsystems: Record<string, unknown>, opts?: any) =>
      fetchTyped(config, 'persistenceSave', { body: { tenantId, sessionId, subsystems, ...opts } }),
    loadPersistence: (tenantId: string, sessionId: string, opts?: any) =>
      fetchTyped(config, 'persistenceLoad', { body: { tenantId, sessionId, ...opts } }),
    listCheckpoints: (tenantId: string, sessionId?: string) =>
      fetchTyped(config, 'persistenceCheckpoints', { query: { tenantId, sessionId } }),
    getCheckpoint: (tenantId: string, sessionId: string, version: number) =>
      fetchTyped(config, 'persistenceCheckpoint', { params: { version: String(version) }, query: { tenantId, sessionId } }),

    // Metrics
    getMetrics: () => fetchTyped(config, 'metrics'),
    getMetricsJson: () => fetchTyped(config, 'metricsJson'),

    // OpenAPI
    getOpenApiJson: () => fetchTyped(config, 'openapiJson'),
    getOpenApiYaml: () => fetchTyped(config, 'openapiYaml'),

    // Capabilities
    dialogueCapture: (body: unknown) => fetchTyped(config, 'dialogueCapture', { body }),
    narInitialize: (body?: unknown) => fetchTyped(config, 'narInitialize', { body }),
    kernelInitialize: (body?: unknown) => fetchTyped(config, 'kernelInitialize', { body }),
    memoryInitialize: (body?: unknown) => fetchTyped(config, 'memoryInitialize', { body }),
    toolsInitialize: () => fetchTyped(config, 'toolsInitialize'),
    toolsExecute: (name: string, args: Record<string, unknown>) =>
      fetchTyped(config, 'toolsExecute', { body: { name, args } }),
    economyInitialize: (body?: unknown) => fetchTyped(config, 'economyInitialize', { body }),
    focusInitialize: (body?: unknown) => fetchTyped(config, 'focusInitialize', { body }),
    federationArtifactsPin: (content: string, metadata?: Record<string, unknown>) =>
      fetchTyped(config, 'federationArtifactsPin', { body: { content, metadata } }),
    imaginationTreadmillInitialize: (body?: unknown) => fetchTyped(config, 'imaginationTreadmillInitialize', { body }),
    lensesBuiltin: () => fetchTyped(config, 'lensesBuiltin'),
    cortexInitialize: (body?: unknown) => fetchTyped(config, 'cortexInitialize', { body }),
    replayTraceInitialize: (body?: unknown) => fetchTyped(config, 'replayTraceInitialize', { body }),
    configLoad: (body?: unknown) => fetchTyped(config, 'configLoad', { body })
  };
}