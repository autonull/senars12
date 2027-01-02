import {
  SYSTEMS_STATUS_CHANNELS,
  systemsListedType,
  type SystemsStatusChannel,
  type SystemsStatusId,
  type SystemsStatusListedType,
} from '../../shared/systems-status';
import {
  $analysisStatus,
  $autonomyStatus,
  $facultyStatus,
  $focusStatus,
  $learningStatus,
  $loopStatus,
  $nlStatus,
  $premiseStatus,
  $rlfpStatus,
  $rlStatus,
  $schemaStatus,
  $selfStatus,
  $transportStatus,
} from '../kernel/state';

export interface SystemsStatusAtom {
  get(): unknown;
  set(value: unknown): void;
  subscribe(listener: () => void): () => void;
}

const STATUS_ATOMS = {
  autonomy: $autonomyStatus,
  self: $selfStatus,
  learning: $learningStatus,
  rlfp: $rlfpStatus,
  loop: $loopStatus,
  analysis: $analysisStatus,
  rl: $rlStatus,
  focus: $focusStatus,
  faculty: $facultyStatus,
  nl: $nlStatus,
  premise: $premiseStatus,
  schema: $schemaStatus,
  transport: $transportStatus,
} satisfies Record<SystemsStatusId, SystemsStatusAtom>;

export type SystemsStatusBinding = SystemsStatusChannel & {
  readonly atom: SystemsStatusAtom;
};

export const SYSTEMS_STATUS_BINDINGS: readonly SystemsStatusBinding[] =
  SYSTEMS_STATUS_CHANNELS.map((channel) => ({
    ...channel,
    atom: STATUS_ATOMS[channel.id],
  }));

const BY_LISTED_TYPE = new Map<SystemsStatusListedType, SystemsStatusBinding>(
  SYSTEMS_STATUS_BINDINGS.map((binding) => [systemsListedType(binding), binding] as const)
);

export const systemsStatusBindingFor = (type: string): SystemsStatusBinding | undefined =>
  BY_LISTED_TYPE.get(type as SystemsStatusListedType);
