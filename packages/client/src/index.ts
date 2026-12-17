import type {
  ChatMessage,
  ToolCall,
  ChatChunk,
  ChatChunkType,
  ToolResult,
  ClientConfig,
  CognitiveState,
  TenantConfig,
  Tenant,
  AdminClient,
  Client,
  Transport,
  PersistenceClient,
  PersistenceOptions,
  CheckpointMetadata
} from './types';

export type {
  ChatMessage,
  ToolCall,
  ChatChunk,
  ChatChunkType,
  ToolResult,
  ClientConfig,
  CognitiveState,
  TenantConfig,
  Tenant,
  AdminClient,
  Client,
  Transport,
  PersistenceClient,
  PersistenceOptions,
  CheckpointMetadata
} from './types';

import { TransportManager, WebSocketTransport, HttpTransport, chatStream, toolCall } from './transport';

export { TransportManager, WebSocketTransport, HttpTransport, chatStream, toolCall } from './transport';

export interface CreateClientOptions {
  url: string;
  apiKey: string;
  tenantId?: string;
  sessionId?: string;
  timeout?: number;
}

export async function createClient(options: CreateClientOptions): Promise<Client> {
  const transport = new TransportManager({ url: options.url, apiKey: options.apiKey });
  await transport.connect();

  const baseUrl = options.url;
  const apiKey = options.apiKey;
  const tenantId = options.tenantId;
  const sessionId = options.sessionId;

  const adminClient: AdminClient = {
    async listTenants() {
      const res = await fetch(`${baseUrl}/v1/admin/tenants`, {
        headers: { 'Authorization': `Bearer ${apiKey}` }
      });
      if (!res.ok) throw new Error(`Failed to list tenants: ${res.status}`);
      return res.json();
    },
    async createTenant(config) {
      const res = await fetch(`${baseUrl}/v1/admin/tenants`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify(config)
      });
      if (!res.ok) throw new Error(`Failed to create tenant: ${res.status}`);
      return res.json();
    },
    async getTenant(id) {
      const res = await fetch(`${baseUrl}/v1/admin/tenants/${id}`, {
        headers: { 'Authorization': `Bearer ${apiKey}` }
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Failed to get tenant: ${res.status}`);
      return res.json();
    },
    async updateTenant(id, config) {
      const res = await fetch(`${baseUrl}/v1/admin/tenants/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify(config)
      });
      if (!res.ok) throw new Error(`Failed to update tenant: ${res.status}`);
      return res.json();
    },
    async deleteTenant(id) {
      const res = await fetch(`${baseUrl}/v1/admin/tenants/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${apiKey}` }
      });
      if (!res.ok) throw new Error(`Failed to delete tenant: ${res.status}`);
    },
    async getTenantContext(id) {
      const res = await fetch(`${baseUrl}/v1/admin/tenants/${id}/context`, {
        headers: { 'Authorization': `Bearer ${apiKey}` }
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Failed to get tenant context: ${res.status}`);
      return res.json();
    },
    async checkQuota(tenantId, resource, requested) {
      const res = await fetch(`${baseUrl}/v1/admin/tenants/quota/check`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({ tenantId, resource, requested })
      });
      if (!res.ok) throw new Error(`Failed to check quota: ${res.status}`);
      return res.json();
    },
    async getTenantStats(id) {
      const res = await fetch(`${baseUrl}/v1/admin/tenants/${id}/stats`, {
        headers: { 'Authorization': `Bearer ${apiKey}` }
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Failed to get tenant stats: ${res.status}`);
      return res.json();
    }
  };

  const persistenceClient: PersistenceClient = {
    async saveState(subsystems, options = {}) {
      const res = await fetch(`${baseUrl}/v1/persistence/state/save`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          tenantId: tenantId || 'default',
          sessionId: sessionId || 'default',
          subsystems,
          ...options
        })
      });
      if (!res.ok) throw new Error(`Failed to save state: ${res.status}`);
      return res.json();
    },
    async loadState(options = {}) {
      const res = await fetch(`${baseUrl}/v1/persistence/state/load`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          tenantId: tenantId || 'default',
          sessionId: sessionId || 'default',
          ...options
        })
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Failed to load state: ${res.status}`);
      const { state } = await res.json();
      return state;
    },
    async listCheckpoints() {
      const params = new URLSearchParams();
      if (tenantId) params.set('tenantId', tenantId);
      if (sessionId) params.set('sessionId', sessionId);
      const res = await fetch(`${baseUrl}/v1/persistence/state/checkpoints?${params}`, {
        headers: { 'Authorization': `Bearer ${apiKey}` }
      });
      if (!res.ok) throw new Error(`Failed to list checkpoints: ${res.status}`);
      return res.json();
    },
    async getCheckpoint(version) {
      const params = new URLSearchParams();
      if (tenantId) params.set('tenantId', tenantId);
      if (sessionId) params.set('sessionId', sessionId);
      const res = await fetch(`${baseUrl}/v1/persistence/state/checkpoints/${version}?${params}`, {
        headers: { 'Authorization': `Bearer ${apiKey}` }
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Failed to get checkpoint: ${res.status}`);
      return res.json();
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