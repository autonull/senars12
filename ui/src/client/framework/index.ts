/**
 * Framework — the shared substrate every app composes from.
 *
 * This re-exports the contribution + catalog + surface + app primitives. Individual
 * catalogs live in their domain modules (renderers, panels, blocks,
 * layers, lenses, events, fields, links, composer modes, embedded views).
 */

// Re-export core workspace-graph types needed by prompt-perception
export {
  applyWorkspaceOps,
  emptyWorkspaceGraph,
  type Ref,
  type SemanticBlock,
  type SemanticLink,
  type WorkspaceGraph,
  type WorkspaceOp,
} from '../core/workspace-graph';
export type {
  AppContext,
  AppDefinition,
  AppDescriptor,
  AppLifecycle,
  ConnectionConfig,
} from './app';
export {
  APP_SHELL_TAG,
  appFor,
  appIds,
  appSurfaces,
  defineApp,
  getApps,
  registerApp,
  resolveConnectionConfig,
} from './app';
export {
  type AspectProjector,
  aspectProjectionIds,
  aspectsForFocus,
  CORE_ASPECTS,
  getAspectProjection,
  getAspectProjections,
  hasAspectProjection,
  type ProjectionContext,
  type RegisteredAspect,
  registerAspectProjection,
  registerCoreAspects,
  resetAspectProjections,
} from './aspect-registry';
export type { Allocation, AttentionClass, AttentionItem, FidelityTier } from './attention';
export {
  AttentionField,
  classify,
  DEFAULT_ATTENTION_CAPACITY,
  DEFAULT_HALF_LIFE_MS,
  decayRateFor,
  decayWeight,
  RECLAIM_THRESHOLD,
  TIER_COST,
  tierCeiling,
  tierFor,
  tierRank,
} from './attention';
export {
  attendFocus,
  attendMind,
  currentAllocations,
  getAttentionField,
  releaseFocus,
  resetAttentionField,
  sampleAmbient,
  sampleAmbientMany,
  tierOf,
  tierToZoom,
} from './attention-runtime';
export type {
  BundleBackends,
  BundleCapabilities,
  BundleConfigFields,
  BundleDescriptor,
  BundleFacets,
  BundleIntents,
  BundleProjectors,
  BundleProtocol,
  BundleSurfaces,
  BundleViewAdapters,
  ConfigFieldDescriptor,
} from './bundle';
export {
  applyBundle,
  bundleFor,
  bundleIds,
  defineBundle,
  getBundles,
  registerBundle,
  resetBundles,
} from './bundle';
export type {
  Catalog,
  CatalogDefinition,
  CatalogEntry,
  CatalogEntryOf,
  CatalogKey,
  EntryOf,
  FacetsOf,
  KeyOf,
} from './catalog';
export {
  catalogFromContributions,
  defineCatalog,
} from './catalog';
export type {
  Cell,
  Composition,
  Globals,
  LayoutId,
} from './composition';
export {
  type Arrangement,
  type ArrangementContext,
  arrangementIds,
  arrangementsForLayout,
  arrangementsForShape,
  CORE_ARRANGEMENTS,
  cellSurface,
  compositionFor,
  getArrangement,
  getArrangements,
  getCompositions,
  hasArrangement,
  type Layout,
  type RegisteredArrangement,
  // Arrangement registry (unifies LayoutId, ArrangementKind, Shape)
  registerArrangement,
  registerComposition,
  registerCoreArrangements,
  resetArrangements,
  resetCompositions,
} from './composition';
export type { Contribution } from './contribution';
export {
  createContribution,
  registerContribution,
  unregisterContribution,
} from './contribution';
export type {
  Aspect,
  Depth,
  FocusCell,
  FocusKind,
  FocusRef,
  TaskType,
  TimeRef,
} from './coordinates';
export {
  ASPECT_SURFACES,
  ASPECTS,
  atTime,
  CORE_FOCUS_KINDS,
  cellEquals,
  cellFor,
  cellKey,
  clampDepth,
  DEFAULT_ASPECT,
  DEPTHS,
  decodeFocusFragment,
  decodeFocusRef,
  encodeFocusFragment,
  encodeFocusRef,
  FOCUS_FRAGMENT_PREFIX,
  FOCUS_KINDS,
  type FocusKindDescriptor,
  focus,
  focusEquals,
  focusKey,
  focusKindIds,
  focusKindsForSubstrate,
  focusRefId,
  getFocusKind,
  getFocusKinds,
  hasFocusKind,
  iconFocusRef,
  isAspect,
  isFocusKind,
  isTermFocus,
  LIVE,
  labelFocusRef,
  MAX_DEPTH,
  MIND_FOCUS,
  parseFocusKey,
  type RegisteredFocusKind,
  registerCoreFocusKinds,
  // FocusKind registry (open)
  registerFocusKind,
  resetFocusKinds,
  timeKey,
  timeRange,
} from './coordinates';
export {
  arrayEqual,
  defaultEqual,
  derived,
  derivedDeep,
  mapEqual,
  setEqual,
} from './derived';
export type {
  FacetData,
  FacetDescriptor,
  FacetEntryOf,
  FacetGate,
  FacetKey,
  FacetKind,
} from './facet';
export {
  availableFacets,
  createFilterFacet,
  createLayerFacet,
  createLensFacet,
  createModeFacet,
  defineFacetCatalog,
  facetFor,
  facetIds,
  facetKeysByGate,
  facetKeysByKind,
  getFacets,
  isFilterFacet,
  isLayerFacet,
  isLensFacet,
  isModeFacet,
  registerFacet,
  resetFacets,
} from './facet';
export type { FocusStack } from './focus-stack';
export { createFocusStack } from './focus-stack';
export type {
  CommandArgs,
  IntentCatalog,
  IntentDescriptor,
  IntentDispatch,
  IntentKind,
  IntentPayload,
  SignalPayload,
} from './intent';
export {
  buildIntentCatalog,
  command,
  createIntent,
  defineIntentCatalog,
  getIntents,
  intent,
  intentFor,
  intentIds,
  registerIntent,
  resetIntents,
  signal,
} from './intent';
export type { LayoutTemplate } from './layout';
export {
  AREA_LETTERS,
  areaName,
  LAYOUT_IDS,
  layoutOf,
  layoutTemplate,
} from './layout';

export type { LinkPurpose } from './link-kinds';

export {
  CONTAINMENT_LINK_KINDS,
  HISTORY_LINK_KINDS,
  kindsForPurpose,
  LINK_KIND_PURPOSES,
  NEIGHBORHOOD_LINK_KINDS,
  PROVENANCE_LINK_KINDS,
  purposesOf,
  servesPurpose,
  THREAD_LINK_KINDS,
  TRACE_LINK_KINDS,
} from './link-kinds';
export type {
  Projector,
  ProjectorCatalog,
  ProjectorCatalogDefinition,
  ProjectorContext,
  ProjectorEntry,
} from './projector';
export {
  defineProjectorCatalog,
  getProjector,
  getProjectors,
  mergeFragments,
  mergeProjectorFragments,
  projectorIds,
  registerProjector,
  resetProjectors,
} from './projector';
export type {
  FormalizationCandidate,
  PerceivedPrompt,
} from './prompt-perception';
export {
  applyPerceivedPrompt,
  heuristicFormalize,
  perceivePrompt,
  resolveTurn,
  turnCellFromPerceived,
} from './prompt-perception';
export type {
  BaseMessageDescriptor,
  ClientMessageDescriptor,
  MessageDescriptor,
  MessageDirection,
  ProtocolCatalog,
  ProtocolDefinition,
  ProtocolEntry,
  ProtocolKey,
  ServerHandlerContext,
  ServerMessageDescriptor,
} from './protocol';
export {
  clientMessage,
  createProtocolEntry,
  defineProtocolCatalog,
  getProtocols,
  protocolFor,
  protocolTypes,
  registerProtocol,
  resetProtocols,
  serverMessage,
} from './protocol';
export type {
  ContentSlice,
  FocusResolution,
  FocusSlice,
  HistorySlice,
  ProvenanceSlice,
  Resolver,
  ResolverContext,
  TraceSlice,
} from './resolver';
export { aspectSlice, hasSlice, resolveFocus, workspaceResolver } from './resolver';
export type {
  Placement,
  Presentation,
  SurfaceA11y,
  SurfaceBinding,
  SurfaceDescriptor,
  SurfaceSource,
} from './surface';
export {
  defaultPresentation,
  getSurfaces,
  registerSurface,
  resolvedPresentation,
  surfaceFor,
  surfaceIdsByPlacement,
  surfaceIdsWhere,
  surfaceRegistry,
  surfacesByPlacement,
  surfacesWhere,
  surfaceTag,
} from './surface';
export type {
  ContributionValidator,
  ValidationError,
  ValidationResult,
} from './validator';

export {
  assertValid,
  createDefaultValidator,
  validateAllCatalogs,
  validateContribution,
} from './validator';
