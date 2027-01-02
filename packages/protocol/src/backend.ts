import { z } from 'zod';
import type { ArtifactFormat, ArtifactFrame } from './artifacts';
import type { AgentExceedanceOps } from './exceedance';
import type { AgentBootstrapResult, ComponentRecordFrame } from './components';
import type { ContextSectionFrame, MemoryFileFrame } from './memory';
import type {
  KnowledgeAction,
  KnowledgeAuditEntry,
  KnowledgeClaimFrame,
  KnowledgeContradictionFrame,
  KnowledgeMettaStatus,
} from './knowledge';
import { AgentCapabilities, type AgentCapabilities as AgentCapabilitiesType } from './capabilities';

export type AgentBackendCapability = keyof AgentCapabilitiesType['supports'];

export const AgentSpendSchema = z.object({
  calls: z.number(),
  tokens: z.number(),
  inputTokens: z.number(),
  outputTokens: z.number(),
  latencyMs: z.number(),
  lastLatencyMs: z.number().optional(),
  backupCalls: z.number(),
  failures: z.number(),
  provider: z.string().optional(),
  model: z.string().optional(),
  lastAt: z.number().optional(),
});
export type AgentSpend = z.infer<typeof AgentSpendSchema>;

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
  resilience: z
    .object({
      backupConfigured: z.boolean().optional(),
      usedBackup: z.boolean().optional(),
      lastBackupReason: z.string().optional(),
      toolChoice: z.enum(['required', 'auto']).optional(),
      timeouts: z
        .object({ firstTokenMs: z.number(), stallMs: z.number(), totalMs: z.number() })
        .optional(),
    })
    .optional(),
  spend: AgentSpendSchema.optional(),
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
  mode: z.enum(['task', 'autonomous', 'selection', 'mission']).optional(),
  paused: z.boolean().optional(),
  uncertain: z.boolean().optional(),
  pendingInput: z.array(z.string()).optional(),
  waitUntil: z.number().optional(),
  parentId: z.string().optional(),
  children: z.array(z.string()).optional(),
  role: z.string().optional(),
  model: z.string().optional(),
  budget: z
    .object({
      maxSteps: z.number().optional(),
      maxTokens: z.number().optional(),
      usedSteps: z.number().optional(),
      usedTokens: z.number().optional(),
    })
    .optional(),
});
export type AgentRun = z.infer<typeof AgentRunSchema>;

export const AgentApprovalSchema = z.object({
  id: z.string(),
  runId: z.string().optional(),
  action: z.string(),
  payload: z.string(),
  risk: z.string().optional(),
  createdAt: z.number(),
});
export type AgentApproval = z.infer<typeof AgentApprovalSchema>;

export interface AgentComponentOps {
  list(): Promise<{ components: ComponentRecordFrame[]; errors: { id: string; error: string }[] }>;
  read(id: string): Promise<{ id: string; source: string; js: string; previous?: string; history: { version: number; hash: string; at: number }[] } | undefined>;
  setEnabled(id: string, enabled: boolean): Promise<void>;
  diff(id: string): Promise<{ previous?: string; current: string }>;
  rollback(id: string, version: number): Promise<void>;
  test(id: string, input: Record<string, unknown>): Promise<{ ok: boolean; value: unknown; error?: string; truncated?: boolean }>;
  bootstrap?(): Promise<AgentBootstrapResult>;
}

export interface AgentMemoryOps {
  list(): Promise<{ files: MemoryFileFrame[]; overflow: boolean; maxChars?: number; usedChars?: number }>;
  read(path: string): Promise<string | undefined>;
  write(path: string, content: string): Promise<MemoryFileFrame>;
}

export interface AgentContextOps {
  preview(): Promise<{
    sections: ContextSectionFrame[];
    totalChars: number;
    budget?: number;
    truncations: string[];
  }>;
}

export interface AgentMettaResult {
  query: string;
  atoms: string[];
  result?: string;
  error?: string;
  mode?: 'auto' | 'filter' | 'eval' | 'define' | 'reset';
  format?: 'list' | 'eval' | 'define' | 'reset' | 'error';
  space?: string;
  trace?: string[];
  unavailable?: boolean;
}

export interface AgentKnowledgeOps {
  contradictions(): Promise<KnowledgeContradictionFrame[]>;
  claims?(): Promise<KnowledgeClaimFrame[]>;
  claim(term: string): Promise<KnowledgeClaimFrame | undefined>;
  act?(
    term: string,
    action: KnowledgeAction,
    params?: { frequency?: number; confidence?: number }
  ): Promise<KnowledgeAuditEntry>;
  audit?(): Promise<KnowledgeAuditEntry[]>;
  undo?(id: string): Promise<{ ok: boolean; detail?: string }>;
  redo?(id: string): Promise<{ ok: boolean; detail?: string }>;
  metta?(
    query: string,
    options?: { mode?: 'auto' | 'filter' | 'eval' | 'define' | 'reset'; space?: string }
  ): Promise<AgentMettaResult>;
  mettaStatus?(): Promise<KnowledgeMettaStatus>;
}

export interface AgentArtifactOps {
  list(): Promise<ArtifactFrame[]>;
  read(id: string): Promise<{ id: string; title: string; format: ArtifactFormat; content: string } | undefined>;
  export(format: ArtifactFormat, title?: string): Promise<{ filename: string; format: ArtifactFormat; content: string }>;
}

export interface AgentShareOps {
  create(input: { title?: string; focus?: string }): Promise<{ id: string; url: string }>;
}

export interface AgentCheckpointSummary {
  id: string;
  at: number;
  runId?: string;
  reason: string;
  mode: 'task' | 'autonomous' | 'selection';
  steps: number;
  experienceCount: number;
  memoryFiles: string[];
}

export interface AgentReplayResult {
  checkpoint: AgentCheckpointSummary;
  current: AgentCheckpointSummary;
  diff: { path: string; before: unknown; after: unknown }[];
  timeline: AgentActivityEntry[];
}

export interface AgentReplayOps {
  checkpoints(): Promise<AgentCheckpointSummary[]>;
  replay(input?: { checkpointId?: string; runId?: string }): Promise<AgentReplayResult>;
  restore(checkpointId: string): Promise<boolean>;
}

export interface AgentApprovalOps {
  list(): Promise<AgentApproval[]>;
  resolve(id: string, approved: boolean, reason?: string): Promise<boolean>;
}

export type AgentRunControlAction = 'pause' | 'steer' | 'abort' | 'resume';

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
  runControl?(id: string | undefined, action: AgentRunControlAction, input?: string): Promise<void>;
  approvals?(): AgentApprovalOps | undefined;
  onUpdate?(listener: () => void): () => void;
  onEmit?(listener: (chunk: string) => void): () => void;
  components?(): AgentComponentOps | undefined;
  memory?(): AgentMemoryOps | undefined;
  context?(): AgentContextOps | undefined;
  knowledge?(): AgentKnowledgeOps | undefined;
  artifacts?(): AgentArtifactOps | undefined;
  share?(): AgentShareOps | undefined;
  replay?(): AgentReplayOps | undefined;
  exceedance?(): AgentExceedanceOps | undefined;
  dispose?(): void;
}
