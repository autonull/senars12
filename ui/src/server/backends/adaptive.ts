import { ApprovalService } from '@senars/agent/ApprovalService';
import type { MemoryDocs } from '@senars/agent/capabilities';
import type { AdaptiveConfig } from '@senars/config/adaptive';
import type {
  AgentArtifactOps,
  AgentBackend,
  AgentContextOps,
  AgentKnowledgeOps,
  AgentShareOps,
} from '@senars/protocol/index';
import {
  AdaptiveRuntime,
  type AdaptiveChannel,
  type AdaptiveGenerate,
  type AdaptiveResilienceOptions,
} from './adaptive-runtime';
import type { ShadowCiRunner } from './shadow-self-mod';

export type AdaptiveBackendOptions = {
  readonly id?: string;
  readonly name?: string;
  readonly provider?: string;
  readonly model?: string;
  readonly shadowCi?: ShadowCiRunner;
  readonly chat?: (input: string, emit: (chunk: string) => void, signal?: AbortSignal) => Promise<string>;
  readonly generate?: AdaptiveGenerate;
  readonly resilience?: AdaptiveResilienceOptions;
  readonly channels?: readonly AdaptiveChannel[];
  readonly now?: () => number;
  readonly sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  readonly workspaceRoot?: string;
  readonly config?: Partial<AdaptiveConfig>;
  readonly evaluateMetta?: (query: string) => Promise<string>;
  readonly approval?: ApprovalService;
  readonly exec?: (command: string, args: string[]) => Promise<unknown>;
  readonly memory?: MemoryDocs;
  readonly context?: AgentContextOps;
  readonly knowledge?: AgentKnowledgeOps;
  readonly artifacts?: AgentArtifactOps;
  readonly share?: AgentShareOps;
  readonly maxLoopIterations?: number;
};

export function createAdaptiveBackend(options: AdaptiveBackendOptions = {}): AgentBackend {
  const runtime = new AdaptiveRuntime({
    ...options,
    root: options.workspaceRoot,
    name: options.name ?? (options.generate ? 'Adaptive' : 'Adaptive (skeleton)'),
  });
  return runtime;
}
