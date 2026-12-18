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
  deleteTenant(id: string): Promise<void>;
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
  const tenantId = options.tenantId;
  const sessionId = options.sessionId;

  const contractClient = createTypedClient({ url: baseUrl, apiKey, tenantId, sessionId });

  const adminClient: AdminClient = {
    async listTenants() {
      return contractClient.listTenants();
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
      return contractClient.savePersistence(tenantId || 'default', sessionId || 'default', subsystems, options);
    },
    async loadState(options = {}) {
      return contractClient.loadPersistence(tenantId || 'default', sessionId || 'default', options);
    },
    async listCheckpoints() {
      return contractClient.listCheckpoints(tenantId || 'default', sessionId);
    },
    async getCheckpoint(version) {
      return contractClient.getCheckpoint(tenantId || 'default', sessionId || 'default', version);
    }
  };

  return {
    tenantId,
    sessionId,
    async *chat(messages: ChatMessage[]) {
      yield* chatStream(transport, messages);
    },
    async save() {
      const res = await fetch(`${baseUrl}/v1/state/save`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiKey}` }
      });
      if (!res.ok) throw new Error(`Failed to save state: ${res.status}`);
      return res.json();
    },
    async load(state: CognitiveState) {
      const res = await fetch(`${baseUrl}/v1/state/load`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify(state)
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