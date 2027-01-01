import { applySurfaceActivity } from '../core/activation';
import { cellTag } from '../core/surface';
import { subscribeTabIndicators } from './tab-indicators';
import { getSurfaces } from '../framework/surface';
import {
  type LayoutAction,
  type LayoutContext,
  setLayoutContext,
  setLayoutController,
  type WorkspaceLayoutController,
} from '../core/workspace-layout';
import type {
  PaneLayout,
  WorkspaceLayout,
} from '../framework/layout';

export type LayoutHostKind = 'dock' | 'grid' | 'tabs';

/**
 * Human pane titles shared by every layout host. Mission-control cell tags
 * are not registered surfaces, so they get explicit labels; registered
 * surfaces fall back to their registry label; anything else is prettified.
 */
const SURFACE_TITLES: Readonly<Record<string, string>> = {
  's-status-rail': 'Status',
  's-trace-replay': 'Trace',
  'graph-surface': 'Graph',
  'composer-surface': 'Composer',
  'mission-composer': 'Composer',
  'knowledge-claims': 'Claims',
  'knowledge-contradictions': 'Contradictions',
  'knowledge-proofs': 'Proofs',
  'knowledge-memory': 'Memory',
  'knowledge-context': 'Context',
  'knowledge-metta': 'MeTTa',
  'knowledge-notebook': 'Notebook',
  'knowledge-audit': 'Audit',
  'notebook-surface': 'Notebook',
  'console-surface': 'Console',
};

const registeredSurfaceLabel = (surface: string): string | undefined =>
  getSurfaces().find((descriptor) => (descriptor.tag ?? `s-${descriptor.id}`) === surface)?.label;

export const surfaceTitle = (surface: string): string =>
  SURFACE_TITLES[surface] ??
  registeredSurfaceLabel(surface) ??
  surface
    .replace(/^s-/, '')
    .replace(/-surface$|-dock$/, '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

/** Content panes lead on phones; composer/inspector next; chrome/timeline last. */
const CHROME_SURFACES = new Set(['s-status-rail', 's-trace-replay']);
const PRIMARY_SURFACE = /^(graph-surface|notebook-surface|console-surface|s-view)/;

export const panePriority = (surface: string): number =>
  CHROME_SURFACES.has(surface) ? 2 : PRIMARY_SURFACE.test(surface) ? 0 : 1;

export interface LayoutHostOptions {
  readonly presetId: string;
  readonly supportsDocking: boolean;
  readonly hostState?: unknown;
  readonly closed?: readonly string[];
  readonly defaultLayout?: WorkspaceLayout;
  readonly onLayoutChange?: () => void;
  readonly onLayoutReset?: () => void;
}

export interface LayoutHost {
  readonly kind: LayoutHostKind;
  readonly element: HTMLElement;
  render(layout: WorkspaceLayout, options: LayoutHostOptions): void;
  focusSurface?(surface: string): boolean;
  serialize(): unknown;
  closed(): readonly string[];
  dispose(): void;
}

export abstract class BaseLayoutHost implements LayoutHost, WorkspaceLayoutController {
  abstract readonly kind: LayoutHostKind;
  readonly element: HTMLElement;
  protected layout?: WorkspaceLayout;
  protected defaultLayout?: WorkspaceLayout;
  protected options?: LayoutHostOptions;
  protected readonly paneElements = new Map<string, HTMLElement>();
  protected readonly closedIds = new Set<string>();
  protected activePaneId?: string;
  protected disposed = false;
  private indicatorUnsub?: () => void;

  constructor() {
    this.element = document.createElement('div');
    this.element.className = 'workspace-layout-host';
  }

  abstract renderLayout(layout: WorkspaceLayout, options: LayoutHostOptions): void;
  abstract run(action: LayoutAction): boolean;
  abstract serializeHost(): unknown;
  abstract firstPaneId(): string | undefined;
  abstract paneOrder(): string[];

  /** Activate the pane showing a surface (palette/keyboard reveal); false if absent. */
  focusSurface(_surface: string): boolean {
    return false;
  }

  render(layout: WorkspaceLayout, options: LayoutHostOptions): void {
    this.layout = layout;
    this.defaultLayout = options.defaultLayout ?? layout;
    this.options = options;
    this.closedIds.clear();
    for (const id of options.closed ?? []) this.closedIds.add(id);
    setLayoutController(this);
    this.renderLayout(layout, options);
    this.publishContext();
  }

  serialize(): unknown {
    return this.serializeHost();
  }

  closed(): readonly string[] {
    return [...this.closedIds];
  }

  reset(ast?: WorkspaceLayout): boolean {
    const target = ast ?? this.defaultLayout;
    if (!target || !this.options) return false;
    this.closedIds.clear();
    this.options = { ...this.options, hostState: undefined, closed: [] };
    this.renderLayout(target, this.options);
    this.publishContext();
    this.options.onLayoutReset?.();
    return true;
  }

  protected notify(): void {
    this.options?.onLayoutChange?.();
  }

  protected paneElement(pane: PaneLayout): HTMLElement {
    const cached = this.paneElements.get(pane.id);
    if (cached) return cached;
    const element = document.createElement(cellTag(pane.surface));
    element.dataset.paneId = pane.id;
    element.dataset.surface = pane.surface;
    if (pane.viewId) {
      element.dataset.viewId = pane.viewId;
      (element as HTMLElement & { viewId?: string }).viewId = pane.viewId;
    }
    if (pane.view) {
      (element as HTMLElement & { viewSeed?: unknown }).viewSeed = pane.view;
    }
    element.style.display = 'block';
    element.style.width = '100%';
    element.style.height = '100%';
    element.style.minHeight = '0';
    element.style.overflow = 'hidden';
    this.paneElements.set(pane.id, element);
    return element;
  }

  protected setActivity(element: HTMLElement, active: boolean, visible: boolean): void {
    applySurfaceActivity(element, active, visible);
  }

  protected watchIndicators(update: () => void): void {
    this.indicatorUnsub?.();
    this.indicatorUnsub = subscribeTabIndicators(() => {
      if (!this.disposed) update();
    });
  }

  protected setActivePane(id: string | undefined): void {
    this.activePaneId = id;
    this.publishContext();
  }

  protected publishContext(extra: Partial<LayoutContext> = {}): void {
    if (this.disposed) return;
    const order = this.paneOrder();
    const openIds = order.filter((id) => !this.closedIds.has(id));
    const active = extra.activePaneId ?? this.activePaneId;
    const pane = this.layout ? this.findPane(active) : undefined;
    const context: LayoutContext = {
      mode: this.kind,
      supportsDocking: this.options?.supportsDocking ?? false,
      activePaneId: active,
      activePaneTitle: pane?.surface,
      paneCount: openIds.length,
      closedCount: this.closedIds.size,
      maximized: false,
      floating: false,
      groupCount: this.kind === 'dock' ? this.groupCount : 1,
      tabCount: this.kind === 'dock' ? this.tabCount : order.length,
      tabIndex: active ? order.indexOf(active) : -1,
      ...extra,
    };
    setLayoutContext(context);
  }

  protected get groupCount(): number {
    return 1;
  }

  protected get tabCount(): number {
    return this.paneOrder().length;
  }

  protected findPane(id: string | undefined): PaneLayout | undefined {
    if (!id || !this.layout) return undefined;
    return flattenPanes(this.layout).find((pane) => pane.id === id);
  }

  protected updateActiveFromElement(target: EventTarget | null): void {
    const element = (target as HTMLElement | null)?.closest?.('[data-pane-id]') as HTMLElement | null;
    const id = element?.dataset.paneId;
    if (!id || id === this.activePaneId) return;
    this.setActivePane(id);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.indicatorUnsub?.();
    this.indicatorUnsub = undefined;
    setLayoutController(null);
    this.paneElements.clear();
    this.element.remove();
  }
}

const flattenPanes = (layout: WorkspaceLayout): PaneLayout[] => {
  const out: PaneLayout[] = [];
  const visit = (node: WorkspaceLayout): void => {
    if (node.kind === 'pane') out.push(node);
    else if (node.kind === 'grid') Object.values(node.children).forEach(visit);
    else node.children.forEach(visit);
  };
  visit(layout);
  return out;
};
