import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ApprovalService, InMemoryApprovalManager, type ApprovalManager } from '@senars/agent/ApprovalService';
import {
  ADAPTIVE_MESSAGES,
  ADAPTIVE_TOOL_NAMES,
  MAX_TOOL_CALLS,
  appendChannelEvent,
  appendExperience,
  applyToolBatch,
  buildContextPreview,
  createInitialLoopState,
  cleanupExperience,
  ComponentWorkspace,
  bootstrapWorkspace,
  createWorkspaceBridge,
  createWorkspaceExec,
  createCognitionOps,
  createDelegationPlanner,
  createGovernanceMeter,
  createLearningQueue,
  DELEGATION_ROLES,
  experienceOptionsFromConfig,
  MemoryDocs,
  nextWait,
  parseChannelEvent,
  parseLoopState,
  prepareRequest,
  type ChannelEvent,
  type DelegationPlan,
  type ExperienceMessage,
  type LoopState,
  type LoopWait,
} from '@senars/agent/capabilities';
import { adaptiveDefaults, type AdaptiveConfig } from '@senars/config/adaptive';
import { lmResilienceDefaults, lmResilienceSchema } from '@senars/config';
import { createShareLinks, createWorkspaceArtifacts } from '../knowledge-artifacts';
import {
  classifyRefusal,
  runWithBackup,
  type WatchdogTimeouts,
} from '@senars/lm';
import {
  callModelWithWatchdog,
  type AdaptiveGenerate as AdaptiveStreamGenerate,
  type AdaptiveModelTurn,
  type AdaptiveToolCall,
} from './adaptive-stream';
import type {
  AgentArtifactOps,
  AgentShareOps,
  AgentActivityEntry,
  AgentApproval,
  AgentApprovalOps,
  AgentBackend,
  AgentCapabilities,
  AgentCheckpointSummary,
  AgentReplayOps,
  AgentReplayResult,
  AgentComponentOps,
  AgentContextOps,
  AgentExceedanceOps,
  AgentKnowledgeOps,
  AgentMemoryOps,
  AgentRun,
  AgentRunControlAction,
  AgentSpend,
  AgentStatus,
  ToolSchema,
  ToolSpec,
} from '@senars/protocol/index';
import { unique } from '@senars/util';
import { generateId } from '@senars/util/id';
import type { ShadowCiRunner } from './shadow-self-mod';

export interface AdaptiveModelRequest {
  readonly messages: readonly ExperienceMessage[];
  readonly tools: readonly ToolSpec[];
  readonly runId: string;
  readonly mode: 'task' | 'autonomous' | 'selection' | 'mission';
  readonly signal: AbortSignal;
}

export type {
  AdaptiveModelTurn,
  AdaptiveStreamChunk,
  AdaptiveToolCall,
  AdaptiveUsage,
} from './adaptive-stream';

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

interface StoredCheckpoint {
  summary: AgentCheckpointSummary;
  state: LoopState;
  experience: ExperienceMessage[];
}

const atomicWrite = async (path: string, content: string): Promise<void> => {
  const tmp = `${path}.tmp-${process.pid}-${Date.now()}`;
  await writeFile(tmp, content, 'utf8');
  await rename(tmp, path);
};

const readJson = async <T>(path: string, fallback: T): Promise<T> => {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as T;
  } catch {
    return fallback;
  }
};

const serialized = (value: unknown): string => {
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
    if (property.type && typeof value !== property.type && !(property.type === 'integer' && Number.isInteger(value))) {
      return `Argument '${key}' must be ${property.type}`;
    }
    if (property.enum && !property.enum.includes(value)) {
      return `Argument '${key}' is not one of ${property.enum.join(', ')}`;
    }
  }
  return undefined;
}

const defaultSleep = (ms: number, signal?: AbortSignal): Promise<void> =>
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

/** Persisted, capability-scoped Iter-style adaptive loop with runs, waits and approvals. */
export class AdaptiveRuntime implements AgentBackend {
  readonly id: string;
  readonly name: string;
  readonly capabilities: AgentCapabilities;
  readonly #root?: string;
  readonly #now: () => number;
  readonly #sleep: (ms: number, signal?: AbortSignal) => Promise<void>;
  readonly #generate?: AdaptiveGenerate;
  readonly #resilience: {
    readonly backup?: AdaptiveGenerate;
    readonly toolChoice: 'required' | 'auto';
    readonly timeouts: { firstTokenMs: number; stallMs: number; totalMs: number };
    readonly backupProvider: string;
    readonly backupModel: string;
  };
  readonly #legacyChat?: AdaptiveRuntimeOptions['chat'];
  readonly #config: AdaptiveConfig;
  readonly #learning: ReturnType<typeof createLearningQueue>;
  readonly #delegation: ReturnType<typeof createDelegationPlanner>;
  readonly #cognition: ReturnType<typeof createCognitionOps>;
  readonly #governance: ReturnType<typeof createGovernanceMeter>;
  readonly #delegations = new Map<string, { plan: DelegationPlan; status: string }>();
  readonly #workspace?: ComponentWorkspace;
  readonly #memory?: MemoryDocs;
  readonly #context?: AgentContextOps;
  readonly #knowledge?: AgentKnowledgeOps;
  readonly #artifacts?: AgentArtifactOps;
  readonly #share: AgentShareOps;
  readonly #approvalManager: ApprovalManager;
  readonly #approval: ApprovalService;
  readonly #injectedChannels: readonly AdaptiveChannel[];
  #shadowCi?: ShadowCiRunner;
  readonly #provider: string;
  readonly #model: string;
  readonly #maxLoopIterations: number;
  readonly ready: Promise<void>;
  readonly #listeners = new Set<() => void>();
  readonly #emitListeners = new Set<(chunk: string) => void>();
  readonly #controllers = new Map<string, AbortController>();
  readonly #waitControllers = new Map<string, AbortController>();
  readonly #wakes = new Set<() => void>();
  readonly #runs = new Map<string, AgentRun>();
  readonly #checkpoints: StoredCheckpoint[] = [];
  readonly #approvalRun = new Map<string, string>();
  #entries: AgentActivityEntry[] = [];
  #state: LoopState;
  #experience: ExperienceMessage[] = [];
  #statusState: AgentStatus['state'] = 'idle';
  #lastBackup?: { usedBackup: boolean; reason: string; at: number };
  #spend: AgentSpend = {
    calls: 0, tokens: 0, inputTokens: 0, outputTokens: 0,
    latencyMs: 0, backupCalls: 0, failures: 0,
  };
  #disposed = false;

  constructor(options: AdaptiveRuntimeOptions = {}) {
    this.id = options.id ?? 'adaptive';
    this.name = options.name ?? 'Adaptive agent';
    this.#root = options.root;
    this.#now = options.now ?? (() => Date.now());
    this.#sleep = options.sleep ?? defaultSleep;
    this.#generate = options.generate;
    this.#shadowCi = options.shadowCi;
    this.#provider = options.provider ?? 'primary';
    this.#model = options.model ?? 'primary';
    this.#resilience = {
      backup: options.resilience?.backup,
      toolChoice: options.resilience?.toolChoice ?? lmResilienceDefaults.toolChoice,
      timeouts: { ...lmResilienceDefaults.timeouts, ...options.resilience?.timeouts },
      backupProvider: options.resilience?.backupProvider ?? lmResilienceDefaults.backupProvider,
      backupModel: options.resilience?.backupModel ?? lmResilienceDefaults.backupModel,
    };
    this.#legacyChat = options.chat;
    this.#injectedChannels = options.channels ?? [];
    this.#maxLoopIterations = options.maxLoopIterations ?? 50;
    this.#memory = options.memory ?? (options.root ? new MemoryDocs(options.root) : undefined);
    this.#approvalManager = options.approvalManager ?? new InMemoryApprovalManager({
      onRequest: (request) => this.#onApprovalRequest(request.id, request.request, request.metadata),
    });
    this.#approval = options.approval ?? new ApprovalService({ approvalManager: this.#approvalManager });
    this.#workspace = options.root
      ? new ComponentWorkspace(options.root, {
          bridge: {
            workspaceRoot: options.root,
            approval: options.approval ?? this.#approval,
            exec: options.exec ?? createWorkspaceExec({ workspaceRoot: options.root }),
            send: async (message) => {
              this.#deliverText(String(message));
              return { ok: true };
            },
          },
        })
      : undefined;
    this.#context = options.context;
    this.#knowledge = options.knowledge;
    this.#artifacts = options.artifacts ?? (options.root ? createWorkspaceArtifacts(options.root) : undefined);
    this.#share = options.share ?? createShareLinks();
    this.#config = {
      enabled: true,
      preset: 'default',
      components: { ...adaptiveDefaults.components, dirs: [...adaptiveDefaults.components.dirs] },
      memory: { ...adaptiveDefaults.memory },
      experience: { ...adaptiveDefaults.experience },
      channels: { ...adaptiveDefaults.channels },
      execution: { ...adaptiveDefaults.execution },
      timing: { ...adaptiveDefaults.timing },
      ...options.config,
      learning: { ...adaptiveDefaults.learning, ...options.config?.learning },
      delegation: { ...adaptiveDefaults.delegation, ...options.config?.delegation },
      cognition: { ...adaptiveDefaults.cognition, ...options.config?.cognition },
      governance: { ...adaptiveDefaults.governance, ...options.config?.governance },
    };
    this.#learning = createLearningQueue({ ...this.#config.learning, now: this.#now });
    this.#delegation = createDelegationPlanner({ ...this.#config.delegation });
    this.#cognition = createCognitionOps({ ...this.#config.cognition, evaluateMetta: options.evaluateMetta });
    this.#governance = createGovernanceMeter({ ...this.#config.governance, now: this.#now });
    this.capabilities = {
      engine: 'adaptive',
      supports: {
        chat: true,
        beliefs: false,
        drives: false,
        skills: false,
        ltm: false,
        rlfp: false,
        selfReasoning: false,
        autonomyLoop: !!options.generate,
        projection: false,
        control: !!options.generate,
        runs: true,
        approvals: true,
        adaptiveStatus: true,
        sessions: false,
        components: !!this.#workspace,
        memory: !!this.#memory,
        context: !!this.#memory || !!this.#context,
        knowledge: !!this.#knowledge || !!this.#artifacts,
        channels: !!this.#workspace || this.#injectedChannels.length > 0,
        replay: !!this.#root,
        learning: this.#config.learning.enabled,
        delegation: this.#config.delegation.enabled,
        cognition: this.#config.cognition.enabled,
        governance: this.#config.governance.enabled,
        selfMod: this.#config.learning.enabled && !!this.#shadowCi,
      },
    };
    this.#state = createInitialLoopState();
    this.ready = this.init();
  }

  /** Load persisted loop state, experience, activity and runs; re-enter waits without replaying side effects. */
  async init(): Promise<void> {
    if (!this.#root) {
      this.#record('status', 'Adaptive backend ready');
      return;
    }
    await Promise.all([
      mkdir(join(this.#root, 'runs'), { recursive: true }),
      mkdir(join(this.#root, 'checkpoints'), { recursive: true }),
    ]);
    const [state, experience, entries, files, checkpoints] = await Promise.all([
      readJson<unknown>(join(this.#root, 'loop_state.json'), undefined),
      readJson<ExperienceMessage[]>(join(this.#root, 'experience.json'), []),
      readJson<AgentActivityEntry[]>(join(this.#root, 'activity.json'), []),
      readdir(join(this.#root, 'runs')).catch(() => [] as string[]),
      readdir(join(this.#root, 'checkpoints')).catch(() => [] as string[]),
    ]);
    this.#state = state ? parseLoopState(state) : createInitialLoopState();
    this.#experience = Array.isArray(experience) ? experience : [];
    this.#entries = Array.isArray(entries) ? entries.slice(-200) : [];
    for (const file of files.filter((f) => f.endsWith('.json')).sort()) {
      const run = await readJson<AgentRun | undefined>(join(this.#root, 'runs', file), undefined);
      if (!run) continue;
      if (run.status === 'running') {
        run.status = 'waiting';
        run.uncertain = true;
      }
      this.#runs.set(run.id, run);
      if (run.status === 'waiting') {
        run.waitUntil = this.#state.wait?.until ?? this.#now() + this.#config.timing.initWaitMs;
        this.#scheduleWake(run);
      }
    }
    for (const file of checkpoints.filter((f) => f.endsWith('.json')).sort()) {
      const cp = await readJson<StoredCheckpoint | undefined>(join(this.#root, 'checkpoints', file), undefined);
      if (cp?.summary) this.#checkpoints.push(cp);
    }
    this.#checkpoints.sort((a, b) => a.summary.at - b.summary.at);
    if (this.#checkpoints.length > 32) this.#checkpoints.splice(0, this.#checkpoints.length - 32);
    this.#statusState = this.#deriveStatus();
    this.#record('status', 'Adaptive state restored');
    await this.#captureCheckpoint('initial state');
    this.#notify();
  }

  /** Approval service backing this runtime, shared by optional shadow-CI landings. */
  approvalService(): ApprovalService {
    return this.#approval;
  }

  /** Attach a bounded shadow-CI runner after construction (opt-in deployments/demos). */
  attachShadowCi(runner: ShadowCiRunner): void {
    this.#shadowCi = runner;
    this.capabilities.supports.selfMod = this.#config.learning.enabled;
    this.#notify();
  }

  onUpdate(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  onEmit(listener: (chunk: string) => void): () => void {
    this.#emitListeners.add(listener);
    return () => this.#emitListeners.delete(listener);
  }

  status(): AgentStatus {
    return {
      id: this.id,
      name: this.name,
      engine: 'adaptive',
      capabilities: this.capabilities,
      state: this.#statusState,
      pendingInput: this.pendingInput(),
      resilience: {
        backupConfigured: !!this.#resilience.backup || !!this.#resilience.backupModel || !!this.#resilience.backupProvider,
        usedBackup: this.#lastBackup?.usedBackup ?? false,
        lastBackupReason: this.#lastBackup?.reason,
        toolChoice: this.#resilience.toolChoice,
        timeouts: { ...this.#resilience.timeouts },
      },
      spend: { ...this.#spend },
    };
  }

  activity(limit = 50): AgentActivityEntry[] {
    return this.#entries.slice(-limit).reverse();
  }

  pendingInput(): string[] {
    return unique([
      ...(this.#state.pendingInput ?? []),
      ...[...this.#runs.values()].flatMap((run) => run.pendingInput ?? []),
    ]);
  }

  runs(): AgentRun[] {
    return [...this.#runs.values()].sort((a, b) => b.createdAt - a.createdAt || b.updatedAt - a.updatedAt);
  }

  approvals(): AgentApprovalOps {
    return {
      list: async () => this.#approvalManager.getPending().map((request) => ({
        id: request.id,
        runId: this.#approvalRun.get(request.id),
        action: typeof request.metadata.action === 'string' ? request.metadata.action : request.request,
        payload: serialized(request.metadata.payload ?? request.request),
        risk: typeof request.metadata.risk === 'string' ? request.metadata.risk : undefined,
        createdAt: request.createdAt,
      })),
      resolve: async (id, approved, reason) => {
        const resolved = this.#approvalManager.resolveApproval(id, approved, reason);
        if (resolved) {
          const runId = this.#approvalRun.get(id);
          if (runId) {
            const run = this.#runs.get(runId);
            if (run && run.status === 'needs_approval') {
              run.status = approved ? 'waiting' : 'aborted';
              run.updatedAt = this.#now();
              await this.#persistRun(run);
            }
          }
          this.#approvalRun.delete(id);
          this.#record('approval', `${approved ? 'Approved' : 'Denied'} ${id}`, runId);
          this.#notify();
        }
        return resolved;
      },
    };
  }

  async runControl(
    id: string | undefined,
    action: AgentRunControlAction,
    input?: string
  ): Promise<void> {
    const run = id ? this.#runs.get(id) : this.runs().find((r) => r.status === 'running' || r.status === 'waiting' || r.status === 'needs_approval');
    if (!run) return;
    switch (action) {
      case 'pause':
        run.paused = true;
        if (run.status === 'running') run.status = 'waiting';
        this.#interruptWait(run.id);
        this.#record('run', `Paused ${run.title}`, run.id);
        break;
      case 'steer': {
        if (!input) break;
        run.pendingInput = [...(run.pendingInput ?? []), input];
        this.#state = {
          ...appendChannelEvent(this.#state, { message: { role: 'user', content: input }, user_task: true }),
          pendingInput: [...(this.#state.pendingInput ?? []), input],
        };
        await Promise.all([this.#persistState(), this.#persistRun(run)]);
        this.#interruptWait(run.id);
        this.#record('run', `Steered ${run.title}`, run.id);
        break;
      }
      case 'abort': {
        this.#controllers.get(run.id)?.abort();
        this.#interruptWait(run.id);
        run.status = 'aborted';
        run.paused = false;
        run.uncertain = true;
        run.updatedAt = this.#now();
        await this.#persistRun(run);
        this.#record('run', `Aborted ${run.title}`, run.id);
        break;
      }
      case 'resume':
        run.paused = false;
        run.status = 'running';
        run.updatedAt = this.#now();
        await this.#persistRun(run);
        this.#record('run', `Resumed ${run.title}`, run.id);
        this.#interruptWait(run.id);
        this.#controllers.get(run.id)?.abort();
        this.#scheduleWake(run, 0);
        break;
    }
    await this.#updateStatus();
  }

  components(): AgentComponentOps | undefined {
    const workspace = this.#workspace;
    if (!workspace) return undefined;
    const kindOf = (id: string): 'channel' | 'tool' => (id.startsWith('channels/') ? 'channel' : 'tool');
    return {
      list: async () => {
        const snapshot = await workspace.scan();
        return {
          components: snapshot.components.map((c) => ({
            id: c.id, role: c.role, name: c.name, hash: c.hash, version: c.version,
            enabled: c.enabled, description: c.description,
            declaredCapabilities: [...c.declaredCapabilities], error: c.error,
          })),
          errors: [...snapshot.errors],
        };
      },
      read: async (id) => {
        const history = await workspace.diff(id);
        const snapshot = await workspace.scan();
        const record = snapshot.components.find((c) => c.id === id);
        return record
          ? { id, source: history.current, js: record.js, previous: history.previous, history: record.history.map((v) => ({ version: v.version, hash: v.hash, at: v.at })) }
          : undefined;
      },
      setEnabled: async (id, enabled) => {
        await workspace.setEnabled(id, enabled);
        this.#record(kindOf(id), `${enabled ? 'Enabled' : 'Disabled'} ${id}`);
        this.#notify();
      },
      diff: (id) => workspace.diff(id),
      rollback: async (id, version) => {
        await workspace.rollback(id, version);
        this.#record(kindOf(id), `Rolled back ${id} to v${version}`);
        this.#notify();
      },
      test: async (id, input) => {
        try {
          const { value, truncated } = await workspace.test(id, input);
          this.#record(kindOf(id), `Tested ${id}: ok`);
          return { ok: true, value, truncated };
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error);
          this.#record(kindOf(id), `Tested ${id}: ${message}`);
          return { ok: false, value: null, error: message };
        }
      },
      bootstrap: async () => {
        const result = await bootstrapWorkspace(workspace);
        this.#record('tool', `Self-bootstrap: ${result.generated.length} generated, ${result.executed.length} executed`);
        this.#notify();
        return result;
      },
    };
  }

  memory(): AgentMemoryOps | undefined {
    const docs = this.#memory;
    if (!docs) return undefined;
    return {
      list: async () => {
        const [files, projection] = await Promise.all([docs.list(), docs.project()]);
        return { files, overflow: projection.overflow, maxChars: projection.maxChars, usedChars: projection.usedChars };
      },
      read: (path) => docs.read(path),
      write: async (path, content) => {
        const file = await docs.write(path, content);
        this.#record('tool', `Updated memory ${path}`);
        this.#notify();
        return file;
      },
    };
  }

  context(): AgentContextOps | undefined {
    if (this.#context) return this.#context;
    const docs = this.#memory;
    if (!docs) return undefined;
    return {
      preview: async () => {
        const memory = await docs.project();
        const bounded = cleanupExperience(this.#experience, experienceOptionsFromConfig());
        const preview = await buildContextPreview({ memory, experience: bounded.messages });
        return {
          sections: [...preview.sections],
          totalChars: preview.totalChars,
          budget: Number.isFinite(preview.budget) ? preview.budget : undefined,
          truncations: [...preview.truncations, ...bounded.truncations],
        };
      },
    };
  }

  knowledge(): AgentKnowledgeOps | undefined {
    return this.#knowledge;
  }

  artifacts(): AgentArtifactOps | undefined {
    return this.#artifacts;
  }

  share(): AgentShareOps {
    return this.#share;
  }

  replay(): AgentReplayOps | undefined {
    if (!this.#root) return undefined;
    return {
      checkpoints: async () => [...this.#checkpoints].reverse().map((cp) => cp.summary),
      replay: (input) => this.#replay(input),
      restore: (checkpointId) => this.#restoreCheckpoint(checkpointId),
    };
  }

  async #summary(reason: string, runId?: string): Promise<AgentCheckpointSummary> {
    const listed = await this.#memory?.list();
    return {
      id: `cp-${this.#checkpoints.length + 1}-${this.#now()}`,
      at: this.#now(),
      runId,
      reason,
      mode: this.#state.post_task_mode ? 'autonomous' : this.#state.wait ? 'selection' : 'task',
      steps: this.#state.autonomous_steps,
      experienceCount: this.#experience.length,
      memoryFiles: listed?.map((f) => f.path) ?? [],
    };
  }

  async #captureCheckpoint(reason = 'state persisted', runId?: string): Promise<void> {
    if (!this.#root || this.#disposed) return;
    const last = this.#checkpoints.at(-1);
    if (
      last &&
      last.summary.reason === reason &&
      last.summary.steps === this.#state.autonomous_steps &&
      last.summary.experienceCount === this.#experience.length &&
      last.state.post_task_mode === this.#state.post_task_mode &&
      last.state.wait?.until === this.#state.wait?.until
    ) return;
    const cp: StoredCheckpoint = {
      summary: await this.#summary(reason, runId),
      state: structuredClone(this.#state),
      experience: structuredClone(this.#experience),
    };
    this.#checkpoints.push(cp);
    if (this.#checkpoints.length > 32) this.#checkpoints.shift();
    await atomicWrite(join(this.#root, 'checkpoints', `${cp.summary.id}.json`), JSON.stringify(cp, null, 2));
  }

  async #replay(input?: { checkpointId?: string; runId?: string }): Promise<AgentReplayResult> {
    const cp = input?.checkpointId
      ? this.#checkpoints.find((c) => c.summary.id === input.checkpointId)
      : this.#checkpoints.at(-1);
    if (!cp) throw new Error(`Unknown checkpoint '${input?.checkpointId ?? ''}'`);
    const current = await this.#summary('current');
    const diff: { path: string; before: unknown; after: unknown }[] = [];
    for (const field of ['mode', 'steps', 'experienceCount', 'memoryFiles'] as const) {
      if (JSON.stringify(cp.summary[field]) !== JSON.stringify(current[field])) {
        diff.push({ path: field, before: cp.summary[field], after: current[field] });
      }
    }
    const timeline = this.#entries
      .filter((e) => !input?.runId || e.runId === input.runId)
      .slice(-50);
    return { checkpoint: cp.summary, current, diff, timeline };
  }

  async #restoreCheckpoint(checkpointId: string): Promise<boolean> {
    const cp = this.#checkpoints.find((c) => c.summary.id === checkpointId);
    if (!cp) return false;
    await this.ready;
    this.#state = structuredClone(cp.state);
    this.#experience = structuredClone(cp.experience);
    await Promise.all([this.#persistState(), this.#persistExperience()]);
    this.#record('status', `Restored checkpoint ${checkpointId}`);
    this.#statusState = this.#deriveStatus();
    this.#notify();
    return true;
  }

  exceedance(): AgentExceedanceOps {
    const require = (flag: 'learning' | 'delegation' | 'cognition' | 'governance' | 'selfMod'): void => {
      if (!this.capabilities.supports[flag]) {
        throw new Error(`Adaptive capability '${flag}' is disabled`);
      }
    };
    return {
      learning: {
        feedback: async (input) => {
          require('learning');
          const result = this.#learning.recordFeedback(input);
          if (result.proposal) {
            this.#record('status', `Improvement proposed: ${result.proposal.title}`, input.runId, {
              proposal: result.proposal,
            });
          }
          this.#notify();
          return { ...result, stats: this.#learning.stats() };
        },
        proposals: async () => {
          require('learning');
          return { proposals: this.#learning.proposals(), stats: this.#learning.stats() };
        },
        decide: async (id, decision) => {
          require('learning');
          const proposal = this.#learning.proposals().find((p) => p.id === id);
          if (!proposal || proposal.status !== 'proposed') return proposal;
          if (decision === 'apply') {
            if (proposal.patch && this.#shadowCi) {
              const result = await this.#shadowCi.land(proposal.patch);
              const updated = this.#learning.attachShadow(id, result) ?? proposal;
              this.#record('status', `Shadow CI ${result.ok ? 'landed' : 'rejected'} proposal ${id}: ${result.error ?? 'ok'}`, undefined, {
                proposalId: id,
                shadow: result,
              });
              this.#notify();
              return result.ok ? this.#learning.decide(id, 'apply') : updated;
            }
            const verdict = await this.#approval.requestApproval({
              action: 'learning.apply',
              payload: proposal.title,
              risk: 'medium',
              timeoutMs: 5000,
            });
            if (!verdict.approved) {
              this.#record('approval', `Proposal ${id} not approved: ${verdict.feedback ?? 'denied'}`);
              return proposal;
            }
          }
          const updated = this.#learning.decide(id, decision);
          this.#record('status', `Proposal ${id} ${updated?.status ?? 'unknown'}`, undefined, {
            proposalId: id,
            decision,
          });
          this.#notify();
          return updated;
        },
      },
      delegation: {
        roles: () => [...DELEGATION_ROLES],
        list: () => [...this.#delegations.entries()].map(([childId, v]) => ({ plan: v.plan, status: v.status })),
        dispatch: async (input) => {
          require('delegation');
          const parent = this.#runs.get(input.parentId ?? '') ?? [...this.#runs.values()].at(-1);
          if (!parent) throw new Error('No parent run available for delegation');
          const plan = this.#delegation.plan({
            parentId: parent.id,
            role: input.role,
            task: input.task,
            depth: this.#depthOf(parent),
            childCount: parent.children?.length ?? 0,
          });
          const child = await this.#createChildRun(parent, plan);
          const result = await this.#executeChildRun(child, plan);
          this.#delegations.set(child.id, { plan, status: child.status });
          this.#notify();
          return plan;
        },
      },
      cognition: {
        evalMetta: async (query) => {
          require('cognition');
          const base = await this.#cognition.evalMetta(query);
          if (base.result !== undefined || base.error) return base;
          const metta = await this.#knowledge?.metta?.(query);
          return { query: base.query, result: metta?.result, error: metta?.error };
        },
        transformNal: async (premises, rule) => {
          require('cognition');
          return this.#cognition.transformNal(premises, rule);
        },
      },
      governance: {
        budget: async (runId) => {
          require('governance');
          const id = runId ?? [...this.#runs.keys()].at(-1) ?? 'default';
          return { runId: id, budget: this.#governance.snapshot(id), decisions: this.#governance.decisions() };
        },
        decisions: async () => {
          require('governance');
          return this.#governance.decisions();
        },
      },
      selfMod: {
        propose: async (input) => {
          require('selfMod');
          const patch = { file: input.file, contents: input.contents };
          const shadow = await this.#shadowCi!.validate(patch);
          const proposal = this.#learning.addProposal({
            kind: 'component',
            title: `Source patch: ${patch.file}`,
            rationale: input.rationale ?? 'Bounded source-level self-modification',
            confidence: shadow.ok ? 0.9 : 0.3,
            patch,
            shadow,
          });
          this.#record('status', `Self-mod proposal ${proposal.id}: shadow CI ${shadow.ok ? 'passed' : 'failed'}`, undefined, {
            proposalId: proposal.id,
            shadow,
          });
          this.#notify();
          return proposal;
        },
        status: () => ({
          enabled: !!this.capabilities.supports.selfMod,
          allowedPaths: this.#shadowCi?.allowedPaths ?? [],
        }),
      },
    };
  }

  #depthOf(run: AgentRun): number {
    let depth = 0;
    let parent = run.parentId ? this.#runs.get(run.parentId) : undefined;
    while (parent && depth <= this.#config.delegation.maxDepth) {
      depth++;
      parent = parent.parentId ? this.#runs.get(parent.parentId) : undefined;
    }
    return depth;
  }

  #chargeBudget(run: AgentRun, usage?: { totalTokens?: number }): boolean {
    const { budget, decision } = this.#governance.record(run.id, {
      steps: 1,
      tokens: usage?.totalTokens ?? 0,
    });
    run.budget = {
      maxSteps: budget.maxSteps,
      maxTokens: budget.maxTokens,
      usedSteps: budget.usedSteps,
      usedTokens: budget.usedTokens,
    };
    if (decision) {
      this.#record('status', `Governance ${decision.kind}: ${decision.reason}`, run.id, { decision });
    }
    return decision?.kind !== 'budget.deny';
  }

  async #createChildRun(
    parent: AgentRun,
    plan: DelegationPlan
  ): Promise<AgentRun> {
    const at = this.#now();
    const child: AgentRun = {
      id: plan.childId,
      title: `${plan.role}: ${plan.task.slice(0, 60)}`,
      status: 'running',
      createdAt: at,
      updatedAt: at,
      steps: 0,
      mode: 'mission',
      parentId: parent.id,
      role: plan.role,
      budget: { maxSteps: plan.maxSteps, usedSteps: 0, usedTokens: 0 },
      pendingInput: [],
    };
    parent.children = [...(parent.children ?? []), child.id];
    parent.updatedAt = at;
    this.#runs.set(child.id, child);
    await Promise.all([this.#persistRun(parent), this.#persistRun(child)]);
    this.#record('run', `Delegated to ${plan.role}: ${plan.task.slice(0, 100)}`, child.id, {
      role: plan.role,
      parentId: parent.id,
    });
    return child;
  }

  async #executeChildRun(
    child: AgentRun,
    plan: DelegationPlan
  ): Promise<string> {
    const controller = new AbortController();
    this.#controllers.set(child.id, controller);
    const delivered: string[] = [];
    const tools: readonly ToolSpec[] = [
      {
        name: ADAPTIVE_TOOL_NAMES.send,
        description: 'Deliver the delegated result.',
        parameters: { type: 'object', properties: { message: { type: 'string' } }, required: ['message'] },
        execute: async () => ({ ok: true }) as never,
      },
      {
        name: ADAPTIVE_TOOL_NAMES.nop,
        description: 'Finish without a result.',
        parameters: { type: 'object', properties: {} },
        execute: async () => ({ ok: true }) as never,
      },
    ];
    const seed: ExperienceMessage[] = [
      { role: 'system', content: plan.instruction },
      { role: 'user', content: plan.task },
    ];
    try {
      for (let step = 0; step < plan.maxSteps; step++) {
        if (controller.signal.aborted || child.paused) break;
        const messages = await this.#buildPrompt(seed, [ADAPTIVE_MESSAGES.currentTaskContinuation]);
        const request: AdaptiveModelRequest = {
          messages,
          tools,
          runId: child.id,
          mode: 'mission',
          signal: controller.signal,
        };
        let turn = await this.#callModel(request, child.id);
        const retry = this.#retryInstruction(turn);
        if (retry) {
          turn = await this.#callModel(
            { ...request, messages: [...request.messages, { role: 'system', content: retry }] },
            child.id
          );
        }
        child.steps = (child.steps ?? 0) + 1;
        const allowed = this.#chargeBudget(child, turn.usage);
        for (const call of (turn.toolCalls ?? []).slice(0, MAX_TOOL_CALLS)) {
          if (call.name === ADAPTIVE_TOOL_NAMES.send) {
            const content = typeof call.args.message === 'string' ? call.args.message : turn.text ?? '';
            if (content.trim()) delivered.push(content);
          }
        }
        if (!allowed || delivered.length) break;
      }
      child.status = delivered.length ? 'complete' : 'waiting';
      child.updatedAt = this.#now();
      await this.#persistRun(child);
      this.#statusState = this.#deriveStatus();
      this.#notify();
      return delivered.join('') || '[no delegated result]';
    } finally {
      this.#controllers.delete(child.id);
      controller.abort();
    }
  }

  async chat(input: string, emit: (chunk: string) => void, signal?: AbortSignal): Promise<string> {
    await this.ready;
    const at = this.#now();
    const run: AgentRun = {
      id: generateId('run'),
      title: input.slice(0, 80),
      status: 'running',
      createdAt: at,
      updatedAt: at,
      steps: 0,
      mode: 'task',
      pendingInput: [],
    };
    this.#runs.set(run.id, run);
    this.#state.pendingInput = [...(this.#state.pendingInput ?? []), input];
    const controller = new AbortController();
    this.#controllers.set(run.id, controller);
    signal?.addEventListener('abort', () => controller.abort(), { once: true });
    this.#statusState = 'running';
    this.#record('run', 'Adaptive task received', run.id);
    await this.#persistState();
    await this.#persistRun(run);
    this.#notify();
    try {
      const response = this.#legacyChat
        ? await this.#legacyChat(input, emit, controller.signal)
        : this.#generate
          ? await this.#executeLoop(run, input, (chunk) => this.#deliverText(chunk), controller.signal)
          : this.#skeleton(run, input, emit);
      if (run.status === 'running') {
        run.status = 'waiting';
        run.waitUntil = this.#state.wait?.until ?? this.#now() + this.#config.timing.initWaitMs;
      }
      run.updatedAt = this.#now();
      await this.#persistRun(run);
      this.#statusState = this.#deriveStatus();
      this.#record('run', `Adaptive task ${run.status}`, run.id);
      this.#notify();
      return response;
    } catch (error) {
      if (run.status !== 'aborted') run.status = 'failed';
      run.updatedAt = this.#now();
      this.#state.wait = nextWait('error', this.#now(), this.#config);
      await Promise.all([this.#persistRun(run), this.#persistState()]);
      this.#statusState = this.#deriveStatus();
      this.#record('error', error instanceof Error ? error.message : String(error), run.id);
      this.#notify();
      throw error;
    } finally {
      this.#controllers.delete(run.id);
      if (run.status === 'waiting' && !signal?.aborted) this.#scheduleWake(run);
    }
  }

  dispose(): void {
    this.#disposed = true;
    for (const controller of this.#controllers.values()) controller.abort();
    for (const controller of this.#waitControllers.values()) controller.abort();
    for (const wake of this.#wakes) wake();
    this.#controllers.clear();
    this.#waitControllers.clear();
    this.#wakes.clear();
    this.#emitListeners.clear();
    this.#listeners.clear();
  }

  #skeleton(run: AgentRun, input: string, emit: (chunk: string) => void): string {
    const response = `[adaptive skeleton] ${input}`;
    emit(response);
    run.steps = (run.steps ?? 0) + 1;
    this.#record('run', 'Adaptive skeleton response', run.id);
    return response;
  }

  async #executeLoop(
    run: AgentRun,
    input: string | undefined,
    emit: (chunk: string) => void,
    signal: AbortSignal
  ): Promise<string> {
    const opts = experienceOptionsFromConfig(this.#config.experience);
    if (input !== undefined) {
      this.#experience = appendExperience(this.#experience, { role: 'user', content: input }, opts);
    }
    const delivered: string[] = [];
    let userTask = input !== undefined;
    for (let iteration = 0; iteration < this.#maxLoopIterations; iteration++) {
      if (signal.aborted || run.paused || run.status === 'aborted') break;
      const prepared = prepareRequest({ state: this.#state, experience: this.#experience, options: opts, userTask });
      this.#state = prepared.state;
      this.#experience = [...prepared.experience];
      userTask = false;
      const messages = await this.#buildPrompt(prepared.experience, prepared.temporary);
      run.pendingInput = [];
      const tools = await this.#toolSnapshot();
      const request: AdaptiveModelRequest = {
        messages,
        tools,
        runId: run.id,
        mode: prepared.mode,
        signal,
      };
      let turn = await this.#callModel(request, run.id);
      const retry = this.#retryInstruction(turn);
      if (retry) {
        this.#record('error', `Adaptive retry: ${retry}`, run.id);
        turn = await this.#callModel(
          { ...request, messages: [...request.messages, { role: 'system', content: retry }] },
          run.id
        );
      }
      const toolCalls = (turn.toolCalls ?? []).slice(0, MAX_TOOL_CALLS);
      if ((turn.toolCalls?.length ?? 0) > MAX_TOOL_CALLS) {
        this.#record('error', `Truncated tool calls to ${MAX_TOOL_CALLS}`, run.id);
      }
      run.steps = (run.steps ?? 0) + 1;
      if (this.#config.governance.enabled && !this.#chargeBudget(run, turn.usage)) {
        run.uncertain = true;
        await this.#persistRun(run);
        this.#notify();
        break;
      }
      const toolNames: string[] = [];
      for (const call of toolCalls) {
        if (signal.aborted || run.paused) break;
        toolNames.push(call.name);
        const result = await this.#runTool(run, call, turn.text ?? '', emit, delivered, signal);
        this.#experience = appendExperience(
          this.#experience,
          { role: 'tool', content: serialized(result) },
          opts
        );
      }
      const exp = opts;
      if (turn.text) {
        const content = toolNames.length ? turn.text : `${turn.text}${ADAPTIVE_MESSAGES.undeliveredSuffix}`;
        this.#experience = appendExperience(
          this.#experience,
          {
            role: 'assistant',
            content,
            ...(turn.reasoning ? { reasoning: turn.reasoning } : {}),
            ...(turn.usage ? { usage: turn.usage } : {}),
          },
          exp
        );
      } else if (turn.usage) {
        this.#record('status', `Model usage: ${JSON.stringify(turn.usage)}`, run.id);
      }
      await this.#persistExperience();
      const batch = applyToolBatch({
        state: this.#state,
        userTask: prepared.userTask,
        toolNames,
        now: this.#now(),
        maxFastSteps: this.#config.experience.maxFastSteps,
        slowStepDelayMs: this.#config.channels.slowStepDelayMs,
      });
      this.#state = batch.state;
      await this.#persistState();
      run.updatedAt = this.#now();
      await this.#persistRun(run);
      this.#notify();
      if (batch.slowWait) {
        run.status = 'waiting';
        run.waitUntil = this.#state.wait?.until ?? this.#now();
        await this.#persistRun(run);
        this.#statusState = this.#deriveStatus();
        this.#notify();
        break;
      }
    }
    return delivered.join('') || (run.status === 'waiting' ? '[waiting for next event]' : '');
  }

  async #callModel(
    request: AdaptiveModelRequest,
    runId: string
  ): Promise<AdaptiveModelTurn> {
    const timeouts = this.#resilience.timeouts;
    const watchdogOptions = { ...timeouts, signal: request.signal };
    const call = (generate: AdaptiveGenerate, usedBackup: boolean) => async () => {
      const started = this.#now();
      try {
        const turn = await callModelWithWatchdog(generate, request, watchdogOptions);
        this.#recordSpend(turn, started, usedBackup);
        return turn;
      } catch (error) {
        this.#recordSpend(undefined, started, usedBackup);
        throw error;
      }
    };
    const primary = call(this.#generate!, false);
    const backup = this.#resilience.backup;
    if (!backup) {
      const value = await primary();
      const reason = classifyRefusal(value);
      if (reason) this.#recordBackup(runId, false, reason);
      return value;
    }
    const result = await runWithBackup(primary, call(backup, true), (value) => classifyRefusal(value));
    this.#recordBackup(runId, result.usedBackup, result.reason ?? 'error');
    return result.value;
  }

  #recordSpend(turn: AdaptiveModelTurn | undefined, started: number, usedBackup: boolean): void {
    const usage = turn?.usage;
    const inputTokens = usage?.inputTokens ?? 0;
    const outputTokens = usage?.outputTokens ?? 0;
    const latency = Math.max(0, this.#now() - started);
    this.#spend = {
      calls: this.#spend.calls + 1,
      tokens: this.#spend.tokens + (usage?.totalTokens ?? inputTokens + outputTokens),
      inputTokens: this.#spend.inputTokens + inputTokens,
      outputTokens: this.#spend.outputTokens + outputTokens,
      latencyMs: this.#spend.latencyMs + latency,
      lastLatencyMs: latency,
      backupCalls: this.#spend.backupCalls + (usedBackup ? 1 : 0),
      failures: this.#spend.failures + (turn ? 0 : 1),
      provider: usedBackup ? this.#resilience.backupProvider || 'backup' : this.#provider,
      model: usedBackup ? this.#resilience.backupModel || 'backup' : this.#model,
      lastAt: this.#now(),
    };
  }

  #recordBackup(runId: string, usedBackup: boolean, reason: string): void {
    this.#lastBackup = { usedBackup, reason, at: this.#now() };
    this.#record(
      'status',
      usedBackup ? `Backup model used: ${reason}` : `Backup unavailable: ${reason}`,
      runId
    );
    this.#notify();
  }

  #retryInstruction(turn: AdaptiveModelTurn): string | undefined {
    if (turn.finishReason === 'length') return ADAPTIVE_MESSAGES.tokenLimitRetry;
    if (!turn.toolCalls?.length) return ADAPTIVE_MESSAGES.noToolRetry;
    return undefined;
  }

  async #buildPrompt(
    experience: readonly ExperienceMessage[],
    temporary: readonly string[]
  ): Promise<readonly ExperienceMessage[]> {
    const channels = await this.#channels();
    const transforms = this.#workspace ? await this.#workspace.transformations() : [];
    const memory = this.#memory ? await this.#memory.project() : undefined;
    const preview = await buildContextPreview({
      channels: channels.map((c) => ({ name: c.name, description: c.description })),
      transforms: transforms.map((t) => ({
        name: t.name,
        order: t.order,
        transform: (messages, tools, ctx) =>
          this.#workspace!.runTransform(t.id, messages, tools, ctx) as never,
      })),
      memory,
      experience,
      temporary: [...temporary],
    });
    const prefix = preview.sections
      .filter((s) => s.kind !== 'experience' && s.kind !== 'temporary')
      .map((s) => ({ role: 'system' as const, content: s.content }));
    const control = preview.sections
      .filter((s) => s.kind === 'temporary')
      .map((s) => ({ role: 'system' as const, content: s.content }));
    return [...prefix, ...preview.messages, ...control];
  }

  async #channels(): Promise<readonly AdaptiveChannel[]> {
    if (!this.#config.channels.enabled) return [];
    const workspaceChannels = this.#workspace
      ? (await this.#workspace.channels()).map((record) => ({
          name: record.name,
          description: record.description,
          receive: async () => this.#workspace!.callChannel(record.id, 'receive', {}),
          send: async (message: ExperienceMessage) => this.#workspace!.callChannel(record.id, 'send', message),
        }))
      : [];
    return [...this.#injectedChannels, ...workspaceChannels]
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async #toolSnapshot(): Promise<readonly ToolSpec[]> {
    const builtins: ToolSpec[] = [
      {
        name: ADAPTIVE_TOOL_NAMES.send,
        description: 'Deliver a message to the user and enabled channels.',
        parameters: { type: 'object', properties: { message: { type: 'string' } }, required: ['message'] },
        execute: async () => ({ ok: true }) as never,
      },
      {
        name: ADAPTIVE_TOOL_NAMES.nop,
        description: 'Signal task completion and enter a slow wait for the next event.',
        parameters: { type: 'object', properties: {} },
        execute: async () => ({ ok: true }) as never,
      },
    ];
    if (this.#config.delegation.enabled) {
      builtins.push({
        name: 'delegate',
        description: 'Delegate a bounded task to a named role (researcher, critic, executor).',
        parameters: {
          type: 'object',
          properties: {
            role: { type: 'string', enum: [...DELEGATION_ROLES] },
            task: { type: 'string' },
          },
          required: ['role', 'task'],
        },
        execute: async () => ({ ok: true }) as never,
      });
    }
    const workspaceTools = this.#workspace ? (await this.#workspace.scan()).tools : [];
    return [...builtins, ...workspaceTools].slice(0, this.#config.components.maxTools);
  }

  async #runTool(
    run: AgentRun,
    call: AdaptiveToolCall,
    text: string,
    emit: (chunk: string) => void,
    delivered: string[],
    signal: AbortSignal
  ): Promise<unknown> {
    const args = call.args && typeof call.args === 'object' ? call.args : {};
    if (call.name === ADAPTIVE_TOOL_NAMES.send) {
      const content = typeof args.message === 'string'
        ? args.message
        : typeof args.content === 'string' ? args.content : text;
      const message = content.trim() ? content : text;
      await this.#deliver(run, message, emit, delivered);
      return { ok: true, delivered: message };
    }
    if (call.name === ADAPTIVE_TOOL_NAMES.nop) {
      this.#record('tool', 'nop: entering slow wait', run.id);
      return { ok: true };
    }
    if (call.name === 'delegate' && this.#config.delegation.enabled) {
      try {
        const plan = this.#delegation.plan({
          parentId: run.id,
          role: String(args.role ?? ''),
          task: String(args.task ?? ''),
          depth: this.#depthOf(run),
          childCount: run.children?.length ?? 0,
        });
        const child = await this.#createChildRun(run, plan);
        const result = await this.#executeChildRun(child, plan);
        this.#delegations.set(child.id, { plan, status: child.status });
        return { ok: true, childId: child.id, role: plan.role, status: child.status, result };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        this.#record('error', `delegate: ${message}`, run.id);
        return { error: message };
      }
    }
    const tools = await this.#toolSnapshot();
    const tool = tools.find((t) => t.name === call.name);
    if (!tool) {
      const error = `Unknown tool '${call.name}'`;
      this.#record('error', error, run.id);
      return { error };
    }
    const invalid = validateToolArgs(tool.parameters as ToolSchema | undefined, args);
    if (invalid) {
      this.#record('error', invalid, run.id);
      return { error: invalid };
    }
    try {
      const value = await tool.execute(args as never);
      this.#record('tool', `Called ${call.name}`, run.id);
      return { value };
    } catch (error) {
      if (signal.aborted) run.uncertain = true;
      const message = error instanceof Error ? error.message : String(error);
      this.#record('error', `${call.name}: ${message}`, run.id);
      return { error: message };
    }
  }

  async #deliver(
    run: AgentRun,
    content: string,
    emit: (chunk: string) => void,
    delivered: string[]
  ): Promise<void> {
    delivered.push(content);
    emit(content);
    this.#record('channel', `Delivered via send: ${content.slice(0, 120)}`, run.id);
    for (const channel of await this.#channels()) {
      try {
        await channel.send({ role: 'assistant', content });
      } catch (error) {
        this.#record('error', `Channel '${channel.name}' send failed: ${error instanceof Error ? error.message : String(error)}`, run.id);
      }
    }
  }

  async #waitForDeadline(run: AgentRun, signal: AbortSignal): Promise<ChannelEvent> {
    const until = run.waitUntil ?? this.#now() + this.#config.channels.slowStepDelayMs;
    const controller = new AbortController();
    this.#waitControllers.set(run.id, controller);
    signal.addEventListener('abort', () => controller.abort(), { once: true });
    const onWake = () => controller.abort();
    this.#wakes.add(onWake);
    try {
      while (!controller.signal.aborted && this.#now() < until) {
        const event = await this.#pollChannels(run);
        if (event) return event;
        const slice = Math.max(1, Math.min(this.#config.channels.slowStepDelayMs, until - this.#now()));
        try {
          await this.#sleep(slice, controller.signal);
        } catch {
          return null;
        }
      }
      return controller.signal.aborted ? null : await this.#pollChannels(run);
    } finally {
      this.#wakes.delete(onWake);
      this.#waitControllers.delete(run.id);
    }
  }

  async #pollChannels(run: AgentRun): Promise<ChannelEvent> {
    const channels = await this.#channels();
    for (const channel of channels) {
      try {
        const event = parseChannelEvent(await channel.receive());
        if (event) {
          this.#record('channel', `Woke on channel '${channel.name}'`, run.id);
          return event;
        }
      } catch (error) {
        this.#record('error', `Channel '${channel.name}' receive failed: ${error instanceof Error ? error.message : String(error)}`, run.id);
      }
    }
    return null;
  }

  #scheduleWake(run: AgentRun, delay?: number): void {
    if (this.#disposed || run.paused || run.status !== 'waiting' || this.#controllers.has(run.id)) return;
    const controller = new AbortController();
    this.#controllers.set(run.id, controller);
    if (delay !== undefined) run.waitUntil = this.#now() + delay;
    void (async () => {
      try {
        const event = await this.#waitForDeadline(run, controller.signal);
        if (controller.signal.aborted || run.paused || run.status === 'aborted') return;
        if (event) {
          this.#state = appendChannelEvent(this.#state, event);
          await this.#persistState();
        }
        run.status = 'running';
        await this.#executeLoop(run, undefined, (chunk) => this.#deliverText(chunk), controller.signal);
        run.updatedAt = this.#now();
        await this.#persistRun(run);
      } catch (error) {
        if (run.status !== 'aborted') run.status = 'failed';
        this.#record('error', error instanceof Error ? error.message : String(error), run.id);
        await this.#persistRun(run);
      } finally {
        this.#controllers.delete(run.id);
        if (run.status === 'waiting' && !run.paused) this.#scheduleWake(run);
        this.#statusState = this.#deriveStatus();
        this.#notify();
      }
    })();
  }

  #interruptWait(id: string): void {
    this.#waitControllers.get(id)?.abort();
    for (const wake of this.#wakes) wake();
  }

  #onApprovalRequest(id: string, request: string, metadata: Record<string, unknown>): void {
    const runId = typeof metadata.runId === 'string' ? metadata.runId : undefined;
    if (runId) {
      this.#approvalRun.set(id, runId);
      const run = this.#runs.get(runId);
      if (run) {
        run.status = 'needs_approval';
        run.updatedAt = this.#now();
        void this.#persistRun(run);
      }
    }
    this.#record('approval', `Approval required: ${request.slice(0, 120)}`, runId);
    this.#statusState = this.#deriveStatus();
    this.#notify();
  }

  #record(
    kind: AgentActivityEntry['kind'],
    message: string,
    runId?: string,
    detail?: Record<string, unknown>
  ): void {
    this.#entries.push({ id: generateId('act'), at: this.#now(), kind, message, runId, detail });
    if (this.#entries.length > 200) this.#entries.shift();
    if (this.#root && !this.#disposed) {
      void atomicWrite(join(this.#root, 'activity.json'), JSON.stringify(this.#entries, null, 2))
        .catch((error: unknown) => {
          if (!this.#disposed && (error as NodeJS.ErrnoException).code !== 'ENOENT') {
            console.warn('[adaptive] activity persistence failed', error);
          }
        });
    }
  }

  #deriveStatus(): AgentStatus['state'] {
    if (this.#approvalManager.getPendingCount() > 0) return 'needs_approval';
    if ([...this.#runs.values()].some((r) => r.status === 'running')) return 'running';
    if (this.#state.wait || [...this.#runs.values()].some((r) => r.status === 'waiting')) return 'waiting';
    return 'idle';
  }

  async #updateStatus(): Promise<void> {
    this.#statusState = this.#deriveStatus();
    this.#notify();
  }

  #notify(): void {
    for (const listener of this.#listeners) listener();
  }

  #deliverText(chunk: string): void {
    for (const listener of this.#emitListeners) listener(chunk);
  }

  async #persistState(): Promise<void> {
    if (!this.#root || this.#disposed) return;
    await atomicWrite(join(this.#root, 'loop_state.json'), JSON.stringify(this.#state, null, 2));
    await this.#captureCheckpoint();
  }

  async #persistExperience(): Promise<void> {
    if (!this.#root || this.#disposed) return;
    await atomicWrite(join(this.#root, 'experience.json'), JSON.stringify(this.#experience));
  }

  async #persistRun(run: AgentRun): Promise<void> {
    if (!this.#root || this.#disposed) return;
    await atomicWrite(join(this.#root, 'runs', `${run.id}.json`), JSON.stringify(run, null, 2));
  }
}
