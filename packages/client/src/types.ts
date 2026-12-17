import type { z } from 'zod';

export interface ChatMessage {
  role: 'user' | 'assistant' | 'system' | 'tool';
  content: string;
  toolCallId?: string;
  toolCalls?: ToolCall[];
}

export interface ToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export type ChatChunkType = 'content' | 'tool_call' | 'tool_result' | 'done' | 'error';

export interface ChatChunk {
  type: ChatChunkType;
  delta?: string;
  toolCall?: ToolCall;
  toolResult?: ToolResult;
  error?: string;
}

export interface ToolResult {
  toolCallId: string;
  name: string;
  result: unknown;
  error?: string;
}

export interface ClientConfig {
  url: string;
  apiKey: string;
  timeout?: number;
}

export interface CognitiveState {
  version: number;
  timestamp: number;
  sessionId: string;
  concepts: unknown[];
  beliefs: unknown[];
  skills: unknown[];
  episodes: unknown[];
  drives: unknown[];
  metadata: Record<string, unknown>;
}

export interface TenantConfig {
  id: string;
  profile: 'agent' | 'user' | 'admin';
  quotas: {
    maxConcepts: number;
    maxEpisodes: number;
    maxSkills: number;
    maxTokensPerCycle: number;
  };
  limits?: {
    maxConcurrentSessions: number;
    maxStorageBytes: number;
  };
}

export interface Tenant {
  config: TenantConfig;
  createdAt: number;
  updatedAt: number;
  stats: {
    concepts: number;
    episodes: number;
    skills: number;
    storageBytes: number;
  };
}

export interface AdminClient {
  listTenants(): Promise<Tenant[]>;
  createTenant(config: TenantConfig): Promise<Tenant>;
  getTenant(id: string): Promise<Tenant | null>;
  updateTenant(id: string, config: Partial<TenantConfig>): Promise<Tenant>;
  deleteTenant(id: string): Promise<void>;
}

export interface Client {
  chat(messages: ChatMessage[]): AsyncIterable<ChatChunk>;
  save(): Promise<CognitiveState>;
  load(state: CognitiveState): Promise<void>;
  admin?: AdminClient;
  close(): Promise<void>;
}

export interface Transport {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  send(message: unknown): Promise<void>;
  receive(): AsyncIterable<unknown>;
  isConnected(): boolean;
}