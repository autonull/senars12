/**
 * Systems status channel descriptors — presentation labels layered over the
 * protocol-owned status channel origins, shared by the client protocol table,
 * store bindings and the server handler mapping.
 */
import {
  SYSTEMS_STATUS_PROTOCOLS,
  type SystemsStatusId,
  type SystemsStatusListedType,
  type SystemsStatusProtocol,
  type SystemsStatusProtocolChannel,
  type SystemsStatusRequestType,
  systemsListedType,
  systemsRequestType,
} from '@senars/protocol/index';

export { systemsListedType, systemsRequestType };
export type {
  SystemsStatusId,
  SystemsStatusListedType,
  SystemsStatusRequestType,
};

export interface SystemsStatusDescriptor<Id extends string = string>
  extends SystemsStatusProtocol<Id> {
  readonly label: string;
}

export const SYSTEMS_STATUS_LABELS = {
  autonomy: 'Autonomy',
  self: 'Self',
  learning: 'Learning',
  rlfp: 'RLFP',
  loop: 'Loop',
  analysis: 'Analysis',
  rl: 'RL',
  focus: 'Focus',
  faculty: 'Faculty',
  nl: 'NL',
  premise: 'Premise',
  schema: 'Schema',
  transport: 'Transport',
} as const satisfies Record<SystemsStatusId, string>;

export type SystemsStatusChannel = SystemsStatusProtocolChannel & {
  readonly label: string;
};

export const SYSTEMS_STATUS_CHANNELS: readonly SystemsStatusChannel[] =
  SYSTEMS_STATUS_PROTOCOLS.map((channel) => ({
    ...channel,
    label: SYSTEMS_STATUS_LABELS[channel.id],
  }));
