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
  tenantId?: string;
  sessionId?: string;
  timeout?: number;
}

export interface CognitiveState {
  version: number;
  timestamp: number;
  tenantId: string;
  sessionId: string;
  subsystems: {
    concepts: unknown[];
    episodes: unknown[];
    beliefs: unknown[];
    skills: unknown[];
    drives: unknown[];
    rlfp: unknown;
    schemas: unknown;
    capabilities: unknown;
    dialogue: unknown;
    focus: unknown;
    economy: unknown;
    kernel: unknown;
  };
  metadata: {
    savedAt: number;
    clientVersion: string;
    serverVersion: string;
    checksum: string;
  };
}

export interface PersistenceOptions {
  incremental?: boolean;
  sinceVersion?: number;
  includeSubsystems?: string[];
  compression?: boolean;
}

export interface CheckpointMetadata {
  version: number;
  timestamp: number;
  tenantId: string;
  sessionId: string;
  size: number;
  subsystems: string[];
  incremental: boolean;
  parentVersion?: number;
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

export interface Transport {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  send(message: unknown): Promise<void>;
  receive(): AsyncIterable<unknown>;
  isConnected(): boolean;
}