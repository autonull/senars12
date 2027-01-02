import type {
  ChatMessage,
  CognitiveEvent,
  GraphNodeData,
  GraphOp,
  IncomingFromServer,
} from '@senars/core';
import { generateId, makeId } from '@senars/util/id';
import { truncate } from '@senars/util/text';
import { edgeKey, extractTerm } from '../../shared/index';
import { decayAttentionField } from '../framework/attention-runtime';
import { saveLogicResult } from './document';
import { dispatchCommand } from './commands';
import { DEFAULT_UI_CONFIG, UiConfigSchema } from './config-schema';
import { settleControl } from './control-channel';
import { applyLmStatus } from './lm-provider';
import { settleParserTranslation } from './parser-channel';
import type { CognitiveMetricsData } from './store';
import {
  $activeLens,
  $artifactContent,
  $artifactExport,
  $artifacts,
  $agentBootstrap,
  $agentCheckpoints,
  $agentReplay,
  $agentComponentSource,
  $agentComponentTest,
  $agentComponents,
  $agentActivity,
  $agentBackends,
  $agentPending,
  $agentApprovals,
  $agentBudget,
  $agentCognition,
  $agentDelegations,
  $agentLearning,
  $agentRuns,
  $agentSelfMod,
  $agentStatus,
  $chatMessages,
  $cognitiveEvents,
  $cognitiveMetrics,
  $config,
  $connections,
  $channels,
  $contextSections,
  $contextTruncations,
  $knowledgeAudit,
  $knowledgeClaim,
  $knowledgeClaims,
  $knowledgeContradictions,
  $memoryBudget,
  $memoryContent,
  $memoryFiles,
  $mettaResult,
  $mettaStatus,
  $arcadeCatalog,
  $arcadeHistory,
  $arcadeResult,
  $logicEngines,
  $logicHistory,
  $logicResult,
  $oracleEngines,
  $oracleHistory,
  $oracleOperations,
  $oracleResult,
  $autonomyStatus,
  $selfStatus,
  $learningStatus,
  $rlfpStatus,
  $loopStatus,
  $analysisStatus,
  $rlStatus,
  $focusStatus,
  $facultyStatus,
  $nlStatus,
  $premiseStatus,
  $schemaStatus,
  $transportStatus,
  $shareUrl,
  $cycleCount,
  $cycleState,
  $graphEdges,
  $graphMeta,
  $graphNodes,
  $lastSeqId,
  $lensFields,
  $nodeHistory,
  $reasoningRunning,
  $streamingDelta,
  $telemetry,
  $workingMemory,
  pushCognitiveEvents,
  pushServerError,
  registerLens,
  type UiConfig,
} from './store';

const TELEMETRY_WINDOW = 300;

/** Convert legacy server config format (Record<string, ConfigFieldType>) to UiConfig. */
function convertLegacyConfig(legacyConfig: Record<string, any>): UiConfig {
  const result: Partial<UiConfig> = {};
  for (const [key, field] of Object.entries(legacyConfig)) {
    if (field && typeof field === 'object' && 'value' in field) {
      const value = field.value;
      if (key.startsWith('nars.')) {
        const narsKey = key.replace('nars.', '');
        if (!result.nars) result.nars = {} as UiConfig['nars'];
        (result.nars as Record<string, unknown>)[narsKey] = value;
      } else if (key.startsWith('llm.')) {
        // Legacy LLM config - map to provider
        const providerKey = key.replace('llm.', '');
        if (!result.provider) result.provider = {} as UiConfig['provider'];
        (result.provider as Record<string, unknown>)[providerKey] = value;
      } else if (key.startsWith('adaptive.')) {
        const path = key.slice('adaptive.'.length).split('.');
        let target = result.adaptive as Record<string, unknown> | undefined;
        if (!target) {
          target = {} as UiConfig['adaptive'];
          result.adaptive = target as UiConfig['adaptive'];
        }
        for (let i = 0; i < path.length - 1; i++) {
          const segment = path[i];
          if (segment === undefined) continue;
          if (typeof target[segment] !== 'object' || target[segment] === null) {
            target[segment] = {};
          }
          target = target[segment] as Record<string, unknown>;
        }
        const last = path.at(-1);
        if (last) target[last] = value;
      }
    }
  }
  // Fill in defaults for missing fields; server schemas never carry client UI
  // preferences (theme, shell layout, …), so keep the local choices on top.
  const parsed = UiConfigSchema.parse({ ...DEFAULT_UI_CONFIG, ...result });
  const current = $config.get();
  const merged: Record<string, unknown> = { ...parsed };
  for (const key of LOCAL_UI_PREFERENCE_KEYS) merged[key] = current[key];
  return UiConfigSchema.parse(merged);
}

const LOCAL_UI_PREFERENCE_KEYS = [
  'theme',
  'density',
  'motion',
  'shellPreset',
  'shellTopbar',
  'shellWorkspaceTabs',
  'shellToolbar',
  'shellHud',
  'shellMinimap',
  'shellDrawerSide',
  'shellDrawerOpen',
  'shellPanels',
  'shellComposer',
  'shellTour',
  'shellEmptyState',
  'defaultRenderer',
  'defaultLens',
  'defaultLayout',
  'panels',
  'showTelemetry',
  'showMinimap',
  'autoConnect',
  'debugMode',
] as const;

/** Adds a user chat message to the store and triggers graph update. */
export function addUserMessage(content: string, mode?: string, contexts?: string[]): void {
  const chat: ChatMessage = {
    id: generateId('user'),
    role: 'user',
    content,
    mode,
    contexts,
    timestamp: Date.now(),
    term: extractTerm(content),
    parentId: null,
    threadRootId: generateId('thread'),
    supports: [],
    contradicts: [],
    derivesFrom: [],
  };
  $chatMessages.set([...$chatMessages.get(), chat]);
}

/** Adds an agent chat message to the store — the visible half of a control answer. */
export function addAgentMessage(content: string, mode?: string): void {
  const id = generateId('agent');
  const chat: ChatMessage = {
    id,
    role: 'agent',
    content,
    mode,
    timestamp: Date.now(),
    term: extractTerm(content),
    parentId: null,
    threadRootId: id,
    supports: [],
    contradicts: [],
    derivesFrom: [],
  };
  $chatMessages.set([...$chatMessages.get(), chat]);
}

/** Applies an incoming server message to the client state and optionally updates the graph. */
export function applyServerMessage(msg: IncomingFromServer): void {
  switch (msg.type) {
    case 'components.listed':
      $agentComponents.set(msg.components);
      break;

    case 'components.content':
      $agentComponentSource.set({ id: msg.id, source: msg.source, previous: msg.previous });
      break;

    case 'components.testResult':
      $agentComponentTest.set({ id: msg.id, ok: msg.ok, value: msg.value, error: msg.error });
      break;

    case 'connections.listed':
      $connections.set(msg.connections);
      $channels.set(msg.channels);
      break;

    case 'memory.listed':
      $memoryFiles.set(msg.files);
      $memoryBudget.set({
        maxChars: msg.maxChars,
        usedChars: msg.usedChars,
        overflow: msg.overflow,
      });
      break;

    case 'memory.content':
      $memoryContent.set({ path: msg.path, content: msg.content });
      break;

    case 'memory.written':
      $memoryContent.set(null);
      break;

    case 'context.previewed':
      $contextSections.set(msg.sections);
      $contextTruncations.set(msg.truncations);
      break;

    case 'knowledge.claimsListed':
      $knowledgeClaims.set(msg.claims);
      break;

    case 'knowledge.contradictionsListed':
      $knowledgeContradictions.set(msg.contradictions);
      break;

    case 'knowledge.claimDetail':
      $knowledgeClaim.set(msg.claim);
      break;

    case 'knowledge.audited':
      $knowledgeAudit.set(msg.entries);
      break;

    case 'knowledge.mettaResult':
      $mettaResult.set({
        query: msg.query,
        atoms: msg.atoms,
        result: msg.result,
        error: msg.error,
        mode: msg.mode,
        format: msg.format,
        space: msg.space,
        trace: msg.trace,
        unavailable: msg.unavailable,
      });
      break;

    case 'knowledge.mettaStatus':
      $mettaStatus.set(msg.status);
      break;

    case 'arcade.catalogListed':
      $arcadeCatalog.set({ games: msg.games, arms: msg.arms });
      break;

    case 'arcade.result': {
      $arcadeResult.set(msg);
      const rest = msg.id
        ? $arcadeHistory.get().filter((item) => item.id !== msg.id)
        : $arcadeHistory.get();
      $arcadeHistory.set([msg, ...rest].slice(0, 30));
      break;
    }

    case 'logic.enginesListed':
      $logicEngines.set(msg.engines);
      break;

    case 'logic.result': {
      $logicResult.set(msg);
      const rest = msg.id
        ? $logicHistory.get().filter((item) => item.id !== msg.id)
        : $logicHistory.get();
      $logicHistory.set([msg, ...rest].slice(0, 50));
      saveLogicResult(msg);
      break;
    }

    case 'oracle.enginesListed':
      $oracleEngines.set(msg.engines);
      $oracleOperations.set(msg.operations);
      break;

    case 'oracle.result': {
      $oracleResult.set(msg);
      const rest = msg.id
        ? $oracleHistory.get().filter((item) => item.id !== msg.id)
        : $oracleHistory.get();
      $oracleHistory.set([msg, ...rest].slice(0, 30));
      break;
    }

    case 'autonomy.statusListed':
      $autonomyStatus.set(msg.status);
      break;

    case 'self.statusListed':
      $selfStatus.set(msg.status);
      break;

    case 'learning.statusListed':
      $learningStatus.set(msg.status);
      break;

    case 'rlfp.statusListed':
      $rlfpStatus.set(msg.status);
      break;

    case 'loop.statusListed':
      $loopStatus.set(msg.status);
      break;

    case 'analysis.statusListed':
      $analysisStatus.set(msg.status);
      break;

    case 'rl.statusListed':
      $rlStatus.set(msg.status);
      break;

    case 'focus.statusListed':
      $focusStatus.set(msg.status);
      break;

    case 'faculty.statusListed':
      $facultyStatus.set(msg.status);
      break;

    case 'nl.statusListed':
      $nlStatus.set(msg.status);
      break;

    case 'premise.statusListed':
      $premiseStatus.set(msg.status);
      break;

    case 'schema.statusListed':
      $schemaStatus.set(msg.status);
      break;

    case 'transport.statusListed':
      $transportStatus.set(msg.status);
      break;

    case 'artifacts.listed':
      $artifacts.set(msg.artifacts);
      break;

    case 'artifacts.content':
      $artifactContent.set({
        id: msg.id,
        title: msg.title,
        format: msg.format,
        content: msg.content,
      });
      break;

    case 'artifacts.exported':
      $artifactExport.set({ filename: msg.filename, format: msg.format, content: msg.content });
      break;

    case 'share.created':
      $shareUrl.set(msg.url);
      break;

    case 'agent.bootstrapped':
      $agentBootstrap.set(msg.result);
      break;

    case 'agent.checkpointsListed':
      $agentCheckpoints.set(msg.checkpoints);
      break;

    case 'agent.replayed':
      $agentReplay.set({
        checkpoint: msg.checkpoint,
        current: msg.current,
        diff: msg.diff,
        timeline: msg.timeline,
      });
      break;

    case 'agent.status':
      $agentStatus.set(msg.status);
      if (msg.status.engine === 'adaptive') $reasoningRunning.set(false);
      break;

    case 'agent.backends':
      $agentBackends.set(msg.backends);
      break;

    case 'agent.activity':
      $agentActivity.set(msg.entries);
      break;

    case 'agent.runs':
      $agentRuns.set(msg.runs);
      break;

    case 'agent.pending':
      $agentPending.set(msg.pending);
      break;

    case 'approvals.listed':
      $agentApprovals.set(msg.approvals);
      break;

    case 'approvals.resolved':
      $agentApprovals.set($agentApprovals.get().filter((item) => item.id !== msg.id));
      break;

    case 'learning.feedbackRecorded':
      $agentLearning.set({ proposals: msg.proposal ? [msg.proposal, ...$agentLearning.get().proposals] : $agentLearning.get().proposals, stats: msg.stats });
      break;

    case 'learning.proposalsListed':
      $agentLearning.set({ proposals: msg.proposals, stats: msg.stats });
      break;

    case 'learning.decided':
      if (msg.proposal) {
        const proposals = $agentLearning.get().proposals.map((p) => (p.id === msg.proposal!.id ? msg.proposal! : p));
        $agentLearning.set({ ...$agentLearning.get(), proposals });
      }
      break;

    case 'delegation.rolesListed':
      break;

    case 'delegation.listed':
      $agentDelegations.set(msg.delegations);
      break;

    case 'delegation.dispatched':
      $agentDelegations.set([...$agentDelegations.get(), { plan: msg.plan, status: 'running' }]);
      break;

    case 'cognition.mettaEvaluated':
      $agentCognition.set({ ...$agentCognition.get(), metta: { query: msg.query, result: msg.result, error: msg.error } });
      break;

    case 'cognition.nalTransformed':
      $agentCognition.set({ ...$agentCognition.get(), nal: msg.result });
      break;

    case 'governance.budgeted':
      $agentBudget.set({ runId: msg.runId, budget: msg.budget, decisions: msg.decisions });
      break;

    case 'governance.decisionsListed':
      $agentBudget.set({ ...($agentBudget.get() ?? { runId: '', budget: { maxSteps: 0, maxTokens: 0, usedSteps: 0, usedTokens: 0, pressure: 0 } }), decisions: msg.decisions });
      break;

    case 'selfmod.proposed':
      $agentLearning.set({
        proposals: [msg.proposal, ...$agentLearning.get().proposals.filter((p) => p.id !== msg.proposal.id)],
        stats: $agentLearning.get().stats,
      });
      break;

    case 'selfmod.statusListed':
      $agentSelfMod.set({ enabled: msg.enabled, allowedPaths: msg.allowedPaths });
      break;

    case 'chat.agent.stream':
      $streamingDelta.set($streamingDelta.get() + msg.delta);
      break;

    case 'chat.agent.complete': {
      const id = msg.messageId ?? generateId('agent');
      const chatMsg: ChatMessage = {
        id,
        role: 'agent',
        content: msg.content,
        timestamp: Date.now(),
        term: extractTerm(msg.content),
        parentId: null,
        threadRootId: id,
        supports: [],
        contradicts: [],
        derivesFrom: [],
      };
      $chatMessages.set([...$chatMessages.get(), chatMsg]);
      $streamingDelta.set('');
      break;
    }

    case 'cognitive.delta':
      applyGraphOps(msg.ops);
      $lastSeqId.set(msg.seqId);
      if (msg.lens) $activeLens.set(msg.lens);
      if (msg.meta)
        $graphMeta.set({
          truncated: msg.meta.truncated ?? false,
          totalHidden: msg.meta.totalHidden ?? 0,
        });
      // Drive UI attention decay on each kernel cycle (§18.2)
      // Use cycleIntervalMs if provided by server, otherwise default ~1s
      decayAttentionField((msg as any).cycleIntervalMs);
      break;

    case 'config.schema':
      $config.set(convertLegacyConfig(msg.data));
      break;

    case 'state.snapshot':
      $lastSeqId.set(msg.seqId);
      applyFullSnapshot(
        {
          ...msg.data,
          config: convertLegacyConfig(msg.data.config),
        }
      );
      break;

    case 'telemetry':
      appendTelemetry(msg);
      break;

    case 'lens.list':
      for (const spec of msg.lenses) {
        registerLens(spec);
      }
      break;

    case 'lens.defined':
      registerLens(msg.lens);
      break;

    case 'lens.fields':
      $lensFields.set(msg.fields);
      break;

    case 'node.history':
      $nodeHistory.set(msg.history);
      break;

    case 'lm.status':
      applyLmStatus(msg.data);
      break;

    case 'parser.translate.result':
      settleParserTranslation(msg);
      break;

    case 'reasoning.control.response':
      settleControl(msg.seqId, {
        ok: msg.ok,
        message: msg.message,
        seqId: msg.seqId,
        answer: msg.answer,
        termination: msg.termination,
      });
      break;

    case 'ui.command':
      if (!dispatchCommand(msg.command, msg.args ?? {})) {
        console.warn('[UI] Unknown ui.command:', msg.command);
      }
      break;

    case 'cognitive.events':
      pushCognitiveEvents(msg.events);
      break;

    case 'cycle.state':
      $cycleState.set(msg.state);
      $cycleCount.set(msg.cycleCount ?? 0);
      $reasoningRunning.set(msg.state === 'running' && $agentStatus.get()?.engine !== 'adaptive');
      break;

    case 'server.error':
      pushServerError(msg.code, msg.message);
      console.error('[Server]', msg.code, msg.message, msg.context ?? '');
      break;
  }
}

function applyFullSnapshot(
  data: {
    graph: { nodes: GraphNodeData[]; edges: Record<string, any>[] };
    workingMemory: (string | { id: string })[];
    config: UiConfig;
  }
): void {
  const nodes = new Map<string, GraphNodeData>(
    data.graph.nodes.map((n) => [n.id ?? makeId(), n] as [string, GraphNodeData])
  );
  const edges = new Map<string, Record<string, any>>(
    data.graph.edges.map((e) => [edgeKey(e.source, e.target), e])
  );
  $graphNodes.set(nodes);
  $graphEdges.set(edges);
  $config.set(data.config);
  $workingMemory.set(
    data.workingMemory?.map((item) => (typeof item === 'object' ? item.id : String(item))) ?? []
  );
}

function applyGraphOps(ops: GraphOp[]): void {
  const nodes = new Map($graphNodes.get());
  const edges = new Map($graphEdges.get());
  for (const op of ops) {
    switch (op.action) {
      case 'add_node':
        nodes.set(op.id, op.data);
        break;
      case 'update_node': {
        const existing = nodes.get(op.id);
        if (existing) {
          const updated = { ...existing, ...op.data } as GraphNodeData;
          nodes.set(op.id, updated);
        }
        break;
      }
      case 'remove_node':
        nodes.delete(op.id);
        break;
      case 'add_edge': {
        if (!nodes.has(op.source) || !nodes.has(op.target)) break;
        const edgeData = { ...op.data, source: op.source, target: op.target };
        edges.set(edgeKey(op.source, op.target), edgeData);
        break;
      }
      case 'remove_edge':
        edges.delete(edgeKey(op.source, op.target));
        break;
    }
  }
  $graphNodes.set(nodes);
  $graphEdges.set(edges);
}

function pushWindow(arr: number[], v: number): number[] {
  if (arr.length >= TELEMETRY_WINDOW) {
    arr.shift();
  }
  arr.push(v);
  return arr;
}

function appendTelemetry(msg: {
  metrics: {
    reasoning_hz: number;
    tokens_per_sec: number;
    memory_mb: number;
    ws_latency_ms: number;
  };
  cognitive?: CognitiveMetricsData;
}): void {
  const t = $telemetry.get();
  $telemetry.set({
    reasoning_hz: pushWindow(t.reasoning_hz, msg.metrics.reasoning_hz),
    tokens_per_sec: pushWindow(t.tokens_per_sec, msg.metrics.tokens_per_sec),
    memory_mb: pushWindow(t.memory_mb, msg.metrics.memory_mb),
    ws_latency_ms: pushWindow(t.ws_latency_ms, msg.metrics.ws_latency_ms),
  });
  if (msg.cognitive) $cognitiveMetrics.set(msg.cognitive);
}
