import { Registry, createIdRegistry } from "@senars/ui-contract/core";
import { Catalog, CatalogDefinition, Contribution } from "@senars/ui-contract/framework";
import { LitElement } from "lit";
export * from "@senars/ui-contract/framework";
interface Aspect {
  id: string;
  name: string;
  icon?: string;
  active?: boolean;
  badge?: string | number;
}
export declare class AspectPanel extends LitElement {
  static styles: import("lit").CSSResult;
  aspects: Aspect[];
  activeId: string;
  title: string;
  orientation: 'vertical' | 'horizontal';
  private handleClick;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-aspect-panel': AspectPanel;
  }
}
interface ComposerFocusItem {
  id: string;
  title: string;
  description?: string;
  type: 'task' | 'file' | 'concept' | 'note';
  metadata?: Record<string, unknown>;
}
export declare class ComposerFocus extends LitElement {
  static styles: import("lit").CSSResult;
  items: ComposerFocusItem[];
  selectedId: string;
  title: string;
  private _filter;
  private handleSelect;
  private get filteredItems();
  private getTypeIcon;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-composer-focus': ComposerFocus;
  }
}
/** The semantic kind of a facet — determines selection UI and behavior. */
export type FacetKind = 'lens' | 'layer' | 'mode' | 'filter';
/** A gate that determines whether a facet is available/applicable. */
export type FacetGate = {
  readonly type: 'capability';
  readonly capability: string;
} | {
  readonly type: 'predicate';
  readonly predicate: (ctx: unknown) => boolean;
} | {
  readonly type: 'none';
};
/** Domain-specific data payload per facet kind. */
export interface FacetData extends Record<string, unknown> {
  modulation?: unknown;
  color?: string;
  defaultLayout?: string;
  primary?: boolean;
  requires?: readonly string[];
  spec?: unknown;
  visible?: (ctx: {
    readonly isWorkspace: boolean;
  }) => boolean;
  icon?: string;
  description?: string;
  capability?: string;
  hint?: string;
  structured?: boolean;
  filterType?: 'capability' | 'graph' | 'search';
  options?: readonly string[];
}
/** A facet descriptor — a Contribution with facet-specific structure. */
export interface FacetDescriptor<D extends FacetData = FacetData> extends Contribution<D> {
  readonly kind: FacetKind;
  readonly gate: FacetGate;
  readonly data: D;
  /** Alias for `data` to satisfy Contribution<F> constraint. */
  readonly facets: D;
  /** Index signature to satisfy CatalogEntry constraint. */
  readonly [key: string]: unknown;
}
/** Type guard for lens facets. */
export declare function isLensFacet(facet: FacetDescriptor): facet is FacetDescriptor<FacetData & {
  modulation: unknown;
}>;
/** Type guard for layer facets. */
export declare function isLayerFacet(facet: FacetDescriptor): facet is FacetDescriptor<FacetData & {
  visible: (ctx: {
    isWorkspace: boolean;
  }) => boolean;
}>;
/** Type guard for mode facets. */
export declare function isModeFacet(facet: FacetDescriptor): facet is FacetDescriptor<FacetData & {
  capability: string;
  hint: string;
  structured: boolean;
}>;
/** Type guard for filter facets. */
export declare function isFilterFacet(facet: FacetDescriptor): facet is FacetDescriptor<FacetData & {
  filterType: 'capability' | 'graph' | 'search';
}>;
/** Compile a facet catalog definition. */
export declare function defineFacetCatalog<const Def extends CatalogDefinition<FacetDescriptor>>(def: Def): Catalog<Def>;
/** Extract the facet entry type from a facet catalog. */
export type FacetEntryOf<C extends Catalog<any>> = C extends Catalog<infer Def> ? Def[keyof Def] : never;
/** Extract the facet key union from a facet catalog. */
export type FacetKey<C extends Catalog<any>> = C extends Catalog<infer Def> ? keyof Def : never;
/** Filter facet keys by kind. */
export declare function facetKeysByKind<C extends Catalog<any>>(catalog: C, kind: FacetKind): FacetKey<C>[];
/** Filter facet keys by gate type. */
export declare function facetKeysByGate<C extends Catalog<any>>(catalog: C, gateType: FacetGate['type']): FacetKey<C>[];
/** Get facets that are available under the given capability set. */
export declare function availableFacets<C extends Catalog<any>>(catalog: C, capabilities: ReadonlySet<string>): FacetEntryOf<C>[];
/** Create a lens facet descriptor. */
export declare function createLensFacet<D extends FacetData>(id: string, label: string, data: D & {
  modulation: unknown;
  color: string;
  defaultLayout: string;
  requires?: readonly string[];
}): FacetDescriptor<D>;
/** Create a layer facet descriptor. */
export declare function createLayerFacet<D extends FacetData>(id: string, label: string, data: D & {
  visible: (ctx: {
    isWorkspace: boolean;
  }) => boolean;
  icon: string;
  description: string;
}): FacetDescriptor<D>;
/** Create a mode facet descriptor. */
export declare function createModeFacet<D extends FacetData>(id: string, label: string, data: D & {
  capability: string;
  hint: string;
  structured: boolean;
}): FacetDescriptor<D>;
/** Create a filter facet descriptor. */
export declare function createFilterFacet<D extends FacetData>(id: string, label: string, data: D & {
  filterType: 'capability' | 'graph' | 'search';
  options?: readonly string[];
}): FacetDescriptor<D>;
/** Register a facet. */
export declare function registerFacet(facet: FacetDescriptor): void;
/** Get a facet by id. */
export declare function facetFor(id: string): FacetDescriptor | undefined;
/** All registered facets. */
export declare function getFacets(): readonly FacetDescriptor[];
/** All facet ids. */
export declare function facetIds(): readonly string[];
/** Reset facet registry (for testing). */
export declare function resetFacets(): void;
/** Where the surface mounts in the app shell. */
export type Placement = 'viewport' | 'panel' | 'overlay' | 'inline';
/** Presentation options derived from placement. */
export interface Presentation {
  /** Dock position for panel placement. */
  readonly dock?: 'left' | 'right' | 'bottom' | 'float';
  /** Size in pixels (width for left/right, height for bottom). */
  readonly size?: number;
  /** Stack order within the dock. */
  readonly order?: number;
  /** Whether the overlay captures the background (modal). */
  readonly modal?: boolean;
  /** Focus the first focusable on open. */
  readonly autoFocus?: boolean;
  /** Hide from command palette. */
  readonly hiddenInPalette?: boolean;
  /** Window chrome options for overlay placement. */
  readonly window?: {
    readonly draggable?: boolean;
    readonly resizable?: boolean;
    readonly minimize?: boolean;
    readonly persist?: boolean;
  };
}
/** Base fields shared with Contribution (id, label, title, icon, group, capability, a11y). */
export interface SurfaceBase {
  /** Stable flat id: the test-API namespace and, by default, the element suffix. */
  readonly id: string;
  /** Human label for palettes, toolbar. */
  readonly label?: string;
  /** Icon name for tabs, toolbar (matches `s-icon` names). */
  readonly icon?: string;
  /** Human title for palettes, stories and docs. */
  readonly title: string;
  /** Explicit custom-element tag when the surface predates this contract. */
  readonly tag?: string;
  /** Contact-sheet / palette grouping. */
  readonly group?: string;
  /** Capability required to offer or open the surface; unmet => hidden/refused. */
  readonly capability?: string;
  /** Accessibility contract (role, name, keyboard path). */
  readonly a11y?: SurfaceA11y;
}
/** The unified surface descriptor. */
export interface SurfaceDescriptor extends SurfaceBase {
  /** Where this surface mounts. Defaults to 'overlay' for backward compatibility. */
  readonly placement?: Placement;
  /** Presentation options (dock, size, modal, window chrome, etc.). */
  readonly presentation?: Presentation;
  /** Store bindings the surface watches. */
  readonly bindings?: Readonly<Record<string, SurfaceBinding>>;
}
/** A readable the surface renders. */
export interface SurfaceSource {
  get(): unknown;
}
/** A readable that also notifies on change — what the surface lifecycle watches. */
export interface SurfaceBinding extends SurfaceSource {
  subscribe(fn: () => void): () => void;
}
/** Accessibility contract for the surface. */
export interface SurfaceA11y {
  /** ARIA role of the surface root (default `region`). */
  readonly role?: string;
  /** Accessible name (default the descriptor label). */
  readonly label?: string;
  /** Whether the surface is reachable by keyboard; opting out needs a reason. */
  readonly keyboard?: boolean;
  /** Why keyboard access is not provided, when `keyboard` is false. */
  readonly keyboardReason?: string;
}
/** The generic surface registry — one registry for all placements. */
export declare const surfaceRegistry: Registry<string, SurfaceDescriptor>;
/** Register a surface descriptor. */
export declare const registerSurface: (descriptor: SurfaceDescriptor) => void;
/** Clear the registry (test-only). */
export declare const resetSurfaces: () => void;
/** Get a surface descriptor by id. */
export declare const surfaceFor: (id: string) => SurfaceDescriptor | undefined;
/** All registered surfaces, in registration order. */
export declare const getSurfaces: () => readonly SurfaceDescriptor[];
/** Filter surfaces by a predicate on the descriptor. */
export declare const surfacesWhere: (predicate: (d: SurfaceDescriptor) => boolean) => SurfaceDescriptor[];
/** Filter surface ids by a predicate on the descriptor. */
export declare const surfaceIdsWhere: (predicate: (d: SurfaceDescriptor) => boolean) => string[];
/** Get surfaces by placement. */
export declare const surfacesByPlacement: (placement: Placement) => SurfaceDescriptor[];
/** Get surface ids by placement. */
export declare const surfaceIdsByPlacement: (placement: Placement) => string[];
/** Compute the custom-element tag for a surface. */
export declare const surfaceTag: (descriptor: SurfaceDescriptor) => string;
/** Default presentation for a placement. */
export declare const defaultPresentation: (placement: Placement | undefined) => Presentation;
/** Merge a descriptor's presentation with placement defaults. */
export declare const resolvedPresentation: (descriptor: SurfaceDescriptor) => Presentation;
export interface ValidationError {
  catalog: string;
  id: string;
  message: string;
}
export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}
/** Generic validator for a Contribution. */
export interface ContributionValidator<F extends Record<string, unknown>> {
  /** Validate required fields (id, label). */
  validateRequired(contribution: Contribution<F>): ValidationError[];
  /** Validate catalog-specific fields. */
  validateCatalog(contribution: Contribution<F>): ValidationError[];
  /** Validate uniqueness in a catalog. */
  validateUnique(catalog: string, id: string, existingCatalogs: Map<string, Catalog<any>>): ValidationError | null;
}
/** Default validator — checks id, label, and uniqueness. */
export declare function createDefaultValidator<F extends Record<string, unknown>>(catalogName: string): ContributionValidator<F>;
/** Validate a single contribution against its catalog. */
export declare function validateContribution<F extends Record<string, unknown>>(catalogName: string, contribution: Contribution<F>, validator: ContributionValidator<F>, catalogs: Map<string, Catalog<any>>): ValidationError[];
/** Validate all contributions in all catalogs. */
export declare function validateAllCatalogs(catalogs: Map<string, Catalog<any>>): ValidationResult;
/** Throw on validation failure. */
export declare function assertValid(errors: ValidationError[], context?: string): void;
interface HUDMetric {
  id: string;
  label: string;
  value: string | number;
  trend?: number;
  unit?: string;
  status?: 'normal' | 'warning' | 'critical';
}
interface HUDAction {
  id: string;
  label: string;
  icon?: string;
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
}
export declare class WorkspaceHUD extends LitElement {
  static styles: import("lit").CSSResult;
  metrics: HUDMetric[];
  actions: HUDAction[];
  statusItems: Array<{
    label: string;
    status: 'normal' | 'warning' | 'critical';
  }>;
  private handleAction;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-workspace-hud': WorkspaceHUD;
  }
}
interface ArtifactData {
  id: string;
  type: 'code' | 'markdown' | 'image' | 'file' | 'json';
  title: string;
  content: string;
  language?: string;
  metadata?: Record<string, unknown>;
}
export declare class Artifact extends LitElement {
  static styles: import("lit").CSSResult;
  artifact: ArtifactData;
  showActions: boolean;
  private _copied;
  private copyContent;
  private downloadContent;
  private getExtension;
  render(): import("lit").TemplateResult<1>;
  private getIcon;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-artifact': Artifact;
  }
}
interface ToolCall {
  id: string;
  name: string;
  description: string;
  parameters: Record<string, unknown>;
  riskLevel: 'low' | 'medium' | 'high';
  requiresConfirmation: boolean;
}
export declare class ToolApproval extends LitElement {
  static styles: import("lit").CSSResult;
  tool: ToolCall;
  showParameters: boolean;
  private _expanded;
  private approve;
  private deny;
  private toggleExpand;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-tool-approval': ToolApproval;
  }
}
export declare class Badge extends LitElement {
  static styles: import("lit").CSSResult;
  variant: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
  size: 'sm' | 'md' | 'lg';
  tone: 'solid' | 'outline';
  dot: boolean;
  removable: boolean;
  label: string;
  private handleRemove;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-badge': Badge;
  }
}
export declare class Banner extends LitElement {
  static styles: import("lit").CSSResult;
  variant: 'info' | 'success' | 'warning' | 'danger';
  title: string;
  dismissible: boolean;
  open: boolean;
  private _dismissed;
  private dismiss;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-banner': Banner;
  }
}
export declare class Button extends LitElement {
  static styles: import("lit").CSSResult;
  variant: 'primary' | 'secondary' | 'ghost' | 'danger';
  size: 'sm' | 'md' | 'lg';
  disabled: boolean;
  loading: boolean;
  type: 'button' | 'submit' | 'reset';
  private _pressed;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-button': Button;
  }
}
export declare class Divider extends LitElement {
  static styles: import("lit").CSSResult;
  orientation: 'horizontal' | 'vertical';
  variant: 'solid' | 'dashed' | 'dotted';
  thick: boolean;
  label: string;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-divider': Divider;
  }
}
export declare class EmptyState extends LitElement {
  static styles: import("lit").CSSResult;
  title: string;
  description: string;
  icon: string;
  actionLabel: string;
  actionVariant: 'primary' | 'secondary' | 'ghost' | 'danger';
  private handleAction;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-empty-state': EmptyState;
  }
}
export declare class Icon extends LitElement {
  static styles: import("lit").CSSResult;
  name: string;
  size: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | number;
  color: string;
  spin: boolean;
  pulse: boolean;
  customSvg: string;
  private getSize;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-icon': Icon;
  }
}
export declare class Input extends LitElement {
  static styles: import("lit").CSSResult;
  label: string;
  placeholder: string;
  type: 'text' | 'password' | 'email' | 'number' | 'search' | 'url' | 'textarea';
  value: string;
  disabled: boolean;
  required: boolean;
  error: string;
  hint: string;
  name: string;
  autocomplete: string;
  iconLeft: string;
  iconRight: string;
  minlength: number;
  maxlength: number;
  pattern: string;
  private _focused;
  private _value;
  willUpdate(changed: Map<string, unknown>): void;
  private handleInput;
  private handleBlur;
  private handleFocus;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-input': Input;
  }
}
export declare class Panel extends LitElement {
  static styles: import("lit").CSSResult;
  variant: 'default' | 'elevated' | 'outlined' | 'filled';
  title: string;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-panel': Panel;
  }
}
export declare class Spinner extends LitElement {
  static styles: import("lit").CSSResult;
  size: 'sm' | 'md' | 'lg' | 'xl';
  overlay: boolean;
  label: string;
  color: string;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-spinner': Spinner;
  }
}
export declare class Toolbar extends LitElement {
  static styles: import("lit").CSSResult;
  overflow: boolean;
  private _overflowOpen;
  private toggleOverflow;
  private handleClickOutside;
  connectedCallback(): void;
  disconnectedCallback(): void;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-toolbar': Toolbar;
  }
}
export declare class Tooltip extends LitElement {
  static styles: import("lit").CSSResult;
  content: string;
  position: 'top' | 'bottom' | 'left' | 'right';
  delay: number;
  open: boolean;
  private _timeout;
  private show;
  private hide;
  connectedCallback(): void;
  disconnectedCallback(): void;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-tooltip': Tooltip;
  }
}
interface NotebookCell {
  id: string;
  type: 'code' | 'markdown';
  content: string;
  output?: unknown;
  executionCount?: number;
  status?: 'idle' | 'running' | 'success' | 'error';
}
export declare class Notebook extends LitElement {
  static styles: import("lit").CSSResult;
  cells: NotebookCell[];
  editable: boolean;
  private _editingId;
  private handleRunCell;
  private handleEditCell;
  private handleSaveCell;
  private handleCancelEdit;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-notebook': Notebook;
  }
}
export declare class CodeView extends LitElement {
  static styles: import("lit").CSSResult;
  code: string;
  language: string;
  readOnly: boolean;
  showLineNumbers: boolean;
  highlightLine: number;
  theme: string;
  private _lines;
  willUpdate(changed: Map<string, unknown>): void;
  private copyCode;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-code-view': CodeView;
  }
}
interface DiffLine {
  type: 'added' | 'removed' | 'unchanged';
  content: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}
export declare class DiffView extends LitElement {
  static styles: import("lit").CSSResult;
  diff: DiffLine[];
  splitView: boolean;
  private _stats;
  willUpdate(changed: Map<string, unknown>): void;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-diff-view': DiffView;
  }
}
interface SeriesData {
  label: string;
  data: number[];
  color?: string;
}
type ChartType = 'line' | 'bar';
export declare class SeriesView extends LitElement {
  static styles: import("lit").CSSResult;
  series: SeriesData[];
  labels: string[];
  type: ChartType;
  stacked: boolean;
  showLegend: boolean;
  showGrid: boolean;
  height: number;
  private _chart;
  private initChart;
  connectedCallback(): void;
  disconnectedCallback(): void;
  willUpdate(changed: Map<string, unknown>): void;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-series-view': SeriesView;
  }
}
export declare class Sparkline extends LitElement {
  static styles: import("lit").CSSResult;
  data: number[];
  width: number;
  height: number;
  color: string;
  fill: boolean;
  value: string;
  label: string;
  trend: number;
  private getMinMax;
  private getPath;
  private getFillPath;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-sparkline': Sparkline;
  }
}
interface Column<T> {
  key: string;
  header: string;
  width?: string;
  render?: (row: T, value: unknown) => unknown;
  sortable?: boolean;
  align?: 'left' | 'center' | 'right';
}
export declare class TableView<T extends Record<string, unknown> = Record<string, unknown>> extends LitElement {
  static styles: import("lit").CSSResult;
  columns: Column<T>[];
  rows: T[];
  selectedKey: string;
  keyField: string;
  striped: boolean;
  hoverable: boolean;
  private _sortColumn;
  private _sortDirection;
  private handleSort;
  private handleRowClick;
  private getSortIcon;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-table-view': TableView;
  }
}
export declare class TextView extends LitElement {
  static styles: import("lit").CSSResult;
  content: string;
  markdown: boolean;
  sanitize: boolean;
  private _rendered;
  willUpdate(changed: Map<string, unknown>): void;
  private renderContent;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-text-view': TextView;
  }
}
interface Token {
  text: string;
  type?: string;
  probability?: number;
  logprob?: number;
}
export declare class TokenRender extends LitElement {
  static styles: import("lit").CSSResult;
  tokens: Token[];
  showProbability: boolean;
  interactive: boolean;
  private getProbabilityClass;
  private formatProbability;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-token-render': TokenRender;
  }
}
interface TreeNode {
  id: string;
  label: string;
  children?: TreeNode[];
  expanded?: boolean;
  selected?: boolean;
  icon?: string;
  data?: unknown;
}
export declare class TreeView extends LitElement {
  static styles: import("lit").CSSResult;
  nodes: TreeNode[];
  selectedId: string;
  _focusedId: string;
  _expandedIds: Set<string>;
  private toggleExpand;
  private selectNode;
  private handleKeydown;
  private renderNode;
  render(): import("lit").TemplateResult<1>;
}
declare global {
  interface HTMLElementTagNameMap {
    'sg-tree-view': TreeView;
  }
}
export { createIdRegistry };
//# sourceMappingURL=index.d.mts.map