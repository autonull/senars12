import type {
  ChatMessage,
  ChatChunk,
  ToolResult,
  TenantConfig,
  Tenant,
  CognitiveState,
  PersistenceOptions,
  CheckpointMetadata,
  ClientConfig
} from '@senars/contract';

export type {
  ChatMessage,
  ChatChunk,
  ToolResult,
  TenantConfig,
  Tenant,
  CognitiveState,
  PersistenceOptions,
  CheckpointMetadata,
  ClientConfig
} from '@senars/contract';

import { TransportManager, WebSocketTransport, HttpTransport, chatStream, toolCall } from './transport';
export { TransportManager, WebSocketTransport, HttpTransport, chatStream, toolCall } from './transport';

import { createTypedClient, type FetchOptions } from '@senars/contract/client';

export interface CreateClientOptions {
  url: string;
  apiKey: string;
  tenantId?: string;
  sessionId?: string;
  timeout?: number;
}

export interface AdminClient {
  listTenants(): Promise<Tenant[]>;
  createTenant(config: TenantConfig): Promise<Tenant>;
  getTenant(id: string): Promise<Tenant | null>;
  updateTenant(id: string, config: Partial<TenantConfig>): Promise<Tenant>;
  deleteTenant(id: string): Promise<{ success: boolean }>;
  getTenantContext(id: string): Promise<{ tenantId: string; quotas: TenantConfig['quotas']; namespacePrefix: string } | null>;
  checkQuota(tenantId: string, resource: keyof TenantConfig['quotas'], requested: number): Promise<{ allowed: boolean }>;
  getTenantStats(id: string): Promise<{ stats: Tenant['stats']; quotas: TenantConfig['quotas']; usagePercent: Record<string, number> } | null>;
}

export interface PersistenceClient {
  saveState(subsystems: Record<string, unknown>, options?: PersistenceOptions): Promise<{ state: CognitiveState; metadata: CheckpointMetadata }>;
  loadState(options?: PersistenceOptions): Promise<CognitiveState | null>;
  listCheckpoints(): Promise<Array<{ type: string; version: number; timestamp: number; file: string }>>;
  getCheckpoint(version: number): Promise<CognitiveState | null>;
}

export interface Client {
  chat(messages: ChatMessage[]): AsyncIterable<ChatChunk>;
  save(): Promise<CognitiveState>;
  load(state: CognitiveState): Promise<void>;
  persistence?: PersistenceClient;
  admin?: AdminClient;
  tenantId?: string;
  sessionId?: string;
  close(): Promise<void>;
}

export async function createClient(options: CreateClientOptions): Promise<Client> {
  const transport = new TransportManager({ url: options.url, apiKey: options.apiKey });
  await transport.connect();

  const baseUrl = options.url;
  const apiKey = options.apiKey;
  const tenantId = options.tenantId || 'default';
  const sessionId = options.sessionId || 'default';

  const contractClient = createTypedClient({ url: baseUrl, apiKey, tenantId, sessionId });

  const adminClient: AdminClient = {
    async listTenants() {
      const result = await contractClient.listTenants();
      return result.tenants;
    },
    async createTenant(tenantConfig) {
      return contractClient.createTenant(tenantConfig);
    },
    async getTenant(id) {
      return contractClient.getTenant(id);
    },
    async updateTenant(id, tenantConfig) {
      return contractClient.updateTenant(id, tenantConfig);
    },
    async deleteTenant(id) {
      return contractClient.deleteTenant(id);
    },
    async getTenantContext(id) {
      return contractClient.getTenantContext(id);
    },
    async checkQuota(tenantId, resource, requested) {
      return contractClient.checkQuota(tenantId, resource, requested);
    },
    async getTenantStats(id) {
      return contractClient.getTenantStats(id);
    }
  };

  const persistenceClient: PersistenceClient = {
    async saveState(subsystems, options = {}) {
      return contractClient.savePersistence(tenantId, sessionId, subsystems, options);
    },
    async loadState(options = {}) {
      return contractClient.loadPersistence(tenantId, sessionId, options);
    },
    async listCheckpoints() {
      return contractClient.listCheckpoints(tenantId, sessionId);
    },
    async getCheckpoint(version) {
      return contractClient.getCheckpoint(tenantId, sessionId, version);
    }
  };

  const buildHeaders = (extra: Record<string, string> = {}) => ({
    'Authorization': `Bearer ${apiKey}`,
    'X-Tenant-ID': tenantId,
    'X-Session-ID': sessionId,
    'Content-Type': 'application/json',
    ...extra
  });

  return {
    tenantId,
    sessionId,
    async *chat(messages: ChatMessage[]) {
      yield* chatStream(transport, messages);
    },
    async save() {
      const res = await fetch(`${baseUrl}/v1/persistence/state/save`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({ tenantId, sessionId, subsystems: {} })
      });
      if (!res.ok) throw new Error(`Failed to save state: ${res.status}`);
      const result = await res.json();
      return result.state;
    },
    async load(state: CognitiveState) {
      const res = await fetch(`${baseUrl}/v1/persistence/state/load`, {
        method: 'POST',
        headers: buildHeaders(),
        body: JSON.stringify({ tenantId, sessionId, subsystems: state })
      });
      if (!res.ok) throw new Error(`Failed to load state: ${res.status}`);
    },
    persistence: persistenceClient,
    admin: adminClient,
    async close() {
      await transport.disconnect();
    }
  };
}