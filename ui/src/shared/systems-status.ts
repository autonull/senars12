/**
 * Systems status channel descriptors — one source for each read-only systems
 * request/response pair, shared by the client protocol table, store bindings
 * and the server handler mapping.
 */
import {
  AnalysisStatusListedMsg,
  AnalysisStatusMsg,
  AutonomyStatusListedMsg,
  AutonomyStatusMsg,
  FacultyStatusListedMsg,
  FacultyStatusMsg,
  FocusStatusListedMsg,
  FocusStatusMsg,
  LearningStatusListedMsg,
  LearningStatusMsg,
  LoopStatusListedMsg,
  LoopStatusMsg,
  NlStatusListedMsg,
  NlStatusMsg,
  PremiseStatusListedMsg,
  PremiseStatusMsg,
  RlStatusListedMsg,
  RlStatusMsg,
  RlfpStatusListedMsg,
  RlfpStatusMsg,
  SchemaStatusListedMsg,
  SchemaStatusMsg,
  SelfStatusListedMsg,
  SelfStatusMsg,
  TransportStatusListedMsg,
  TransportStatusMsg,
} from '@senars/protocol/index';
import type { ZodType } from 'zod';

export interface SystemsStatusDescriptor<Id extends string = string> {
  readonly id: Id;
  readonly label: string;
  readonly request: ZodType;
  readonly listed: ZodType;
}

export const SYSTEMS_STATUS_CHANNELS = [
  { id: 'autonomy', label: 'Autonomy', request: AutonomyStatusMsg, listed: AutonomyStatusListedMsg },
  { id: 'self', label: 'Self', request: SelfStatusMsg, listed: SelfStatusListedMsg },
  { id: 'learning', label: 'Learning', request: LearningStatusMsg, listed: LearningStatusListedMsg },
  { id: 'rlfp', label: 'RLFP', request: RlfpStatusMsg, listed: RlfpStatusListedMsg },
  { id: 'loop', label: 'Loop', request: LoopStatusMsg, listed: LoopStatusListedMsg },
  { id: 'analysis', label: 'Analysis', request: AnalysisStatusMsg, listed: AnalysisStatusListedMsg },
  { id: 'rl', label: 'RL', request: RlStatusMsg, listed: RlStatusListedMsg },
  { id: 'focus', label: 'Focus', request: FocusStatusMsg, listed: FocusStatusListedMsg },
  { id: 'faculty', label: 'Faculty', request: FacultyStatusMsg, listed: FacultyStatusListedMsg },
  { id: 'nl', label: 'NL', request: NlStatusMsg, listed: NlStatusListedMsg },
  { id: 'premise', label: 'Premise', request: PremiseStatusMsg, listed: PremiseStatusListedMsg },
  { id: 'schema', label: 'Schema', request: SchemaStatusMsg, listed: SchemaStatusListedMsg },
  { id: 'transport', label: 'Transport', request: TransportStatusMsg, listed: TransportStatusListedMsg },
] as const satisfies readonly SystemsStatusDescriptor[];

export type SystemsStatusChannel = (typeof SYSTEMS_STATUS_CHANNELS)[number];
export type SystemsStatusId = SystemsStatusChannel['id'];
export type SystemsStatusRequestType = `${SystemsStatusId}.status`;
export type SystemsStatusListedType = `${SystemsStatusId}.statusListed`;

export const systemsRequestType = <Id extends SystemsStatusId>(channel: {
  readonly id: Id;
}): `${Id}.status` => `${channel.id}.status`;

export const systemsListedType = <Id extends SystemsStatusId>(channel: {
  readonly id: Id;
}): `${Id}.statusListed` => `${channel.id}.statusListed`;
