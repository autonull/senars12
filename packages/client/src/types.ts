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
import type { ToolCall } from '@senars/types/tools';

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
export type { ToolCall } from '@senars/types/tools';

export interface Transport {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  send(message: unknown): Promise<void>;
  receive(): AsyncIterable<unknown>;
  isConnected(): boolean;
}