/**
 * Protocol schemas barrel
 */

export {
  CONNECTION_COLORS,
  EDGE_LABELS,
  EDGE_TYPES,
  edgeTypeLabel,
  LENS_COLORS_HEX,
  LENS_DESCRIPTIONS,
  LENS_FIELDS,
  LENS_LABELS,
  type LensFieldDescriptor,
} from '@senars/agent/constants';
export type {
  ToolResult,
  ToolSchema,
  ToolSchemaProperty,
  ToolSpec,
  ToolSpec as Tool,
} from '@senars/types/tools';
export { objectSpec } from '@senars/types/tools';
export type { ComponentRecordFrame } from './components';
export {
  AgentBootstrapMsg,
  AgentBootstrappedMsg,
  type AgentBootstrapResult,
  AgentBootstrapResultSchema,
  ComponentRecordSchema,
  ComponentsContentMsg,
  ComponentsDiffMsg,
  ComponentsListedMsg,
  ComponentsListMsg,
  ComponentsReadMsg,
  ComponentsRollbackMsg,
  ComponentsSetEnabledMsg,
  ComponentsTestResultMsg,
  ComponentsTestMsg,
} from './components';
export {
  AgentActivityMsg,
  AgentBackendDescriptorSchema,
  AgentBackendsMsg,
  type AgentCheckpoint,
  AgentCheckpointRestoredMsg,
  AgentCheckpointRestoreMsg,
  AgentCheckpointSchema,
  AgentCheckpointsListedMsg,
  AgentCheckpointsMsg,
  AgentReplayedMsg,
  AgentReplayMsg,
  type AgentBackendDescriptor,
  AgentPendingMsg,
  AgentRunControlMsg,
  AgentRunsMsg,
  AgentSelectMsg,
  AgentStatusMsg,
  ApprovalsListedMsg,
  ApprovalsListMsg,
  ApprovalsResolvedMsg,
  ApprovalsResolveMsg,
} from './agent';
export {
  type AgentActivityEntry,
  type AgentApproval,
  type AgentApprovalOps,
  type AgentBackend,
  type AgentArtifactOps,
  type AgentBackendCapability,
  type AgentComponentOps,
  type AgentCheckpointSummary,
  type AgentContextOps,
  type AgentKnowledgeOps,
  type AgentMemoryOps,
  type AgentMettaResult,
  type AgentRun,
  type AgentReplayOps,
  type AgentReplayResult,
  type AgentRunControlAction,
  type AgentShareOps,
  type AgentSpend,
  AgentActivityEntrySchema,
  AgentApprovalSchema,
  AgentRunSchema,
  AgentSpendSchema,
  AgentStatusSchema,
  type AgentStatus,
} from './backend';
export * from './exceedance';
export * from './exceedance-frames';
export {
  ArtifactFormatSchema,
  type ArtifactFormat,
  type ArtifactFrame,
  ArtifactFrameSchema,
  ArtifactsContentMsg,
  ArtifactsExportedMsg,
  ArtifactsExportMsg,
  ArtifactsListedMsg,
  ArtifactsListMsg,
  ArtifactsReadMsg,
  ShareCreatedMsg,
  ShareCreateMsg,
} from './artifacts';
export { AgentCapabilities } from './capabilities';
export {
  ChatAgentComplete,
  ChatAgentStream,
  ChatMessage,
  ChatUserMsg,
  LMStatusMsg,
  LMStatusRequest,
  LMSwitchMsg,
} from './chat';
export { ConfigField, ConfigSchemaMsg, ConfigSetMsg } from './config';
export {
  type ConnectionStatusFrame,
  ConnectionStatusSchema,
  ConnectionsConfigureMsg,
  ConnectionsListedMsg,
  ConnectionsListMsg,
} from './connections';
export { ServerError, type ServerErrorCode } from './error';
export {
  GraphNodeDataStrict,
  MettaAtomNode,
  MettaSkillNode,
  NarConceptNode,
} from './graph-nodes';
export type { GraphOpType } from './graph-ops';
export { CognitiveDelta, GraphOp } from './graph-ops';
export { GraphNodeData, GraphNodeDataView, Lens } from './graph-view';
export { NodeHistoryMsg, NodeHistoryRequestMsg } from './history';
export { LensDefinedMsg, LensDefineMsg, LensFieldsMsg, LensListMsg } from './lens-msgs';
export {
  BUILTIN_LENS_IDS,
  type BuiltinLens,
  builtinLensSpecs,
  isBuiltinLens,
  type LensSpec,
  lensSpecToJsonSchema,
  type ModulationSpec,
} from './lens-schema';
export {
  type KnowledgeAction,
  type KnowledgeAuditEntry,
  type KnowledgeClaimFrame,
  type KnowledgeContradictionFrame,
  KnowledgeActedMsg,
  KnowledgeActMsg,
  KnowledgeAuditEntrySchema,
  KnowledgeAuditedMsg,
  KnowledgeAuditMsg,
  KnowledgeClaimDetailMsg,
  KnowledgeClaimsListedMsg,
  KnowledgeClaimsMsg,
  KnowledgeClaimMsg,
  KnowledgeClaimSchema,
  KnowledgeMettaQueryMsg,
  KnowledgeMettaResultMsg,
  KnowledgeContradictionsListedMsg,
  KnowledgeContradictionsMsg,
  KnowledgeContradictionSchema,
  KnowledgeUndoneMsg,
  KnowledgeUndoMsg,
  KnowledgeRedoMsg,
  KnowledgeRedoneMsg,
} from './knowledge';
export {
  type ContextSectionFrame,
  ContextPreviewedMsg,
  ContextPreviewMsg,
  MemoryContentMsg,
  MemoryFileSchema,
  type MemoryFileFrame,
  MemoryListedMsg,
  MemoryListMsg,
  MemoryReadMsg,
  MemorySectionSchema,
  MemoryWrittenMsg,
  MemoryWriteMsg,
} from './memory';
export {
  type LogicConvertTarget,
  type LogicEngineCatalogEntry,
  LOGIC_ENGINE_CATALOG,
  type LogicEngineHealth,
  type LogicEngineId,
  type LogicErrorFrame,
  LogicCheckMsg,
  LogicConvertMsg,
  LogicConvertTargetSchema,
  LogicCounterexampleMsg,
  LogicEngineHealthSchema,
  LogicEngineSchema,
  LogicEnginesListedMsg,
  LogicEnginesMsg,
  LogicErrorSchema,
  LogicLimitsSchema,
  type LogicLimits,
  LogicModelMsg,
  type LogicOperation,
  LogicOperationSchema,
  LogicProveMsg,
  type LogicResultFrame,
  LogicResultMsg,
  type LogicVerdictFrame,
  LogicVerdictSchema,
} from './logic';
export { ObjectSetMsg } from './object-patch';
export {
  type ParserTranslate,
  ParserTranslateMsg,
  type ParserTranslateResult,
  ParserTranslateResultMsg,
} from './parser';
export {
  type ReasoningAbort,
  ReasoningAbortMsg,
  type ReasoningAddGoal,
  ReasoningAddGoalMsg,
  type ReasoningAdjustBudget,
  ReasoningAdjustBudgetMsg,
  type ReasoningAdjustProvider,
  ReasoningAdjustProviderMsg,
  type ReasoningAsk,
  ReasoningAskMsg,
  ReasoningControlResponse,
  type ReasoningRetract,
  ReasoningRetractMsg,
  type ReasoningRevise,
  ReasoningReviseMsg,
  type ReasoningRun,
  ReasoningRunMsg,
  type ReasoningStep,
  ReasoningStepMsg,
  type ReasoningSubmit,
  ReasoningSubmitMsg,
} from './reasoning-control';
export type { CognitiveMetricsData, TelemetryMetrics } from './sync';
export {
  CognitiveEventsMsg,
  CognitiveMetrics,
  CyclePauseMsg,
  CycleResumeMsg,
  CycleRewindMsg,
  CycleStateMsg,
  CycleStepMsg,
  FocusSet,
  LensSet,
  StateSnapshot,
  SyncRequest,
  TelemetryMsg,
} from './sync';
export { UiCommandMsg } from './ui-command';
export type { ConfigFieldType } from './unions';
export { IncomingFromClient, IncomingFromServer } from './unions';
