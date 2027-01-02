/**
 * Protocol specifications — the single, handler-agnostic source of truth for the
 * wire protocol. Each entry names a message type, its direction, and its zod
 * schema. The client catalog (`createClientProtocolCatalog`) and the server
 * catalog (`server/protocol-server.ts`) are both derived from this table, so a
 * schema cannot drift between the two ends.
 *
 * Deliberately free of handler bodies: the client must never import the server's
 * handlers (that would drag `@senars/nar` and its native deps into the browser).
 */

import {
  ArcadeCatalogListedMsg,
  ArcadeCatalogMsg,
  ArcadeResultMsg,
  ArcadeRunMsg,
  ArtifactsContentMsg,
  ArtifactsExportedMsg,
  ArtifactsExportMsg,
  ArtifactsListedMsg,
  ArtifactsListMsg,
  ArtifactsReadMsg,
  ShareCreatedMsg,
  ShareCreateMsg,
  AgentBootstrapMsg,
  AgentBootstrappedMsg,
  ComponentsContentMsg,
  ComponentsDiffMsg,
  ComponentsListedMsg,
  ComponentsListMsg,
  ComponentsReadMsg,
  ComponentsRollbackMsg,
  ComponentsSetEnabledMsg,
  ComponentsTestMsg,
  ComponentsTestResultMsg,
  ConnectionsConfigureMsg,
  ConnectionsListedMsg,
  ConnectionsListMsg,
  ContextPreviewedMsg,
  ContextPreviewMsg,
  KnowledgeActedMsg,
  KnowledgeActMsg,
  KnowledgeAuditedMsg,
  KnowledgeAuditMsg,
  KnowledgeMettaQueryMsg,
  KnowledgeMettaResultMsg,
  KnowledgeMettaStatusListedMsg,
  KnowledgeMettaStatusMsg,
  KnowledgeClaimDetailMsg,
  KnowledgeClaimsListedMsg,
  KnowledgeClaimsMsg,
  KnowledgeClaimMsg,
  KnowledgeContradictionsListedMsg,
  KnowledgeContradictionsMsg,
  LogicCheckMsg,
  LogicConvertMsg,
  LogicCounterexampleMsg,
  LogicEnginesListedMsg,
  LogicEnginesMsg,
  LogicModelMsg,
  LogicProveMsg,
  LogicResultMsg,
  OracleEnginesListedMsg,
  OracleEnginesMsg,
  OracleResultMsg,
  OracleRunMsg,
  KnowledgeUndoneMsg,
  KnowledgeUndoMsg,
  KnowledgeRedoMsg,
  KnowledgeRedoneMsg,
  MemoryContentMsg,
  MemoryListedMsg,
  MemoryListMsg,
  MemoryReadMsg,
  MemoryWrittenMsg,
  MemoryWriteMsg,
  CognitionMettaEvaluatedMsg,
  CognitionMettaEvalMsg,
  CognitionNalTransformedMsg,
  CognitionNalTransformMsg,
  DelegationDispatchedMsg,
  DelegationDispatchMsg,
  DelegationListedMsg,
  DelegationListMsg,
  DelegationRolesListedMsg,
  DelegationRolesMsg,
  GovernanceBudgetedMsg,
  GovernanceBudgetMsg,
  GovernanceDecisionsListedMsg,
  GovernanceDecisionsMsg,
  LearningDecidedMsg,
  LearningDecideMsg,
  LearningFeedbackMsg,
  LearningFeedbackRecordedMsg,
  LearningProposalsListedMsg,
  LearningProposalsMsg,
  SelfModProposedMsg,
  SelfModProposeMsg,
  SelfModStatusListedMsg,
  SelfModStatusMsg,
} from '@senars/protocol/index';
import {
  AgentActivityMsg,
  AgentBackendsMsg,
  AgentCheckpointRestoredMsg,
  AgentCheckpointRestoreMsg,
  AgentCheckpointsListedMsg,
  AgentCheckpointsMsg,
  AgentReplayedMsg,
  AgentReplayMsg,
  AgentPendingMsg,
  AgentRunControlMsg,
  AgentRunsMsg,
  AgentSelectMsg,
  AgentStatusMsg,
  ApprovalsListedMsg,
  ApprovalsListMsg,
  ApprovalsResolvedMsg,
  ApprovalsResolveMsg,
  ChatAgentComplete,
  ChatAgentStream,
  ChatUserMsg,
  CognitiveDelta,
  CognitiveEventsMsg,
  ConfigSchemaMsg,
  ConfigSetMsg,
  CyclePauseMsg,
  CycleResumeMsg,
  CycleRewindMsg,
  CycleStateMsg,
  CycleStepMsg,
  FocusSet,
  type IncomingFromServer,
  LensDefinedMsg,
  LensDefineMsg,
  LensFieldsMsg,
  LensListMsg,
  LensSet,
  LMStatusMsg,
  LMStatusRequest,
  LMSwitchMsg,
  NodeHistoryMsg,
  NodeHistoryRequestMsg,
  ObjectSetMsg,
  ParserTranslateMsg,
  ParserTranslateResultMsg,
  ReasoningAbortMsg,
  ReasoningAddGoalMsg,
  ReasoningAdjustBudgetMsg,
  ReasoningAdjustProviderMsg,
  ReasoningAskMsg,
  ReasoningControlResponse,
  ReasoningRetractMsg,
  ReasoningReviseMsg,
  ReasoningRunMsg,
  ReasoningStepMsg,
  ReasoningSubmitMsg,
  ServerError,
  StateSnapshot,
  SyncRequest,
  TelemetryMsg,
  UiCommandMsg,
} from '@senars/protocol/index';
import type { ZodType } from 'zod';
import { SYSTEMS_STATUS_CHANNELS, systemsListedType, systemsRequestType } from '../../shared/systems-status';

import {
  createProtocolEntry,
  defineProtocolCatalog,
  type MessageDirection,
  type ProtocolCatalog,
} from '../framework/protocol';
import { applyServerMessage } from './store-bindings';

export type { ProtocolCatalog, ServerHandlerContext } from '../framework/protocol';

/** A protocol message stripped of any handler: type, direction, schema, label. */
export interface ProtocolSpec {
  readonly type: string;
  readonly label: string;
  readonly direction: MessageDirection;
  readonly schema: ZodType;
}

const toServer = (type: string, label: string, schema: ZodType): ProtocolSpec => ({
  type,
  label,
  direction: 'toServer',
  schema,
});
const toClient = (type: string, label: string, schema: ZodType): ProtocolSpec => ({
  type,
  label,
  direction: 'toClient',
  schema,
});

const systemsProtocolSpecs: Record<string, ProtocolSpec> = {};
for (const channel of SYSTEMS_STATUS_CHANNELS) {
  const requestType = systemsRequestType(channel);
  const listedType = systemsListedType(channel);
  systemsProtocolSpecs[requestType] = toServer(
    requestType,
    `${channel.label} Status`,
    channel.request
  );
  systemsProtocolSpecs[listedType] = toClient(
    listedType,
    `${channel.label} Status Listed`,
    channel.listed
  );
}

/** Every wire message, keyed by its `type`. */
export const PROTOCOL_SPECS: Readonly<Record<string, ProtocolSpec>> = {
  'artifacts.list': toServer('artifacts.list', 'List Artifacts', ArtifactsListMsg),
  'artifacts.read': toServer('artifacts.read', 'Read Artifact', ArtifactsReadMsg),
  'artifacts.export': toServer('artifacts.export', 'Export Artifact', ArtifactsExportMsg),
  'share.create': toServer('share.create', 'Create Share', ShareCreateMsg),
  'artifacts.listed': toClient('artifacts.listed', 'Artifacts Listed', ArtifactsListedMsg),
  'artifacts.content': toClient('artifacts.content', 'Artifact Content', ArtifactsContentMsg),
  'artifacts.exported': toClient('artifacts.exported', 'Artifact Exported', ArtifactsExportedMsg),
  'share.created': toClient('share.created', 'Share Created', ShareCreatedMsg),
  'components.list': toServer('components.list', 'List Components', ComponentsListMsg),
  'components.read': toServer('components.read', 'Read Component', ComponentsReadMsg),
  'components.setEnabled': toServer('components.setEnabled', 'Set Component Enabled', ComponentsSetEnabledMsg),
  'components.diff': toServer('components.diff', 'Component Diff', ComponentsDiffMsg),
  'components.rollback': toServer('components.rollback', 'Rollback Component', ComponentsRollbackMsg),
  'components.test': toServer('components.test', 'Test Component', ComponentsTestMsg),
  'agent.bootstrap': toServer('agent.bootstrap', 'Bootstrap Tools', AgentBootstrapMsg),
  'agent.bootstrapped': toClient('agent.bootstrapped', 'Tools Bootstrapped', AgentBootstrappedMsg),
  'components.listed': toClient('components.listed', 'Components Listed', ComponentsListedMsg),
  'components.content': toClient('components.content', 'Component Content', ComponentsContentMsg),
  'components.testResult': toClient('components.testResult', 'Component Test Result', ComponentsTestResultMsg),
  'connections.list': toServer('connections.list', 'List Connections', ConnectionsListMsg),
  'connections.configure': toServer('connections.configure', 'Configure Connection', ConnectionsConfigureMsg),
  'connections.listed': toClient('connections.listed', 'Connections Listed', ConnectionsListedMsg),
  'memory.list': toServer('memory.list', 'List Memory', MemoryListMsg),
  'memory.read': toServer('memory.read', 'Read Memory', MemoryReadMsg),
  'memory.write': toServer('memory.write', 'Write Memory', MemoryWriteMsg),
  'memory.listed': toClient('memory.listed', 'Memory Listed', MemoryListedMsg),
  'memory.content': toClient('memory.content', 'Memory Content', MemoryContentMsg),
  'memory.written': toClient('memory.written', 'Memory Written', MemoryWrittenMsg),
  'context.preview': toServer('context.preview', 'Preview Context', ContextPreviewMsg),
  'context.previewed': toClient('context.previewed', 'Context Previewed', ContextPreviewedMsg),
  'knowledge.claims': toServer('knowledge.claims', 'List Claims', KnowledgeClaimsMsg),
  'knowledge.claimsListed': toClient('knowledge.claimsListed', 'Claims Listed', KnowledgeClaimsListedMsg),
  'knowledge.contradictions': toServer('knowledge.contradictions', 'List Contradictions', KnowledgeContradictionsMsg),
  'knowledge.contradictionsListed': toClient('knowledge.contradictionsListed', 'Contradictions Listed', KnowledgeContradictionsListedMsg),
  'knowledge.claim': toServer('knowledge.claim', 'Read Claim', KnowledgeClaimMsg),
  'knowledge.claimDetail': toClient('knowledge.claimDetail', 'Claim Detail', KnowledgeClaimDetailMsg),
  'knowledge.act': toServer('knowledge.act', 'Act on Claim', KnowledgeActMsg),
  'knowledge.acted': toClient('knowledge.acted', 'Claim Acted', KnowledgeActedMsg),
  'knowledge.audit': toServer('knowledge.audit', 'Knowledge Audit', KnowledgeAuditMsg),
  'knowledge.audited': toClient('knowledge.audited', 'Knowledge Audited', KnowledgeAuditedMsg),
  'knowledge.undo': toServer('knowledge.undo', 'Undo Knowledge Action', KnowledgeUndoMsg),
  'knowledge.undone': toClient('knowledge.undone', 'Knowledge Action Undone', KnowledgeUndoneMsg),
  'knowledge.redo': toServer('knowledge.redo', 'Redo Knowledge Action', KnowledgeRedoMsg),
  'knowledge.redone': toClient('knowledge.redone', 'Knowledge Action Redone', KnowledgeRedoneMsg),
  'knowledge.metta.query': toServer('knowledge.metta.query', 'Query MeTTa Space', KnowledgeMettaQueryMsg),
  'knowledge.mettaResult': toClient('knowledge.mettaResult', 'MeTTa Result', KnowledgeMettaResultMsg),
  'knowledge.metta.status': toServer('knowledge.metta.status', 'MeTTa Status', KnowledgeMettaStatusMsg),
  'knowledge.mettaStatus': toClient('knowledge.mettaStatus', 'MeTTa Status Listed', KnowledgeMettaStatusListedMsg),
  'arcade.catalog': toServer('arcade.catalog', 'Arcade Catalog', ArcadeCatalogMsg),
  'arcade.catalogListed': toClient('arcade.catalogListed', 'Arcade Catalog Listed', ArcadeCatalogListedMsg),
  'arcade.run': toServer('arcade.run', 'Arcade Run', ArcadeRunMsg),
  'arcade.result': toClient('arcade.result', 'Arcade Result', ArcadeResultMsg),
  'logic.engines': toServer('logic.engines', 'Logic Engines', LogicEnginesMsg),
  'logic.enginesListed': toClient('logic.enginesListed', 'Logic Engines Listed', LogicEnginesListedMsg),
  'logic.prove': toServer('logic.prove', 'Logic Prove', LogicProveMsg),
  'logic.model': toServer('logic.model', 'Logic Model', LogicModelMsg),
  'logic.counterexample': toServer('logic.counterexample', 'Logic Counterexample', LogicCounterexampleMsg),
  'logic.check': toServer('logic.check', 'Logic Check', LogicCheckMsg),
  'logic.convert': toServer('logic.convert', 'Logic Convert', LogicConvertMsg),
  'logic.result': toClient('logic.result', 'Logic Result', LogicResultMsg),
  'oracle.engines': toServer('oracle.engines', 'Oracle Engines', OracleEnginesMsg),
  'oracle.enginesListed': toClient('oracle.enginesListed', 'Oracle Engines Listed', OracleEnginesListedMsg),
  'oracle.run': toServer('oracle.run', 'Oracle Run', OracleRunMsg),
  'oracle.result': toClient('oracle.result', 'Oracle Result', OracleResultMsg),
  ...systemsProtocolSpecs,
  'agent.select': toServer('agent.select', 'Agent Select', AgentSelectMsg),
  'agent.backends': toClient('agent.backends', 'Agent Backends', AgentBackendsMsg),
  'agent.status': toClient('agent.status', 'Agent Status', AgentStatusMsg),
  'agent.activity': toClient('agent.activity', 'Agent Activity', AgentActivityMsg),
  'agent.runs': toClient('agent.runs', 'Agent Runs', AgentRunsMsg),
  'agent.pending': toClient('agent.pending', 'Agent Pending', AgentPendingMsg),
  'agent.run.control': toServer('agent.run.control', 'Agent Run Control', AgentRunControlMsg),
  'agent.checkpoints': toServer('agent.checkpoints', 'Agent Checkpoints', AgentCheckpointsMsg),
  'agent.replay': toServer('agent.replay', 'Agent Replay', AgentReplayMsg),
  'agent.checkpoint.restore': toServer('agent.checkpoint.restore', 'Agent Checkpoint Restore', AgentCheckpointRestoreMsg),
  'agent.checkpointsListed': toClient('agent.checkpointsListed', 'Agent Checkpoints Listed', AgentCheckpointsListedMsg),
  'agent.replayed': toClient('agent.replayed', 'Agent Replayed', AgentReplayedMsg),
  'agent.checkpoint.restored': toClient('agent.checkpoint.restored', 'Agent Checkpoint Restored', AgentCheckpointRestoredMsg),
  'approvals.list': toServer('approvals.list', 'List Approvals', ApprovalsListMsg),
  'approvals.listed': toClient('approvals.listed', 'Approvals Listed', ApprovalsListedMsg),
  'approvals.resolve': toServer('approvals.resolve', 'Resolve Approval', ApprovalsResolveMsg),
  'approvals.resolved': toClient('approvals.resolved', 'Approval Resolved', ApprovalsResolvedMsg),
  'learning.feedback': toServer('learning.feedback', 'Record Feedback', LearningFeedbackMsg),
  'learning.feedbackRecorded': toClient('learning.feedbackRecorded', 'Feedback Recorded', LearningFeedbackRecordedMsg),
  'learning.proposals': toServer('learning.proposals', 'List Proposals', LearningProposalsMsg),
  'learning.proposalsListed': toClient('learning.proposalsListed', 'Proposals Listed', LearningProposalsListedMsg),
  'learning.decide': toServer('learning.decide', 'Decide Proposal', LearningDecideMsg),
  'learning.decided': toClient('learning.decided', 'Proposal Decided', LearningDecidedMsg),
  'delegation.roles': toServer('delegation.roles', 'List Delegation Roles', DelegationRolesMsg),
  'delegation.rolesListed': toClient('delegation.rolesListed', 'Delegation Roles Listed', DelegationRolesListedMsg),
  'delegation.list': toServer('delegation.list', 'List Delegations', DelegationListMsg),
  'delegation.listed': toClient('delegation.listed', 'Delegations Listed', DelegationListedMsg),
  'delegation.dispatch': toServer('delegation.dispatch', 'Dispatch Delegation', DelegationDispatchMsg),
  'delegation.dispatched': toClient('delegation.dispatched', 'Delegation Dispatched', DelegationDispatchedMsg),
  'cognition.metta.eval': toServer('cognition.metta.eval', 'Evaluate MeTTa', CognitionMettaEvalMsg),
  'cognition.mettaEvaluated': toClient('cognition.mettaEvaluated', 'MeTTa Evaluated', CognitionMettaEvaluatedMsg),
  'cognition.nal.transform': toServer('cognition.nal.transform', 'Transform NAL', CognitionNalTransformMsg),
  'cognition.nalTransformed': toClient('cognition.nalTransformed', 'NAL Transformed', CognitionNalTransformedMsg),
  'governance.budget': toServer('governance.budget', 'Read Budget', GovernanceBudgetMsg),
  'governance.budgeted': toClient('governance.budgeted', 'Budget Snapshot', GovernanceBudgetedMsg),
  'governance.decisions': toServer('governance.decisions', 'List Budget Decisions', GovernanceDecisionsMsg),
  'governance.decisionsListed': toClient('governance.decisionsListed', 'Budget Decisions Listed', GovernanceDecisionsListedMsg),
  'selfmod.propose': toServer('selfmod.propose', 'Propose Source Patch', SelfModProposeMsg),
  'selfmod.proposed': toClient('selfmod.proposed', 'Source Patch Proposed', SelfModProposedMsg),
  'selfmod.status': toServer('selfmod.status', 'Read Self-Mod Status', SelfModStatusMsg),
  'selfmod.statusListed': toClient('selfmod.statusListed', 'Self-Mod Status Listed', SelfModStatusListedMsg),
  'chat.user': toServer('chat.user', 'Chat User', ChatUserMsg),
  'config.set': toServer('config.set', 'Config Set', ConfigSetMsg),
  'sync.request': toServer('sync.request', 'Sync Request', SyncRequest),
  'lens.set': toServer('lens.set', 'Lens Set', LensSet),
  'focus.set': toServer('focus.set', 'Focus Set', FocusSet),
  'object.set': toServer('object.set', 'Object Set', ObjectSetMsg),
  'lens.define': toServer('lens.define', 'Lens Define', LensDefineMsg),
  'node.history.request': toServer(
    'node.history.request',
    'Node History Request',
    NodeHistoryRequestMsg
  ),
  'lm.status.request': toServer('lm.status.request', 'LM Status Request', LMStatusRequest),
  'lm.switch': toServer('lm.switch', 'LM Switch', LMSwitchMsg),
  'parser.translate': toServer('parser.translate', 'Parser Translate', ParserTranslateMsg),
  'parser.translate.result': toClient(
    'parser.translate.result',
    'Parser Translate Result',
    ParserTranslateResultMsg
  ),
  'reasoning.submit': toServer('reasoning.submit', 'Reasoning Submit', ReasoningSubmitMsg),
  'reasoning.ask': toServer('reasoning.ask', 'Reasoning Ask', ReasoningAskMsg),
  'reasoning.step': toServer('reasoning.step', 'Reasoning Step', ReasoningStepMsg),
  'reasoning.run': toServer('reasoning.run', 'Reasoning Run', ReasoningRunMsg),
  'reasoning.abort': toServer('reasoning.abort', 'Reasoning Abort', ReasoningAbortMsg),
  'reasoning.retract': toServer('reasoning.retract', 'Reasoning Retract', ReasoningRetractMsg),
  'reasoning.revise': toServer('reasoning.revise', 'Reasoning Revise', ReasoningReviseMsg),
  'reasoning.add-goal': toServer('reasoning.add-goal', 'Reasoning Add Goal', ReasoningAddGoalMsg),
  'reasoning.adjust-budget': toServer(
    'reasoning.adjust-budget',
    'Reasoning Adjust Budget',
    ReasoningAdjustBudgetMsg
  ),
  'reasoning.adjust-provider': toServer(
    'reasoning.adjust-provider',
    'Reasoning Adjust Provider',
    ReasoningAdjustProviderMsg
  ),
  'cycle.step': toServer('cycle.step', 'Cycle Step', CycleStepMsg),
  'cycle.pause': toServer('cycle.pause', 'Cycle Pause', CyclePauseMsg),
  'cycle.resume': toServer('cycle.resume', 'Cycle Resume', CycleResumeMsg),
  'cycle.rewind': toServer('cycle.rewind', 'Cycle Rewind', CycleRewindMsg),
  'chat.agent.stream': toClient('chat.agent.stream', 'Chat Agent Stream', ChatAgentStream),
  'chat.agent.complete': toClient('chat.agent.complete', 'Chat Agent Complete', ChatAgentComplete),
  'cognitive.delta': toClient('cognitive.delta', 'Cognitive Delta', CognitiveDelta),
  'config.schema': toClient('config.schema', 'Config Schema', ConfigSchemaMsg),
  'state.snapshot': toClient('state.snapshot', 'State Snapshot', StateSnapshot),
  telemetry: toClient('telemetry', 'Telemetry', TelemetryMsg),
  'lens.list': toClient('lens.list', 'Lens List', LensListMsg),
  'lens.defined': toClient('lens.defined', 'Lens Defined', LensDefinedMsg),
  'lens.fields': toClient('lens.fields', 'Lens Fields', LensFieldsMsg),
  'node.history': toClient('node.history', 'Node History', NodeHistoryMsg),
  'lm.status': toClient('lm.status', 'LM Status', LMStatusMsg),
  'reasoning.control.response': toClient(
    'reasoning.control.response',
    'Reasoning Control Response',
    ReasoningControlResponse
  ),
  'ui.command': toClient('ui.command', 'UI Command', UiCommandMsg),
  'cycle.state': toClient('cycle.state', 'Cycle State', CycleStateMsg),
  'cognitive.events': toClient('cognitive.events', 'Cognitive Events', CognitiveEventsMsg),
  'server.error': toClient('server.error', 'Server Error', ServerError),
};

/** The client protocol catalog — routes inbound frames into the store. */
export function createClientProtocolCatalog(): ProtocolCatalog<any> {
  const defs = Object.fromEntries(
    Object.entries(PROTOCOL_SPECS).map(([id, spec]) => [
      id,
      createProtocolEntry({
        type: spec.type,
        label: spec.label,
        direction: spec.direction,
        schema: spec.schema,
        handleClient:
          spec.direction === 'toClient'
            ? (msg) => applyServerMessage(msg as IncomingFromServer)
            : undefined,
      }),
    ])
  );
  return defineProtocolCatalog(defs);
}

let clientProtocolCatalog: ProtocolCatalog<any> | null = null;

/** The client protocol catalog instance (singleton). */
export function getClientProtocolCatalog(): ProtocolCatalog<any> {
  if (!clientProtocolCatalog) clientProtocolCatalog = createClientProtocolCatalog();
  return clientProtocolCatalog;
}

/** Reset the client protocol catalog (for tests). */
export function resetClientProtocolCatalog(): void {
  clientProtocolCatalog = null;
}
