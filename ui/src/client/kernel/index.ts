/**
 * The UI kernel — the substrate every SeNARS app is composed from.
 *
 * This is the *only* module a prototype should import from the client. It is
 * deliberately narrow: transport, state, the domain graph, the reasoning
 * backends, the event bus, the view system and the shared block vocabulary.
 * Nothing here renders, lays out, or picks a lens — those are app decisions.
 *
 * The boundary is a discipline, not a mechanism: `core/` still holds both the
 * substrate and the legacy HUD's chrome while the split lands. New apps import
 * from here so the seam is real from day one.
 */

export type { Lens } from '@senars/core';
// ── Components + commands ────────────────────────────────────────────────────
export { BaseComponent } from '../core/base-component';
export type { BlockEntry as BlockDescriptor } from '../core/block-descriptors';
// ── Block vocabulary: kinds, labels, payloads ────────────────────────────────
export { blockDescriptor, kindsWhere } from '../core/block-descriptors';
export { blockLabel } from '../core/block-labels';
export type { BlockPayloads, ChartData, CodeData, TableData } from '../core/block-payload';
export { payloadOf } from '../core/block-payload';
export {
  type DerivationRecordData,
  latestDerivationRecord,
  tracePayloadOf,
} from '../core/derivation';
export type { Capability } from '../core/capabilities';
// ── Capabilities: honest gating ──────────────────────────────────────────────
export { $capabilities, capabilityGate, setCapability } from '../core/capabilities';
export { matchCommands } from '../core/command-match';
export type { Command } from '../core/commands';
export { activeCommands, registerCommand } from '../core/commands';
export type { ViewportMode } from '../core/store';
// ── UI state (lens, layer, viewport, filter) ──────────────────────────────────
// ── Store mutations (graph patches) ──────────────────────────────────────────
export {
  $activeLens,
  $graphFilter,
  $graphFit,
  $graphLayer,
  $graphShape,
  $viewportMode,
  updateEdgeData,
  updateNodeData,
  VIEWPORT_MODES,
} from '../core/store';
export { addAgentMessage, addUserMessage, applyServerMessage } from '../core/store-bindings';
export { mountWorkspaceProjection } from '../core/workspace-bindings';
export {
  addUnparsedEntry,
  discardUnparsedEntry,
  $documentEntries,
  unparsedEntries,
} from '../core/document';
export { $activity, latestOutcomes, type Outcome, outcomeFor } from '../core/outcome';
export {
  PARSER_CONFIDENCE_THRESHOLD,
  type ParseResolution,
  type ParserProposal,
  parseInput,
  parserDescriptors,
} from '../core/parser';
export { submitReasoningTask, trackControlResult } from '../core/reasoning-submit';
export type {
  BackendCaps,
  BackendEdge,
  BackendNode,
  BackendSnapshot,
  BackendVocabulary,
  ControlResult,
  ReasoningBackend,
  ReasoningControl,
  SubmitInput,
} from './backends';
// ── Backends: the reasoning engines behind one control surface ───────────────
export {
  awaitControl,
  METTA_VOCABULARY,
  mettaBackend,
  NAL_VOCABULARY,
  narsBackend,
  settleControl,
} from './backends';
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
  WorkspaceEdgeData,
  WorkspaceGraph,
  WorkspaceNodeData,
  WorkspaceOp,
  WorkspaceProjection,
} from './domain';
// ── Domain: the workspace graph and its projections ──────────────────────────
export {
  applyWorkspaceOp,
  applyWorkspaceOps,
  blockRefFor,
  derivationsFor,
  diffWorkspaceGraph,
  emptyWorkspaceGraph,
  linkRefFor,
  linksTouching,
  projectChat,
  projectCognitiveEvents,
  projectDerivationRecords,
  projectDocument,
  projectReasoning,
  projectWorkspace,
  projectWorkspaceGraph,
  resolveBlockRef,
} from './domain';
// ── Events ───────────────────────────────────────────────────────────────────
export { eventBus } from './events';
export type { GraphNodeData, Readable, Writable } from './state';
// ── State (the shared atoms) ─────────────────────────────────────────────────
export {
  $activeRenderer,
  $aspect,
  $capabilityFilter,
  $chatMessages,
  $cognitiveEvents,
  $cognitiveMetrics,
  $collapsedBlocks,
  $config,
  $configChanges,
  $connectionState,
  $controlMode,
  $depth,
  $focus,
  // UI.17 focus model
  $focusStack,
  $graphEdges,
  $graphMeta,
  $graphNodes,
  $lastSeqId,
  $neighborhoodDepth,
  $reasoningRunning,
  $runTerminations,
  $streamingDelta,
  $telemetry,
  $time,
  $webllmActive,
  $webllmAvailable,
  $webllmModel,
  $workspaceGraph,
  atom,
  clearCognitiveEvents,
  clearConfigChanges,
  type FocusRef,
  type FocusStack,
  pushCognitiveEvents,
  pushConfigChange,
  pushServerError,
  revealBlock,
  setActiveRenderer,
  setAspect,
  setCollapsed,
  setDepth,
  setNeighborhoodDepth,
  setTime,
  setWorkspaceFocus,
  setWorkspaceSelection,
  setWsClient,
  toggleCollapsed,
} from './state';
// ── Transport ────────────────────────────────────────────────────────────────
export { connect, disconnect, reconnect, send } from './transport';
export type {
  Shape as ViewShape,
  TableDataset,
  TextDataset,
  TreeDataset,
  TreeNode,
  ViewDataset,
  ViewSelection,
  ViewSource,
  ViewSpec,
} from './view';
// ── View system: one dataset, many shapes, one host ──────────────────────────
export {
  artifactViewSpec,
  tableFromColumns,
  ViewHost,
  viewAdapterFor,
  viewAdapters,
  viewSource,
} from './view';
