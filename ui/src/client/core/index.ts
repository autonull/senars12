export { generateId, makeId } from '@senars/util/id';
export { truncate } from '@senars/util/text';
export { BundleViz } from '../components/bundle-viz';
export { OverlayHeader } from '../components/overlays/overlay-header';
export { Announcer } from './announcer';
export { artifactViewSpec, tableFromColumns } from './artifacts';
export { BaseComponent } from './base-component';
export {
  BLOCK_DESCRIPTORS,
  BLOCK_KINDS,
  type BlockEntry,
  blockDescriptor,
  kindsWhere,
} from './block-descriptors';
export { blockLabel } from './block-labels';
export {
  type ArtifactKind,
  type ArtifactPayload,
  type BlockPayloads,
  type ChartData,
  type CitationData,
  type CodeData,
  type ConfigChangeData,
  type ImageData,
  type ListData,
  type PayloadOf,
  payloadOf,
  type TableData,
} from './block-payload';
export {
  $capabilities,
  CAPABILITY_CATALOG,
  CAPABILITY_DEFS,
  CAPABILITY_IDS,
  type Capability,
  type CapabilityDescriptor,
  capabilityDescriptors,
  capabilityGate,
  defaultCapabilities,
  setCapability,
} from './capabilities';
export { collectSources, resolveSource, type Source } from './citations';
export { type Coalesced, coalesce } from './coalesce';
export {
  $cognitiveStreamEventCount,
  $cognitiveStreamEventsByType,
  $cognitiveStreamLastEvent,
  $cognitiveStreamStatus,
  connectCognitiveStream,
  disconnectCognitiveStream,
  getCognitiveStreamState,
  reconnectCognitiveStream,
  subscribeCognitiveStream,
} from './cognitive-stream';
export { matchCommands } from './command-match';
export {
  COMMAND_SCHEMAS,
  getAllCommandSchemas,
  getCommandSchema,
  type InferCommandArgs,
  validateCommandArgs,
} from './command-schemas';
export {
  activeCommands,
  type Command,
  type CommandArgs,
  paletteCommands,
  registerCommand,
  registeredCommands,
} from './commands';
export {
  availableComposerModes,
  COMPOSER_MODE_CATALOG,
  COMPOSER_MODE_DEFS,
  COMPOSER_MODE_IDS,
  type ComposerMode,
  type ComposerModeEntry,
  composerModes,
  DEFAULT_COMPOSER_MODE,
  decomposeForMode,
  isComposerMode,
} from './composer-modes';
export {
  ACTIVE_PROFILE_KEY,
  applyProfile,
  BUILTIN_PROFILES,
  type BudgetConfig,
  CONFIG_STORAGE_KEY,
  type ConfigProfile,
  ConfigProfileSchema,
  DEFAULT_UI_CONFIG,
  type Density,
  exportConfig,
  importConfig,
  type LayoutConfig,
  loadActiveProfile,
  loadConfig,
  loadProfiles,
  type Motion,
  type NarsConfig,
  type PanelConfig,
  PROFILES_STORAGE_KEY,
  type ProviderConfig,
  saveActiveProfile,
  saveConfig,
  saveProfiles,
  type Theme,
  type UiConfig,
  UiConfigSchema,
} from './config-schema';
export type {
  AccessibleContribution,
  BoundContribution,
  Contribution,
  GatedContribution,
  TaggedContribution,
} from './contribution';
export {
  type ValidationError,
  type ValidationResult,
  validateAllContributions,
  validateContribution,
} from './contribution-validator';
export {
  CONVERSATION_LAYOUT_CATALOG,
  CONVERSATION_LAYOUT_DEFS,
  CONVERSATION_LAYOUT_IDS,
  type ConversationLayoutEntry,
  type ConversationLayoutId,
  type ConversationPositions,
  conversationLayoutDef,
  conversationLayoutIdsWhere,
  conversationPositions,
  type Point,
} from './conversation-layout';
export {
  createDefineContribution,
  createDefineTagged,
  type DefineContributionOptions,
  type DescribedClass,
  defineContribution,
} from './define-contribution';
export {
  $embeddedViews,
  contradictionTable,
  derivationTree,
  EMBEDDED_VIEW_IDS,
  EMBEDDED_VIEWS,
  type EmbeddedViewId,
  embeddedDataset,
  embeddedViewMeta,
  embeddedViewSpec,
  embeddedViewsFor,
  embeddedViewsShown,
  hasEmbeddedView,
  toggleEmbeddedView,
  topicTable,
} from './embedded-views';
export {
  BudgetExhaustedError,
  CommandError,
  CommandValidationError,
  ConfigError,
  ConfigValidationError,
  ConnectionError,
  createError,
  EngineError,
  emitError,
  GateRejectedError,
  GraphRenderError,
  LayoutError,
  NetworkError,
  ProjectionError,
  ReconnectionError,
  type RecoveryAction,
  StorageError,
  UiError,
  UnknownError,
} from './error-taxonomy';
export { eventBus } from './events';
export {
  type ExplainedCitation,
  type ExplainedEvent,
  type ExplainedLink,
  type ExplainLink,
  type ExplainModel,
  type ExplainSubject,
  explain,
  explainEventModel,
  explainLinkModel,
  explainModel,
} from './explain';
export { FocusTrap } from './focus-trap';
export {
  GRAPH_LAYER_DEFS,
  GRAPH_LAYERS,
  type GraphLayer,
  graphLayerDef,
  graphLayerKindsWhere,
  layerVisible,
} from './graph-layer-defs';
export {
  projectWorkspaceGraph,
  type WorkspaceEdgeData,
  type WorkspaceNodeData,
  type WorkspaceProjection,
} from './graph-projection';
export { type InlineToken, tokenizeInline } from './inline-text';
export {
  decomposeInput,
  type InputSegment,
  isFaithfulDecomposition,
} from './input-decomposition';
export {
  $lmProvider,
  applyLmStatus,
  type LmProviderState,
  type ProviderDescriptor,
  type ProviderKind,
  providerLabel,
  providerUsable,
  requestLmProvider,
} from './lm-provider';
export { refreshLmStatus, switchLmProvider } from './lm-transport';
export { METTA_VOCABULARY, mettaBackend } from './metta-backend';
export { NAL_VOCABULARY, narsBackend } from './nars-backend';
export {
  breadcrumb,
  type Crumb,
  navigationForKey,
  rootOf,
  stepBlock,
  stepPage,
} from './navigation';
export { type Neighbor, type Neighborhood, neighborhood } from './neighborhood';
export { defineOverlay, type OverlayClass } from './overlay';
export { type OpenOverlayOptions, OverlayHost } from './overlay-host';
export {
  getOverlayManager,
  type OverlayEntry,
  OverlayManager,
  resetOverlayManager,
} from './overlay-manager';
export {
  type OverlayDescriptor,
  overlayDescriptor,
  overlays,
  registerOverlay,
} from './overlay-registry';
export { PANEL_DEFS, PANEL_KINDS, type PanelEntry, panelDef, panelKindsWhere } from './panel-defs';
export {
  AdjacencyIndex,
  batched,
  DEFAULT_PERFORMANCE_BUDGET,
  decimate,
  MemoCache,
  markEnd,
  markStart,
  measured,
  PERF_MARKS,
  type PerformanceBudget,
  type PerformanceBudgetTracker,
  type PerformanceResult,
  perfTracker,
  virtualize,
} from './performance-budget';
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
} from './reasoning-backend';
export {
  REASONING_LAYOUT_CATALOG,
  REASONING_LAYOUT_DEFS,
  REASONING_LAYOUT_IDS,
  type ReasoningLayoutDescriptor,
  type ReasoningLayoutId,
  type ReasoningPositions,
  reasoningLayoutDef,
  reasoningLayoutIdsWhere,
  reasoningPositions,
} from './reasoning-layout';
export {
  createIdRegistry,
  createLabelRegistry,
  createRegistry,
  type Registry,
  type RegistryOptions,
} from './registry';
export {
  RENDERER_DEFS,
  RENDERER_IDS,
  type RendererEntry,
  rendererDef,
  rendererIdsWhere,
} from './renderer-defs';
export {
  admittedRoots,
  foldableSections,
  isAdmitted,
  pageOf,
  type SectionNode,
  type SectionTree,
  sectionTree,
} from './sections';
export {
  type Segment,
  segmentText,
} from './segmentation';
export {
  $activeLens,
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
  $conversationLayout,
  $depth,
  $focus,
  // UI.17 focus model
  $focusStack,
  $focusTerm,
  $graphEdges,
  $graphFilter,
  $graphFit,
  $graphLayer,
  $graphMeta,
  $graphNodes,
  $graphShape,
  $lastSeqId,
  $layoutScope,
  $lensFields,
  $lensLayer,
  $lensLayout,
  $lensRegistry,
  $lensViewport,
  $nodeHistory,
  $panels,
  $reasoningRunning,
  $runTerminations,
  $selectedEdgeId,
  $selectedNodeId,
  $selectedNodeIds,
  $streamingDelta,
  $telemetry,
  $time,
  $urlState,
  $view,
  $viewport,
  $viewportMode,
  $viewSelection,
  $webllmActive,
  $webllmAvailable,
  $webllmModel,
  $workingMemory,
  $workspaceGraph,
  // UI.17 attention runtime
  attendFocus,
  type CognitiveMeta,
  type CognitiveMetricsData,
  clearCognitiveEvents,
  clearConfigChanges,
  evaluateLens,
  exposeTestApi,
  type FocusRef,
  type FocusStack,
  getActiveLensModulation,
  getItems,
  getLensIds,
  getLensSpec,
  hydrateFromUrl,
  mountTestApi,
  type PanelState,
  type PanelTab,
  panelTabs,
  pushCognitiveEvents,
  pushConfigChange,
  type RevisionEntry,
  registerLens,
  removeLens,
  revealBlock,
  setActiveLayout,
  setActiveRenderer,
  setAspect,
  setConversationLayout,
  setDepth,
  setGraphLayer,
  setTime,
  setWorkspaceFocus,
  setWorkspaceSelection,
  type TelemetryData,
  type TestApiStorePath,
  tierOf,
  tierToZoom,
  toggleCollapsed,
  togglePanel,
  type UrlState,
  updateEdgeData,
  updateNodeData,
  type ViewportMode,
} from './store';
export { addAgentMessage, addUserMessage, applyServerMessage } from './store-bindings';
export {
  defineSurface,
  SurfaceComponent,
  type SurfaceDescriptor,
  type SurfaceState,
  type SurfaceTestApi,
} from './surface';
export {
  generateSurfaces,
  type SurfaceA11yTarget,
  type SurfaceArtifacts,
  type SurfaceDoc,
  type SurfaceGalleryCell,
  type SurfaceStory,
  surfaceA11y,
  surfaceDoc,
  surfaceGalleryCell,
  surfaceStory,
} from './surface-codegen';
export {
  getSurfaces,
  registerSurface,
  type SurfaceBinding,
  type SurfaceSource,
  surfaceFor,
  surfaceTag,
} from './surface-registry';
export { TOC_KINDS_TYPE, type TocEntry, tocEntries } from './toc';
export {
  allTools,
  approveCurrent,
  callTool,
  currentApproval,
  executeToolCall,
  getTool,
  onApprovalChange,
  type PendingApproval,
  promptUserTool,
  registerBuiltinTools,
  registerTool,
  rejectCurrent,
  type ToolSpec,
} from './tool-registry';
export {
  capabilitiesFor,
  registerViewAdapter,
  supportedShapes,
  type ViewAdapter,
  viewAdapterFor,
  viewAdapters,
} from './view-adapter';
export { ViewHost } from './view-host';
export {
  datasetIsEmpty,
  formatCell,
  projectableShapes,
  projectDataset,
} from './view-projection';
export { type Readable, viewSource } from './view-sources';
export type {
  Budget,
  ColumnSpec,
  DatasetKind,
  Disclosure,
  Interaction,
  SeriesDataset,
  SeriesDatum,
  Shape,
  ShapeCaps,
  TableDataset,
  TextDataset,
  TreeDataset,
  TreeNode,
  ViewDataset,
  ViewSelection,
  ViewSource,
  ViewSpec,
} from './view-spec';
export {
  CORE_SHAPES,
  getShape,
  getShapes,
  hasShape,
  type RegisteredShape,
  registerCoreShapes,
  registerShape,
  resetShapes,
  type ShapeSpec,
  shapeFidelityRange,
  shapeIds,
  shapesForBudget,
  shapesForInteraction,
  shapeTag,
} from './view-spec';
export {
  addressEquals,
  buildWorkspaceAddress,
  DEFAULT_WORKSPACE_ADDRESS,
  decodeAddress,
  encodeAddress,
  type WorkspaceAddress,
} from './workspace-address';
export {
  initConfigChangeProducer,
  mountWorkspaceProjection,
  syncWorkspaceGraph,
} from './workspace-bindings';
export { diffWorkspaceGraph } from './workspace-diff';
export {
  type Artifact,
  applyWorkspaceOp,
  applyWorkspaceOps,
  type BlockKind,
  type BlockStatus,
  type CreatedBy,
  emptyWorkspaceGraph,
  linksTouching,
  type Ref,
  type SemanticBlock,
  type SemanticLink,
  type SemanticLinkKind,
  type SemanticRole,
  type Uncertainty,
  type WorkspaceGraph,
  type WorkspaceOp,
} from './workspace-graph';
export {
  blockRefFor,
  childId,
  claimId,
  derivationsFor,
  linkId,
  linkRefFor,
  projectChat,
  projectCognitiveEvents,
  projectDerivationRecords,
  projectReasoning,
  projectWorkspace,
  resolveBlockRef,
  type WorkspaceFragment,
} from './workspace-projection';
export {
  declareParity,
  type RendererParity,
  type RendererSnapshot,
  registerRenderer,
  rendererHasControl,
  rendererParity,
  rendererParityFor,
  rendererSupports,
  renderersForKind,
  WORKSPACE_CONTROLS,
  WORKSPACE_INTERACTIONS,
  type WorkspaceContext,
  type WorkspaceControl,
  type WorkspaceInteraction,
  type WorkspaceRenderer,
  type WorkspaceRendererCaps,
  workspaceRenderer,
  workspaceRendererIds,
  workspaceRenderers,
} from './workspace-renderer';
export { connect, disconnect, send } from './ws-client';
