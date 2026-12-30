import { applySurfaceActivity } from '../core/activation';
import { cellTag } from '../core/surface';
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

  constructor() {
    this.element = document.createElement('div');
    this.element.className = 'workspace-layout-host';
  }

  abstract renderLayout(layout: WorkspaceLayout, options: LayoutHostOptions): void;
  abstract run(action: LayoutAction): boolean;
  abstract serializeHost(): unknown;
  abstract firstPaneId(): string | undefined;
  abstract paneOrder(): string[];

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
