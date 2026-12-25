/**
 * Incoming message discriminated unions + aggregate type re-exports
 */
import { z } from 'zod';
import {
  ComponentsContentMsg,
  ComponentsDiffMsg,
  ComponentsListedMsg,
  ComponentsListMsg,
  ComponentsReadMsg,
  ComponentsRollbackMsg,
  ComponentsSetEnabledMsg,
  ComponentsTestMsg,
  ComponentsTestResultMsg,
} from './components';
import {
  AgentActivityMsg,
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
import {
  ChatAgentComplete,
  ChatAgentStream,
  ChatUserMsg,
  LMStatusMsg,
  LMStatusRequest,
  LMSwitchMsg,
} from './chat';
import { type ConfigField, ConfigSchemaMsg, ConfigSetMsg } from './config';
import { ConnectionsConfigureMsg, ConnectionsListedMsg, ConnectionsListMsg } from './connections';
import { ServerError } from './error';
import { CognitiveDelta } from './graph-ops';
import { NodeHistoryMsg, NodeHistoryRequestMsg } from './history';
import { LensDefinedMsg, LensDefineMsg, LensFieldsMsg, LensListMsg } from './lens-msgs';
import {
  KnowledgeClaimDetailMsg,
  KnowledgeClaimMsg,
  KnowledgeContradictionsListedMsg,
  KnowledgeContradictionsMsg,
} from './knowledge';
import {
  ContextPreviewedMsg,
  ContextPreviewMsg,
  MemoryContentMsg,
  MemoryListedMsg,
  MemoryListMsg,
  MemoryReadMsg,
  MemoryWrittenMsg,
  MemoryWriteMsg,
} from './memory';
import { ObjectSetMsg } from './object-patch';
import {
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
} from './reasoning-control';
import {
  CognitiveEventsMsg,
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
import { UiCommandMsg } from './ui-command';

export const IncomingFromClient = z.discriminatedUnion('type', [
  ComponentsListMsg,
  ComponentsReadMsg,
  ComponentsSetEnabledMsg,
  ComponentsDiffMsg,
  ComponentsRollbackMsg,
  ComponentsTestMsg,
  ConnectionsListMsg,
  ConnectionsConfigureMsg,
  MemoryListMsg,
  MemoryReadMsg,
  MemoryWriteMsg,
  ContextPreviewMsg,
  KnowledgeContradictionsMsg,
  KnowledgeClaimMsg,
  AgentSelectMsg,
  AgentRunControlMsg,
  ApprovalsListMsg,
  ApprovalsResolveMsg,
  ChatUserMsg,
  ConfigSetMsg,
  SyncRequest,
  LensSet,
  FocusSet,
  ObjectSetMsg,
  LensDefineMsg,
  NodeHistoryRequestMsg,
  LMStatusRequest,
  LMSwitchMsg,
  ReasoningSubmitMsg,
  ReasoningAskMsg,
  ReasoningStepMsg,
  ReasoningRunMsg,
  ReasoningAbortMsg,
  ReasoningRetractMsg,
  ReasoningReviseMsg,
  ReasoningAddGoalMsg,
  ReasoningAdjustBudgetMsg,
  ReasoningAdjustProviderMsg,
  CycleStepMsg,
  CyclePauseMsg,
  CycleResumeMsg,
  CycleRewindMsg,
]);
export const IncomingFromServer = z.discriminatedUnion('type', [
  ComponentsContentMsg,
  ComponentsListedMsg,
  ComponentsTestResultMsg,
  ConnectionsListedMsg,
  MemoryListedMsg,
  MemoryContentMsg,
  MemoryWrittenMsg,
  ContextPreviewedMsg,
  KnowledgeContradictionsListedMsg,
  KnowledgeClaimDetailMsg,
  AgentActivityMsg,
  AgentPendingMsg,
  AgentRunsMsg,
  AgentStatusMsg,
  ApprovalsListedMsg,
  ApprovalsResolvedMsg,
  ChatAgentStream,
  ChatAgentComplete,
  CognitiveDelta,
  CognitiveEventsMsg,
  ConfigSchemaMsg,
  StateSnapshot,
  TelemetryMsg,
  LensListMsg,
  LensDefinedMsg,
  LensFieldsMsg,
  NodeHistoryMsg,
  LMStatusMsg,
  ServerError,
  UiCommandMsg,
  ReasoningControlResponse,
  CycleStateMsg,
]);
export type IncomingFromClient = z.infer<typeof IncomingFromClient>;
export type IncomingFromServer = z.infer<typeof IncomingFromServer>;
export type ConfigFieldType = z.infer<typeof ConfigField>;
