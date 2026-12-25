import { z } from 'zod';
import { AgentCapabilities, type AgentCapabilities as AgentCapabilitiesType } from './capabilities';

export type AgentBackendCapability = keyof AgentCapabilitiesType['supports'];

export const AgentStatusSchema = z.object({
  id: z.string(),
  name: z.string(),
  engine: z.enum(['nar', 'adaptive']),
  capabilities: AgentCapabilities,
  state: z.enum(['idle', 'running', 'waiting', 'needs_approval', 'error']),
  model: z
    .object({ provider: z.string().optional(), model: z.string().optional() })
    .optional(),
  pendingInput: z.array(z.string()).default([]),
});
export type AgentStatus = z.infer<typeof AgentStatusSchema>;

export const AgentActivityEntrySchema = z.object({
  id: z.string(),
  at: z.number(),
  kind: z.enum(['status', 'run', 'tool', 'approval', 'channel', 'error']),
  message: z.string(),
  runId: z.string().optional(),
  detail: z.record(z.string(), z.unknown()).optional(),
});
export type AgentActivityEntry = z.infer<typeof AgentActivityEntrySchema>;

export const AgentRunSchema = z.object({
  id: z.string(),
  title: z.string(),
  status: z.enum(['draft', 'running', 'waiting', 'needs_approval', 'complete', 'failed', 'aborted']),
  createdAt: z.number(),
  updatedAt: z.number(),
  steps: z.number().optional(),
});
export type AgentRun = z.infer<typeof AgentRunSchema>;

/** One agent runtime behind a capability-gated port (NAR or Adaptive). */
export interface AgentBackend {
  readonly id: string;
  readonly name: string;
  readonly capabilities: AgentCapabilities;
  status(): AgentStatus;
  activity(limit?: number): AgentActivityEntry[];
  pendingInput(): string[];
  chat?(input: string, emit: (chunk: string) => void, signal?: AbortSignal): Promise<string>;
  runs?(): AgentRun[];
  dispose?(): void;
}
