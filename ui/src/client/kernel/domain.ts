export type {
  WorkspaceEdgeData,
  WorkspaceNodeData,
  WorkspaceProjection,
} from '../core/graph-projection';
export { projectWorkspaceGraph } from '../core/graph-projection';
export type {
  OutlineEntry,
  OutlineProjection,
} from '../core/outline';
export {
  admittedRoots,
  breadcrumb,
  isAdmitted,
  navigationForKey,
  outline,
  pageOf,
  stepBlock,
  stepPage,
} from '../core/outline';
// Projector registry + outline
export {
  BUILTIN_PROJECTORS,
  chatProjector,
  cognitiveEventsProjector,
  createReasoningProjector,
  derivationRecordsProjector,
  getProjector,
  getProjectors,
  mergeFragments,
  mergeProjectorFragments,
  projectorIds,
  registerBuiltinProjectors,
  registerProjector,
  resetProjectors,
} from '../core/projectors';
export { diffWorkspaceGraph } from '../core/workspace-diff';
export type {
  Artifact,
  BlockKind,
  BlockStatus,
  CreatedBy,
  Ref,
  SemanticBlock,
  SemanticLink,
  SemanticLinkKind,
  SemanticRole,
  Uncertainty,
  WorkspaceGraph,
  WorkspaceOp,
} from '../core/workspace-graph';
export {
  applyWorkspaceOp,
  applyWorkspaceOps,
  emptyWorkspaceGraph,
  linksTouching,
} from '../core/workspace-graph';
export {
  blockRefFor,
  derivationsFor,
  linkRefFor,
  projectChat,
  projectCognitiveEvents,
  projectDerivationRecords,
  projectDocument,
  projectReasoning,
  projectWorkspace,
  resolveBlockRef,
  unparsedId,
} from '../core/workspace-projection';
export type {
  Projector,
  ProjectorContext,
  ProjectorEntry,
} from '../framework/projector';
