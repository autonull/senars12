import { z } from 'zod';
import {
  IncomingFromClient,
  IncomingFromServer,
  ChatUserMsg,
  ChatAgentStream,
  ChatAgentComplete,
  SyncRequest,
  StateSnapshot,
  CognitiveDelta,
  CognitiveEventsMsg,
  TelemetryMsg,
  LensListMsg,
  LensDefinedMsg,
  LensFieldsMsg,
  NodeHistoryMsg,
  LMStatusMsg,
  LMStatusRequest,
  LMSwitchMsg,
  ConfigSchemaMsg,
  ConfigSetMsg,
  LensSet,
  FocusSet,
  ObjectSetMsg,
  LensDefineMsg,
  NodeHistoryRequestMsg,
  ServerError,
  UiCommandMsg,
  ReasoningControlResponse,
  CycleStateMsg,
  CycleStepMsg,
  CyclePauseMsg,
  CycleResumeMsg,
  CycleRewindMsg,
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
} from '@senars/protocol';
import { emptyQuery, emptyHeaders } from './route-primitives';

export const wsRoutes = {
  wsIncoming: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: IncomingFromClient,
    response: IncomingFromServer
  },
  wsChatUser: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ChatUserMsg,
    response: z.union([ChatAgentStream, ChatAgentComplete])
  },
  wsSync: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: SyncRequest,
    response: StateSnapshot
  },
  wsCognitiveDelta: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.never(),
    response: CognitiveDelta
  },
  wsCognitiveEvents: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.never(),
    response: CognitiveEventsMsg
  },
  wsTelemetry: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.never(),
    response: TelemetryMsg
  },
  wsLensList: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.never(),
    response: LensListMsg
  },
  wsLensDefined: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: LensDefineMsg,
    response: LensDefinedMsg
  },
  wsLensFields: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({ type: z.literal('lens.fields'), lensId: z.string() }),
    response: LensFieldsMsg
  },
  wsNodeHistory: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: NodeHistoryRequestMsg,
    response: NodeHistoryMsg
  },
  wsLMStatus: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: LMStatusRequest,
    response: LMStatusMsg
  },
  wsLMSwitch: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: LMSwitchMsg,
    response: LMStatusMsg
  },
  wsConfigSchema: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.object({ type: z.literal('config.schema') }),
    response: ConfigSchemaMsg
  },
  wsConfigSet: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ConfigSetMsg,
    response: ConfigSchemaMsg
  },
  wsLensSet: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: LensSet,
    response: z.object({ type: z.literal('lens.ack'), lensId: z.string() })
  },
  wsFocusSet: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: FocusSet,
    response: z.object({ type: z.literal('focus.ack'), term: z.string() })
  },
  wsObjectSet: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ObjectSetMsg,
    response: z.object({ type: z.literal('object.ack'), objectId: z.string() })
  },
  wsReasoningSubmit: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningSubmitMsg,
    response: ReasoningControlResponse
  },
  wsReasoningAsk: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningAskMsg,
    response: ReasoningControlResponse
  },
  wsReasoningStep: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningStepMsg,
    response: ReasoningControlResponse
  },
  wsReasoningRun: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningRunMsg,
    response: ReasoningControlResponse
  },
  wsReasoningAbort: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningAbortMsg,
    response: ReasoningControlResponse
  },
  wsReasoningRetract: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningRetractMsg,
    response: ReasoningControlResponse
  },
  wsReasoningRevise: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningReviseMsg,
    response: ReasoningControlResponse
  },
  wsReasoningAddGoal: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningAddGoalMsg,
    response: ReasoningControlResponse
  },
  wsReasoningAdjustBudget: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningAdjustBudgetMsg,
    response: ReasoningControlResponse
  },
  wsReasoningAdjustProvider: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: ReasoningAdjustProviderMsg,
    response: ReasoningControlResponse
  },
  wsCycleStep: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: CycleStepMsg,
    response: CycleStateMsg
  },
  wsCyclePause: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: CyclePauseMsg,
    response: CycleStateMsg
  },
  wsCycleResume: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: CycleResumeMsg,
    response: CycleStateMsg
  },
  wsCycleRewind: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: CycleRewindMsg,
    response: CycleStateMsg
  },
  wsServerError: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.never(),
    response: ServerError
  },
  wsUiCommand: {
    method: 'ws' as const,
    path: '/ws',
    query: emptyQuery,
    headers: emptyHeaders,
    request: z.never(),
    response: UiCommandMsg
  }
} as const;
