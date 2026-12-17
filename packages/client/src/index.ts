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
  Transport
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
  Transport
} from './types';

import { TransportManager, WebSocketTransport, HttpTransport, chatStream, toolCall } from './transport';

export { TransportManager, WebSocketTransport, HttpTransport, chatStream, toolCall } from './transport';

export interface CreateClientOptions {
  url: string;
  apiKey: string;
  timeout?: number;
}

export async function createClient(options: CreateClientOptions): Promise<Client> {
  const transport = new TransportManager({ url: options.url, apiKey: options.apiKey });
  await transport.connect();

  const adminClient: AdminClient = {
    async listTenants() {
      const res = await fetch(`${options.url}/v1/admin/tenants`, {
        headers: { 'Authorization': `Bearer ${options.apiKey}` }
      });
      if (!res.ok) throw new Error(`Failed to list tenants: ${res.status}`);
      return res.json();
    },
    async createTenant(config) {
      const res = await fetch(`${options.url}/v1/admin/tenants`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${options.apiKey}`
        },
        body: JSON.stringify(config)
      });
      if (!res.ok) throw new Error(`Failed to create tenant: ${res.status}`);
      return res.json();
    },
    async getTenant(id) {
      const res = await fetch(`${options.url}/v1/admin/tenants/${id}`, {
        headers: { 'Authorization': `Bearer ${options.apiKey}` }
      });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`Failed to get tenant: ${res.status}`);
      return res.json();
    },
    async updateTenant(id, config) {
      const res = await fetch(`${options.url}/v1/admin/tenants/${id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${options.apiKey}`
        },
        body: JSON.stringify(config)
      });
      if (!res.ok) throw new Error(`Failed to update tenant: ${res.status}`);
      return res.json();
    },
    async deleteTenant(id) {
      const res = await fetch(`${options.url}/v1/admin/tenants/${id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${options.apiKey}` }
      });
      if (!res.ok) throw new Error(`Failed to delete tenant: ${res.status}`);
    }
  };

  return {
    async *chat(messages: ChatMessage[]) {
      yield* chatStream(transport, messages);
    },
    async save() {
      const res = await fetch(`${options.url}/v1/state/save`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${options.apiKey}` }
      });
      if (!res.ok) throw new Error(`Failed to save state: ${res.status}`);
      return res.json();
    },
    async load(state: CognitiveState) {
      const res = await fetch(`${options.url}/v1/state/load`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${options.apiKey}`
        },
        body: JSON.stringify(state)
      });
      if (!res.ok) throw new Error(`Failed to load state: ${res.status}`);
    },
    admin: adminClient,
    async close() {
      await transport.disconnect();
    }
  };
}