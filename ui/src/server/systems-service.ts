import type {
  AnalysisStatus,
  AutonomyStatus,
  FacultyStatus,
  FocusStatus,
  LearningStatus,
  LoopStatus,
  NlStatus,
  PremiseStatus,
  RlStatus,
  SchemaStatus,
  SelfStatus,
  RlfpStatus,
  TransportStatus,
} from '@senars/protocol/index';
import type { ConnectionReader } from './connection-bridge';
import type { SystemsExtras, SystemsRuntime } from './systems/types';
import { autonomyStatus, selfStatus } from './systems/autonomy-self';
import { learningStatus, rlfpStatus } from './systems/learning';
import { analysisStatus, loopStatus } from './systems/loop-analysis';
import { focusStatus, rlStatus } from './systems/rl-focus';
import { facultyStatus, nlStatus, premiseStatus } from './systems/faculty-nl-premise';
import { schemaStatus, transportStatus } from './systems/schema-transport';

export type {
  SystemsExtras,
  SystemsProposalSnapshot,
  SystemsRuntime,
  SystemsSelfModSnapshot,
} from './systems/types';
export { autonomyStatus, selfStatus } from './systems/autonomy-self';
export { learningStatus, rlfpStatus } from './systems/learning';
export { analysisStatus, loopStatus } from './systems/loop-analysis';
export { focusStatus, rlStatus } from './systems/rl-focus';
export { facultyStatus, nlStatus, premiseStatus } from './systems/faculty-nl-premise';
export { schemaStatus, transportStatus } from './systems/schema-transport';

export interface SystemsService {
  autonomy(runtime?: SystemsRuntime): AutonomyStatus;
  self(runtime?: SystemsRuntime, extras?: SystemsExtras): SelfStatus;
  learning(runtime?: SystemsRuntime, extras?: SystemsExtras): LearningStatus;
  rlfp(runtime?: SystemsRuntime): RlfpStatus;
  loop(runtime?: SystemsRuntime): LoopStatus;
  analysis(runtime?: SystemsRuntime): Promise<AnalysisStatus>;
  rl(): RlStatus;
  focus(runtime?: SystemsRuntime): FocusStatus;
  faculty(runtime?: SystemsRuntime): FacultyStatus;
  nl(runtime?: SystemsRuntime): NlStatus;
  premise(): PremiseStatus;
  schema(): SchemaStatus;
  transport(connections?: ConnectionReader): TransportStatus;
}

export const createSystemsService = (): SystemsService => ({
  autonomy: autonomyStatus,
  self: selfStatus,
  learning: learningStatus,
  rlfp: rlfpStatus,
  loop: loopStatus,
  analysis: analysisStatus,
  rl: rlStatus,
  focus: focusStatus,
  faculty: facultyStatus,
  nl: nlStatus,
  premise: premiseStatus,
  schema: schemaStatus,
  transport: transportStatus,
});

export const systemsService = createSystemsService();
