import type { ChatMessage, CognitiveEvent, GraphNodeData } from '@senars/core';
import type {
  ArcadeArm,
  ArcadeGame,
  ArcadeResultFrame,
  ArtifactFormat,
  ArtifactFrame,
  AgentActivityEntry,
  AgentApproval,
  AgentBackendDescriptor,
  AgentBootstrapResult,
  AgentCheckpointSummary,
  BudgetDecision,
  DelegationPlan,
  ImprovementProposal,
  LearningStats,
  NalTransformResult,
  RunBudget,
  AgentReplayResult,
  AgentRun,
  AgentStatus,
  ComponentRecordFrame,
  ConnectionStatusFrame,
  ContextSectionFrame,
  KnowledgeAuditEntry,
  KnowledgeClaimFrame,
  KnowledgeContradictionFrame,
  KnowledgeMettaStatus,
  LogicEngineHealth,
  LogicResultFrame,
  MemoryFileFrame,
  OracleEngineHealth,
  OracleOperationInfo,
  OracleResultFrame,
  AutonomyStatus,
  SelfStatus,
  LearningStatus,
  RlfpStatus,
  LoopStatus,
  AnalysisStatus,
  RlStatus,
  FocusStatus,
  FacultyStatus,
  NlStatus,
  PremiseStatus,
  SchemaStatus,
  TransportStatus,
} from '@senars/protocol/index';

export type { GraphNodeData };

import type { BlockKind } from '../core/block-descriptors';
import { DEFAULT_UI_CONFIG, type UiConfig } from '../core/config-schema';
import { loadConfig, saveConfig } from '../core/workspace-state';
import type { SemanticBlock } from '../core/workspace-graph';
import { attendFocus, tierOf, tierToZoom } from '../framework/attention-runtime';
import {
  type Aspect,
  DEFAULT_ASPECT,
  type FocusRef,
  focus,
  focusEquals,
  focusKey,
  LIVE,
  MIND_FOCUS,
  type TimeRef,
} from '../framework/coordinates';
import { createFocusStack, type FocusStack } from '../framework/focus-stack';

// Re-export focus types for consumers
export type { FocusRef, FocusStack };

let wsSocket: WebSocket | null = null;

export function setWsClient(socket: WebSocket): void {
  wsSocket = socket;
}

function sendMessage(msg: Record<string, unknown>): void {
  wsSocket?.send(JSON.stringify(msg));
}

import { emptyWorkspaceGraph, type WorkspaceGraph } from '../core/workspace-graph';

type Listener<T> = (value: T) => void;
type Unsubscriber = () => void;

interface Readable<T> {
  get(): T;
  subscribe(fn: Listener<T>): Unsubscriber;
}

interface Writable<T> extends Readable<T> {
  set(value: T): void;
}

class Atom<T> implements Writable<T> {
  private _value: T;
  private listeners = new Set<Listener<T>>();

  constructor(initial: T) {
    this._value = initial;
  }

  get() {
    return this._value;
  }

  set(value: T) {
    this._value = value;
    for (const fn of this.listeners) fn(value);
  }

  subscribe(fn: Listener<T>): Unsubscriber {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}

export const atom = <T>(initial: T) => new Atom(initial);

export type { Readable, Writable };

export interface TelemetryData {
  reasoning_hz: number[];
  tokens_per_sec: number[];
  memory_mb: number[];
  ws_latency_ms: number[];
}

export interface CognitiveMetricsData {
  activeConcepts: number;
  totalConcepts: number;
  derivationsPerSec: number;
  contradictionCount: number;
  workingMemorySize: number;
  goalUrgencyDistribution?: Record<string, number>;
}

export interface CognitiveMeta {
  truncated: boolean;
  totalHidden: number;
}

export interface ServerErrorRecord {
  code: string;
  message: string;
  at: number;
}

export interface RevisionEntry {
  truth: { frequency: number; confidence: number };
  stampId: string;
  timestamp: number;
  source: 'input' | 'derivation' | 'revision' | 'inference';
}

const initialConfig: UiConfig = (() => {
  try {
    return loadConfig();
  } catch {
    return DEFAULT_UI_CONFIG;
  }
})();

export const $pendingInput = atom<string | null>(null);
export const $demoMode = atom<boolean>(false);
export const $agentComponents = atom<ComponentRecordFrame[]>([]);
export const $connections = atom<ConnectionStatusFrame[]>([]);
export const $channels = atom<ComponentRecordFrame[]>([]);
export const $memoryFiles = atom<MemoryFileFrame[]>([]);
export const $memoryContent = atom<{ path: string; content: string } | null>(null);
export const $memoryBudget = atom<{ maxChars?: number; usedChars?: number; overflow: boolean }>({ overflow: false });
export const $contextSections = atom<ContextSectionFrame[]>([]);
export const $contextTruncations = atom<string[]>([]);
export const $knowledgeContradictions = atom<KnowledgeContradictionFrame[]>([]);
export const $knowledgeClaims = atom<KnowledgeClaimFrame[]>([]);
export const $knowledgeClaim = atom<KnowledgeClaimFrame | null>(null);
export const $knowledgeAudit = atom<KnowledgeAuditEntry[]>([]);
export const $mettaResult = atom<{
  query: string;
  atoms: string[];
  result?: string;
  error?: string;
  mode?: 'auto' | 'filter' | 'eval' | 'define' | 'reset';
  format?: 'list' | 'eval' | 'define' | 'reset' | 'error';
  space?: string;
  trace?: string[];
  unavailable?: boolean;
} | null>(null);
export const $mettaStatus = atom<KnowledgeMettaStatus | null>(null);
export const $arcadeCatalog = atom<{ games: ArcadeGame[]; arms: ArcadeArm[] }>({ games: [], arms: [] });
export const $arcadeResult = atom<ArcadeResultFrame | null>(null);
export const $arcadeHistory = atom<ArcadeResultFrame[]>([]);
export const $logicEngines = atom<LogicEngineHealth[]>([]);
export const $logicResult = atom<LogicResultFrame | null>(null);
export const $logicHistory = atom<LogicResultFrame[]>([]);
export const $oracleEngines = atom<OracleEngineHealth[]>([]);
export const $oracleOperations = atom<OracleOperationInfo[]>([]);
export const $oracleResult = atom<OracleResultFrame | null>(null);
export const $oracleHistory = atom<OracleResultFrame[]>([]);
export const $autonomyStatus = atom<AutonomyStatus | null>(null);
export const $selfStatus = atom<SelfStatus | null>(null);
export const $learningStatus = atom<LearningStatus | null>(null);
export const $rlfpStatus = atom<RlfpStatus | null>(null);
export const $loopStatus = atom<LoopStatus | null>(null);
export const $analysisStatus = atom<AnalysisStatus | null>(null);
export const $rlStatus = atom<RlStatus | null>(null);
export const $focusStatus = atom<FocusStatus | null>(null);
export const $facultyStatus = atom<FacultyStatus | null>(null);
export const $nlStatus = atom<NlStatus | null>(null);
export const $premiseStatus = atom<PremiseStatus | null>(null);
export const $schemaStatus = atom<SchemaStatus | null>(null);
export const $transportStatus = atom<TransportStatus | null>(null);
export const $artifacts = atom<ArtifactFrame[]>([]);
export const $artifactContent = atom<{ id: string; title: string; format: ArtifactFormat; content: string } | null>(null);
export const $artifactExport = atom<{ filename: string; format: ArtifactFormat; content: string } | null>(null);
export const $shareUrl = atom<string | null>(null);
export const $agentCheckpoints = atom<AgentCheckpointSummary[]>([]);
export const $agentReplay = atom<AgentReplayResult | null>(null);
export const $agentBootstrap = atom<AgentBootstrapResult | null>(null);
export const $agentComponentSource = atom<{ id: string; source: string; previous?: string } | null>(null);
export const $agentComponentTest = atom<{ id: string; ok: boolean; value: unknown; error?: string } | null>(null);
export const $agentStatus = atom<AgentStatus | null>(null);
export const $agentBackends = atom<AgentBackendDescriptor[]>([]);
export const $agentActivity = atom<AgentActivityEntry[]>([]);
export const $agentRuns = atom<AgentRun[]>([]);
export const $agentPending = atom<string[]>([]);
export const $agentApprovals = atom<AgentApproval[]>([]);
export const $agentLearning = atom<{ proposals: ImprovementProposal[]; stats: LearningStats }>({
  proposals: [],
  stats: { feedback: 0, proposed: 0, applied: 0, rejected: 0 },
});
export const $agentDelegations = atom<{ plan: DelegationPlan; status: string }[]>([]);
export const $agentBudget = atom<{ runId: string; budget: RunBudget; decisions: BudgetDecision[] } | null>(null);
export const $agentCognition = atom<{
  metta?: { query: string; result?: string; error?: string };
  nal?: NalTransformResult;
}>({});
export const $agentSelfMod = atom<{ enabled: boolean; allowedPaths: string[] }>({ enabled: false, allowedPaths: [] });
export const $chatMessages = atom<ChatMessage[]>([]);
export const $streamingDelta = atom<string>('');
export const $graphNodes = atom<Map<string, GraphNodeData>>(new Map());
export const $graphEdges = atom<Map<string, Record<string, any>>>(new Map());
export const $graphMeta = atom<CognitiveMeta>({ truncated: false, totalHidden: 0 });
export const $config = atom<UiConfig>(initialConfig);
export const $telemetry = atom<TelemetryData>({
  reasoning_hz: [],
  tokens_per_sec: [],
  memory_mb: [],
  ws_latency_ms: [],
});
export const $cognitiveMetrics = atom<CognitiveMetricsData | null>(null);
export const $connectionState = atom<
  'connecting' | 'connected' | 'reconnecting' | 'disconnected' | 'standalone'
>('connecting');
export const $lastSeqId = atom<number | null>(null);

const SERVER_ERROR_CAP = 20;
export const $serverErrors = atom<ServerErrorRecord[]>([]);

export function pushServerError(code: string, message: string): void {
  $serverErrors.set([
    ...$serverErrors.get().slice(-(SERVER_ERROR_CAP - 1)),
    { code, message, at: Date.now() },
  ]);
}

export const $cognitiveEvents = atom<CognitiveEvent[]>([]);

const COGNITIVE_EVENTS_CAP = 500;
export function pushCognitiveEvents(events: CognitiveEvent[]): void {
  $cognitiveEvents.set([
    ...$cognitiveEvents.get().slice(-(COGNITIVE_EVENTS_CAP - events.length)),
    ...events,
  ]);
}

export function clearCognitiveEvents(): void {
  $cognitiveEvents.set([]);
}

const CONFIG_CHANGES_CAP = 100;
export const $configChanges = atom<SemanticBlock<'config-change'>[]>([]);

export function pushConfigChange(block: SemanticBlock<'config-change'>): void {
  $configChanges.set([...$configChanges.get().slice(-(CONFIG_CHANGES_CAP - 1)), block]);
}

export function clearConfigChanges(): void {
  $configChanges.set([]);
}

export const $webllmAvailable = atom<boolean>(false);
export const $webllmActive = atom<boolean>(false);
export const $webllmModel = atom<string>('');

export const $controlMode = atom<boolean>(false);
export const $reasoningRunning = atom<boolean>(false);
export const $runTerminations = atom<ReadonlyArray<{ scope: string; reason: string }>>([]);

/** Cycle control state (§18.2) — the kernel's micro-tick is the UI's clock. */
export type CycleState = 'running' | 'paused' | 'stepping';

export const $cycleState = atom<CycleState>('running');
export const $cycleCount = atom<number>(0);
export const $cycleSpeed = atom<number>(1); // cycles per second when running

/** Request the kernel to run/pause/step/rewind. */
export function setCycleState(state: CycleState): void {
  $cycleState.set(state);
  if (state === 'running') {
    $reasoningRunning.set(true);
  } else if (state === 'paused') {
    $reasoningRunning.set(false);
  }
}

/** Step one cycle forward. */
export function stepCycle(): void {
  $cycleState.set('stepping');
  $reasoningRunning.set(true);
  // The kernel will execute one cycle and then set state back to paused
  sendMessage({ type: 'cycle.step' });
}

/** Rewind to a previous cycle (counterfactual replay). */
export function rewindCycle(targetCycle: number): void {
  sendMessage({ type: 'cycle.rewind', targetCycle });
}

export const $workspaceGraph = atom<WorkspaceGraph>(emptyWorkspaceGraph());
// Boot default surface (TODO21 area F swap): SpaceGraph graph-3d — a
// stranger's first view shows the reasoning workspace legibly, where the
// graph-2d fit-to-view boot rendered glyphs tiny at 16% zoom.
export const $activeRenderer = atom<string>('graph-3d');

/** The UI.17 focus stack — one focus, reversible navigation (§2, §16 Step 3). */
export const $focusStack = createFocusStack(MIND_FOCUS);

/** The current focus — derived from the stack for easy reading. */
export const $focus = atom<FocusRef>(MIND_FOCUS);
$focusStack.subscribe((ref) => $focus.set(ref));

/** The aspect of the current focus — which projection to render (§7). */
export const $aspect = atom<Aspect>(DEFAULT_ASPECT);

/** The depth of the current focus — containment expansion level (§8). */
export const $depth = atom<number>(0);

/** The time reference of the current focus — live, at, or range (§9). */
export const $time = atom<TimeRef>(LIVE);

export function setActiveRenderer(id: string): void {
  $activeRenderer.set(id);
}

/** Map a workspace block to its FocusRef (§16 Step 3). */
function blockToFocusRef(block: SemanticBlock): FocusRef {
  switch (block.kind) {
    // Conversation / structural
    case 'turn':
      return focus.turn(block.id);
    case 'section':
    case 'heading':
      return focus.concept(block.id);
    case 'paragraph':
    case 'list':
    case 'raw':
      return focus.concept(block.id);

    // Epistemic content
    case 'claim':
      return focus.concept(block.id);
    case 'goal':
      return focus.goal(block.id);
    case 'question':
      return focus.task(block.id, 'question');
    case 'answer':
      return focus.task(block.id, 'belief');

    // Derivation / proof
    case 'derivation':
      return focus.derivation(block.id);
    case 'derivation-record':
      return focus.step(block.id, 0);

    // Judgments / gates
    case 'gate-decision':
      return focus.judgment(block.id);

    // Artifacts
    case 'table':
    case 'code':
    case 'math':
    case 'image':
    case 'diagram':
    case 'chart':
    case 'citation':
      return focus.concept(block.id);

    // Tool interactions
    case 'tool-call':
    case 'tool-result':
      return focus.event(block.id);

    // System events
    case 'config-change':
    case 'command':
    case 'error':
    case 'budget':
      return focus.event(block.id);

    default:
      return focus.concept(block.id);
  }
}

export function setWorkspaceFocus(ref?: string): void {
  const current = $workspaceGraph.get();
  if (current.focus === ref) return;
  $workspaceGraph.set({ ...current, focus: ref });
  if (ref) {
    const block = current.blocks.get(ref);
    if (block) {
      $focusStack.set(blockToFocusRef(block));
    }
  }
}

export function revealBlock(ref?: string): void {
  $activeRenderer.set('notebook');
  setWorkspaceFocus(ref);
}

export function setWorkspaceSelection(refs: Iterable<string>): void {
  $workspaceGraph.set({ ...$workspaceGraph.get(), selection: new Set(refs) });
}

export const $collapsedBlocks = atom<ReadonlySet<string>>(new Set());

export const $neighborhoodDepth = atom(2);

export function setNeighborhoodDepth(depth: number): void {
  $neighborhoodDepth.set(Math.min(Math.max(Math.round(depth), 1), 3));
}

export function setAspect(aspect: Aspect): void {
  $aspect.set(aspect);
}

export function setDepth(depth: number): void {
  $depth.set(Math.max(0, Math.floor(depth)));
}

export function setTime(time: TimeRef): void {
  $time.set(time);
}

export function toggleCollapsed(ref: string): void {
  const next = new Set($collapsedBlocks.get());
  if (next.has(ref)) next.delete(ref);
  else next.add(ref);
  $collapsedBlocks.set(next);
}

export function setCollapsed(refs: ReadonlySet<string>): void {
  const current = $collapsedBlocks.get();
  if (refs.size === current.size && [...refs].every((ref) => current.has(ref))) return;
  $collapsedBlocks.set(new Set(refs));
}

export const $capabilityFilter = atom<string | 'all'>('all');

if (typeof window !== 'undefined') {
  $config.subscribe((config) => {
    saveConfig(config);
  });
}

export {
  // UI.17 attention runtime
  attendFocus,
  blockToFocusRef,
  emptyWorkspaceGraph,
  type SemanticBlock,
  tierOf,
  tierToZoom,
  type WorkspaceGraph,
};

export type TestApiStorePath =
  | 'chatMessages'
  | 'streamingDelta'
  | 'graphNodes'
  | 'graphEdges'
  | 'graphMeta'
  | 'config'
  | 'telemetry'
  | 'cognitiveMetrics'
  | 'connectionState'
  | 'lastSeqId'
  | 'serverErrors'
  | 'cognitiveEvents'
  | 'configChanges'
  | 'webllmAvailable'
  | 'webllmActive'
  | 'webllmModel'
  | 'controlMode'
  | 'reasoningRunning'
  | 'runTerminations'
  | 'workspaceGraph'
  | 'activeRenderer'
  | 'collapsedBlocks'
  | 'neighborhoodDepth'
  | 'capabilityFilter'
  | 'focus'
  | 'aspect'
  | 'depth'
  | 'time';

const storeAtoms = {
  chatMessages: $chatMessages,
  streamingDelta: $streamingDelta,
  graphNodes: $graphNodes,
  graphEdges: $graphEdges,
  graphMeta: $graphMeta,
  config: $config,
  telemetry: $telemetry,
  cognitiveMetrics: $cognitiveMetrics,
  connectionState: $connectionState,
  lastSeqId: $lastSeqId,
  serverErrors: $serverErrors,
  cognitiveEvents: $cognitiveEvents,
  configChanges: $configChanges,
  webllmAvailable: $webllmAvailable,
  webllmActive: $webllmActive,
  webllmModel: $webllmModel,
  controlMode: $controlMode,
  reasoningRunning: $reasoningRunning,
  runTerminations: $runTerminations,
  workspaceGraph: $workspaceGraph,
  activeRenderer: $activeRenderer,
  collapsedBlocks: $collapsedBlocks,
  neighborhoodDepth: $neighborhoodDepth,
  capabilityFilter: $capabilityFilter,
  focus: $focus,
  aspect: $aspect,
  depth: $depth,
  time: $time,
} satisfies Record<TestApiStorePath, Readable<unknown>>;

export function exposeKernelTestApi(): void {
  if (typeof window === 'undefined') return;
  const w = window as unknown as {
    __testApi?: Record<string, unknown>;
    __testApiExposed?: boolean;
  };
  w.__testApi = {
    ...w.__testApi,
    store: {
      getState: (path: string) => storeAtoms[path as TestApiStorePath]?.get(),
      setState: (path: string, value: unknown) => {
        const entry = storeAtoms[path as TestApiStorePath] as
          | { set?: (v: unknown) => void }
          | undefined;
        if (!entry?.set) throw new Error(`Unknown or read-only store path: ${path}`);
        entry.set(value);
      },
    },
    connection: { getState: () => $connectionState.get() },
    send: (msg: Record<string, unknown>) => sendMessage(msg),
  };
  w.__testApiExposed = true;
}

if (typeof window !== 'undefined') exposeKernelTestApi();
