import { readFile, rename, writeFile } from 'node:fs/promises';
import type { ApprovalManager, ApprovalService } from '@senars/agent/ApprovalService';
import type { ExperienceMessage, MemoryDocs } from '@senars/agent/capabilities';
import type { AdaptiveConfig } from '@senars/config/adaptive';
import type { WatchdogTimeouts } from '@senars/lm';
import type {
  AgentArtifactOps,
  AgentContextOps,
  AgentKnowledgeOps,
  AgentShareOps,
  ToolSchema,
  ToolSpec,
} from '@senars/protocol/index';
import type { AdaptiveGenerate as AdaptiveStreamGenerate } from './adaptive-stream';
import type { ShadowCiRunner } from './shadow-self-mod';

export interface AdaptiveModelRequest {
  readonly messages: readonly ExperienceMessage[];
  readonly tools: readonly ToolSpec[];
  readonly runId: string;
  readonly mode: 'task' | 'autonomous' | 'selection' | 'mission';
  readonly signal: AbortSignal;
}

export type AdaptiveGenerate = AdaptiveStreamGenerate<AdaptiveModelRequest>;

export interface AdaptiveChannel {
  readonly name: string;
  readonly description: string;
  receive(): Promise<unknown>;
  send(message: ExperienceMessage): Promise<unknown>;
}

export interface AdaptiveResilienceOptions {
  readonly backup?: AdaptiveGenerate;
  readonly timeouts?: WatchdogTimeouts;
  readonly toolChoice?: 'required' | 'auto';
  readonly backupProvider?: string;
  readonly backupModel?: string;
}

export interface AdaptiveRuntimeOptions {
  readonly id?: string;
  readonly name?: string;
  readonly provider?: string;
  readonly model?: string;
  readonly root?: string;
  readonly now?: () => number;
  readonly sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  readonly generate?: AdaptiveGenerate;
  readonly resilience?: AdaptiveResilienceOptions;
  readonly chat?: (input: string, emit: (chunk: string) => void, signal?: AbortSignal) => Promise<string>;
  readonly channels?: readonly AdaptiveChannel[];
  readonly approvalManager?: ApprovalManager;
  readonly approval?: ApprovalService;
  readonly exec?: (command: string, args: string[]) => Promise<unknown>;
  readonly config?: Partial<AdaptiveConfig>;
  readonly evaluateMetta?: (query: string) => Promise<string>;
  readonly memory?: MemoryDocs;
  readonly context?: AgentContextOps;
  readonly knowledge?: AgentKnowledgeOps;
  readonly artifacts?: AgentArtifactOps;
  readonly share?: AgentShareOps;
  readonly shadowCi?: ShadowCiRunner;
  readonly maxLoopIterations?: number;
}

export const atomicWrite = async (path: string, content: string): Promise<void> => {
  const tmp = `${path}.tmp-${process.pid}-${Date.now()}`;
  await writeFile(tmp, content, 'utf8');
  await rename(tmp, path);
};

export const readJson = async <T>(path: string, fallback: T): Promise<T> => {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch {
    return fallback;
  }
};

export const serialized = (value: unknown): string => {
  try {
    return typeof value === 'string' ? value : JSON.stringify(value) ?? 'null';
  } catch {
    return String(value);
  }
};

/** Strict JSON-Schema subset validation for workspace tool arguments (§5.5). */
export function validateToolArgs(
  schema: ToolSchema | undefined,
  args: Record<string, unknown>
): string | undefined {
  if (!schema) return undefined;
  const props = schema.properties ?? {};
  if (schema.required) {
    for (const key of schema.required) {
      if (!(key in args)) return `Missing required argument '${key}'`;
    }
  }
  for (const [key, value] of Object.entries(args)) {
    const property = (props as Record<string, { type?: string; enum?: readonly unknown[] }>)[key];
    if (!property) return `Unexpected argument '${key}'`;
    if (
      property.type &&
      typeof value !== property.type &&
      !(property.type === 'integer' && Number.isInteger(value))
    ) {
      return `Argument '${key}' must be ${property.type}`;
    }
    if (property.enum && !property.enum.includes(value)) {
      return `Argument '${key}' is not one of ${property.enum.join(', ')}`;
    }
  }
  return undefined;
}

export const defaultSleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Aborted'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, Math.max(0, ms));
    const onAbort = () => {
      clearTimeout(timer);
      reject(new Error('Aborted'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
