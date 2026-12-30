import {
  type DockviewComponent,
  DockviewComponent as Dockview,
  type DockviewPanel,
  type IContentRenderer,
  Orientation,
  type SerializedDockview,
  type SerializedGridObject,
  themeDark,
} from 'dockview-core';
import type { LayoutAction } from '../core/workspace-layout';
import type { PaneLayout, ViewSeed, WorkspaceLayout } from '../framework/layout';
import { copyWorkspaceChromeToPopout } from './popout-styles';
import { BaseLayoutHost, type LayoutHostOptions } from './host-base';

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserverStub {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  } as unknown as typeof ResizeObserver;
}

interface PaneMeta {
  readonly id: string;
  readonly surface: string;
  readonly title: string;
  readonly config?: unknown;
  readonly viewId?: string;
  readonly view?: ViewSeed;
}

const surfaceTitle = (surface: string): string =>
  surface
    .replace(/-surface$/, '')
    .replace(/-dock$/, '')
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());

const collectPaneMeta = (layout: WorkspaceLayout, out: Map<string, PaneMeta> = new Map()) => {
  const visit = (node: WorkspaceLayout): void => {
    if (node.kind === 'pane') {
      out.set(node.id, {
        id: node.id,
        surface: node.surface,
        title: surfaceTitle(node.surface),
        config: node.config,
        viewId: node.viewId,
        view: node.view,
      });
    } else if (node.kind === 'grid') {
      Object.values(node.children).forEach(visit);
    } else {
      node.children.forEach(visit);
    }
  };
  visit(layout);
  return out;
};

const isSerializedDockview = (value: unknown): value is SerializedDockview => {
  if (typeof value !== 'object' || value === null) return false;
  const data = value as Partial<SerializedDockview>;
  return Boolean(data.grid && data.panels && typeof data.panels === 'object');
};

interface GroupState {
  readonly id: string;
  readonly views: string[];
  readonly activeView?: string;
}

interface DockBuild {
  readonly grid: SerializedDockview['grid'];
  readonly panels: SerializedDockview['panels'];
  readonly activeGroup?: string;
}

const buildDockview = (layout: WorkspaceLayout): DockBuild => {
  const panels: SerializedDockview['panels'] = {};
  let activeGroup: string | undefined;
  let groupCounter = 0;

  const nextGroupId = (): string => `group-${groupCounter++}`;

  const toNode = (node: WorkspaceLayout): SerializedGridObject<GroupState> => {
    if (node.kind === 'pane') {
      const meta = {
        id: node.id,
        surface: node.surface,
        title: surfaceTitle(node.surface),
        config: node.config,
      };
      panels[node.id] = {
        id: node.id,
        contentComponent: 'workspace-surface',
        title: meta.title,
        params: {
          paneId: node.id,
          surface: node.surface,
          config: node.config,
          viewId: node.viewId,
          view: node.view,
        },
      };
      const groupId = nextGroupId();
      activeGroup ??= groupId;
      return {
        type: 'leaf',
        size: 100,
        data: { id: groupId, views: [node.id], activeView: node.id },
      };
    }
    if (node.kind === 'tabs' && node.children.every((child) => child.kind === 'pane')) {
      const views: string[] = [];
      let active = node.active;
      for (const child of node.children) {
        if (child.kind !== 'pane') continue;
        panels[child.id] = {
          id: child.id,
          contentComponent: 'workspace-surface',
          title: surfaceTitle(child.surface),
          params: {
            paneId: child.id,
            surface: child.surface,
            config: child.config,
            viewId: child.viewId,
            view: child.view,
          },
        };
        views.push(child.id);
      }
      if (!views.includes(active)) active = views[0]!;
      const groupId = nextGroupId();
      activeGroup ??= groupId;
      return {
        type: 'leaf',
        size: 100,
        data: { id: groupId, views, activeView: active },
      };
    }
    if (node.kind === 'split') {
      const children = node.children.map((child, index) => {
        const built = toNode(child);
        const size = node.sizes[index] ?? 1;
        return { ...built, size };
      });
      return {
        type: 'branch',
        size: 100,
        data: children,
      };
    }
    if (node.kind === 'tabs' || node.kind === 'grid') {
      const children =
        node.kind === 'tabs' ? node.children : Object.values(node.children);
      const built = children.map((child) => toNode(child));
      return { type: 'branch', size: 100, data: built };
    }
    // Exhausted union guard.
    return toNode(node as never);
  };

  const root = toNode(layout);
  const orientation =
    layout.kind === 'split' && layout.direction === 'column'
      ? Orientation.VERTICAL
      : layout.kind === 'grid' &&
          layout.rows.split(' ').length > layout.columns.split(' ').length
        ? Orientation.VERTICAL
        : Orientation.HORIZONTAL;
  return {
    grid: {
      root,
      width: 1200,
      height: 800,
      orientation,
    },
    panels,
    ...(activeGroup ? { activeGroup } : {}),
  };
};

export class DockHost extends BaseLayoutHost {
  readonly kind = 'dock' as const;
  private dockview?: DockviewComponent;
  private readonly paneMeta = new Map<string, PaneMeta>();
  private rebuilding = false;
  private layoutListeners: (() => void)[] = [];
  private trackedPanels = new Set<string>();
  private popoutCleanups: (() => void)[] = [];
  private dynamicPaneCounter = 0;

  private readonly onDocumentVisibility = (): void => {
    this.syncActivation();
  };

  constructor() {
    super();
    this.element.classList.add('workspace-dock-host');
    this.element.addEventListener('pointerdown', (event) => {
      this.updateActiveFromElement(event.target);
    });
    this.element.addEventListener('focusin', (event) => {
      this.updateActiveFromElement(event.target);
    });
  }

  renderLayout(layout: WorkspaceLayout, options: LayoutHostOptions): void {
    this.paneMeta.clear();
    collectPaneMeta(layout, this.paneMeta);
    this.destroyDockview();
    this.element.replaceChildren();
    const container = document.createElement('div');
    container.className = 'workspace-dockview';
    this.element.appendChild(container);

    const dockview = new Dockview(container, {
      theme: themeDark,
      createComponent: (createOptions) => this.createSurfaceRenderer(createOptions.id),
      defaultRenderer: 'onlyWhenVisible',
      disableFloatingGroups: !options.supportsDocking,
      popoutUrl: 'about:blank',
      singleTabMode: 'fullwidth',
    });
    this.dockview = dockview;
    document.addEventListener('visibilitychange', this.onDocumentVisibility);
    this.bindDockviewEvents(dockview);
    this.rebuilding = true;
    try {
      const restored = isSerializedDockview(options.hostState)
        ? options.hostState
        : undefined;
      if (restored && this.restoreDockview(restored)) {
        // restored live dock tree
      } else {
        const built = buildDockview(layout);
        dockview.fromJSON({
          ...built,
          floatingGroups: [],
          popoutGroups: [],
        } as SerializedDockview);
      }
    } catch {
      try {
        const built = buildDockview(layout);
        dockview.fromJSON({
          ...built,
          floatingGroups: [],
          popoutGroups: [],
        } as SerializedDockview);
      } catch {
        // Fallback: a single group with every pane as a tab.
        const panes = [...this.paneMeta.values()];
        for (const pane of panes) {
          dockview.addPanel({
            id: pane.id,
            component: 'workspace-surface',
            title: pane.title,
            params: {
              paneId: pane.id,
              surface: pane.surface,
              config: pane.config,
              viewId: pane.viewId,
              view: pane.view,
            },
          });
        }
      }
    }
    this.rebuilding = false;
    this.closedIds.clear();
    const known = new Set([...this.paneMeta.keys()]);
    for (const id of options.closed ?? []) {
      if (known.has(id)) this.closedIds.add(id);
      else this.closedIds.add(id);
    }
    // Reconcile persisted closed ids with panels removed from the saved tree.
    const live = new Set(dockview.panels.map((panel) => panel.id));
    for (const id of known) {
      if (!live.has(id) && !this.closedIds.has(id)) this.closedIds.add(id);
    }
    this.setActivePane(dockview.activePanel?.id ?? live.values().next().value);
    this.publishContext(this.dockContext());
    this.syncActivation();
    this.notify();
  }

  private restoreDockview(data: SerializedDockview): boolean {
    if (!this.dockview) return false;
    try {
      this.dockview.fromJSON(data as SerializedDockview);
      return true;
    } catch {
      return false;
    }
  }

  private createSurfaceRenderer(panelId: string): IContentRenderer {
    const wrapper = document.createElement('div');
    wrapper.className = 'workspace-dock-surface';
    const host = this;
    return {
      element: wrapper,
      init(params) {
        const panelParams = (params.params ?? {}) as {
          paneId?: string;
          surface?: string;
          config?: unknown;
          viewId?: string;
          view?: PaneMeta['view'];
        };
        const id = panelParams.paneId ?? panelId;
        const meta = host.paneMeta.get(id);
        const surface = panelParams.surface ?? meta?.surface;
        if (!surface) return;
        const viewId = panelParams.viewId ?? meta?.viewId;
        const view = panelParams.view ?? meta?.view;
        if (!meta) {
          host.paneMeta.set(id, {
            id,
            surface,
            title: surfaceTitle(surface),
            config: panelParams.config,
            viewId,
            view,
          });
        }
        const element = host.paneElement({
          kind: 'pane',
          id,
          surface,
          config: panelParams.config,
          viewId,
          view,
        });
        if (wrapper.firstElementChild !== element) wrapper.replaceChildren(element);
      },
      dispose() {
        // The cached surface element survives reparenting and reopen.
      },
    };
  }

  private bindDockviewEvents(dockview: DockviewComponent): void {
    const update = (): void => {
      if (this.rebuilding) return;
      this.syncActivation();
      this.publishContext(this.dockContext());
      this.notify();
    };
    const trackPanel = (panel: DockviewPanel): void => {
      if (this.trackedPanels.has(panel.id)) return;
      this.trackedPanels.add(panel.id);
      const sub = panel.api.onDidActiveChange(() => update());
      const vis = panel.api.onDidVisibilityChange(() => update());
      const focus = panel.api.onDidFocusChange(() => update());
      this.layoutListeners.push(() => {
        sub.dispose();
        vis.dispose();
        focus.dispose();
      });
      this.watchPopoutWindow(panel);
    };
    const subs = [
      dockview.onDidAddPanel((panel) => {
        trackPanel(panel as DockviewPanel);
        if (this.rebuilding) return;
        this.closedIds.delete(panel.id);
        update();
      }),
      dockview.onDidRemovePanel((panel) => {
        if (this.rebuilding) return;
        this.closedIds.add(panel.id);
        this.publishContext(this.dockContext());
        this.notify();
      }),
      dockview.onDidActivePanelChange((panel) => {
        if (this.rebuilding) return;
        this.setActivePane(panel?.id);
        update();
      }),
      dockview.onDidLayoutChange(() => update()),
      dockview.onDidLayoutFromJSON(() => update()),
      dockview.onDidMovePanel(() => update()),
      dockview.onDidMaximizedGroupChange(() => {
        if (this.rebuilding) return;
        this.publishContext(this.dockContext());
        this.notify();
      }),
      dockview.onDidActiveGroupChange(() => {
        if (this.rebuilding) return;
        this.publishContext(this.dockContext());
        update();
      }),
      dockview.onDidAddGroup((group) => {
        const vis = group.api.onDidVisibilityChange(() => update());
        const active = group.api.onDidActiveChange(() => update());
        this.layoutListeners.push(() => {
          vis.dispose();
          active.dispose();
        });
      }),
    ];
    this.layoutListeners.push(...subs.map((sub) => () => sub.dispose()));
  }

  private watchPopoutWindow(panel: DockviewPanel): void {
    const onFocus = (): void => this.syncActivation();
    const windows = new Set<Window>();
    const attach = (): void => {
      const element = panel.api.location.type === 'popout' ? panel.api.getWindow() : undefined;
      if (!element || windows.has(element)) return;
      windows.add(element);
      element.addEventListener('focus', onFocus);
      element.addEventListener('blur', onFocus);
      element.addEventListener('resize', onFocus);
      element.document?.addEventListener('visibilitychange', onFocus);
      this.popoutCleanups.push(() => {
        element.removeEventListener('focus', onFocus);
        element.removeEventListener('blur', onFocus);
        element.removeEventListener('resize', onFocus);
        element.document?.removeEventListener('visibilitychange', onFocus);
      });
    };
    attach();
    panel.api.onDidLocationChange(() => {
      attach();
      this.syncActivation();
      if (panel.api.location.type === 'popout') {
        this.copyPopoutChrome(panel.api.getWindow());
      }
      this.notify();
    });
  }

  /** Copy the workspace chrome's design tokens and styles into a same-origin pop-out. */
  private copyPopoutChrome(popout: Window): void {
    try {
      copyWorkspaceChromeToPopout(popout.document);
    } catch {
      // A cross-origin or closed pop-out keeps its own document.
    }
  }

  private dockContext() {
    const dockview = this.dockview;
    const active = dockview?.activePanel;
    const group = active?.group;
    const order = group?.panels?.map((panel) => panel.id) ?? [];
    const maximized = Boolean(active && group && group.api?.isMaximized?.());
    return {
      activePaneId: active?.id ?? this.activePaneId,
      activePaneTitle: active ? this.paneMeta.get(active.id)?.title : undefined,
      maximized,
      floating: active?.api.location.type === 'floating',
      groupCount: dockview?.groups?.length ?? 0,
      tabCount: order.length,
      tabIndex: active ? order.indexOf(active.id) : -1,
    };
  }

  private syncActivation(): void {
    const docVisible =
      typeof document === 'undefined' ? true : document.visibilityState !== 'hidden';
    for (const panel of this.dockview?.panels ?? []) {
      const element = this.paneElements.get(panel.id);
      if (!element) continue;
      const popout = panel.api.location.type === 'popout';
      let windowVisible = docVisible;
      let windowFocused = true;
      if (popout) {
        try {
          const win = panel.api.getWindow();
          windowVisible = win.document.visibilityState !== 'hidden';
          windowFocused = win.document.hasFocus();
        } catch {
          windowVisible = false;
          windowFocused = false;
        }
      }
      const visible = Boolean(panel.api.isVisible) && windowVisible && windowFocused;
      this.setActivity(element, visible, visible);
    }
  }

  firstPaneId(): string | undefined {
    return this.paneOrder()[0];
  }

  paneOrder(): string[] {
    const live = this.dockview?.panels.map((panel) => panel.id) ?? [];
    const all = [...this.paneMeta.keys()];
    const ordered = [...live, ...all.filter((id) => !live.includes(id))];
    return ordered;
  }

  run(action: LayoutAction): boolean {
    const dockview = this.dockview;
    const panel = dockview?.activePanel;
    if (!dockview) return false;
    if (action === 'close') {
      if (!panel) return false;
      this.closedIds.add(panel.id);
      panel.api.close();
      return true;
    }
    if (action === 'reopen') {
      const closed = [...this.paneMeta.keys()].find((id) => this.closedIds.has(id));
      if (!closed) return false;
      const meta = this.paneMeta.get(closed);
      if (!meta) return false;
      this.closedIds.delete(closed);
      dockview.addPanel({
        id: meta.id,
        component: 'workspace-surface',
        title: meta.title,
        params: {
          paneId: meta.id,
          surface: meta.surface,
          config: meta.config,
          viewId: meta.viewId,
          view: meta.view,
        },
      });
      this.notify();
      return true;
    }
    if (action === 'focus-next' || action === 'focus-prev') {
      if (action === 'focus-next') dockview.moveToNext({ includePanel: true });
      else dockview.moveToPrevious({ includePanel: true });
      const next = dockview.activePanel;
      if (next) this.setActivePane(next.id);
      return true;
    }
    if (!panel) return false;
    if (action === 'reorder-left' || action === 'reorder-right') {
      const group = panel.group;
      const order = group?.panels?.map((item) => item.id) ?? [];
      const index = order.indexOf(panel.id);
      const target = index + (action === 'reorder-left' ? -1 : 1);
      if (index < 0 || target < 0 || target >= order.length) return false;
      panel.api.moveTo({ group, position: 'center', index: target });
      return true;
    }
    if (action === 'split-right' || action === 'split-down') {
      const meta = this.paneMeta.get(panel.id);
      if (!meta) return false;
      const counter = ++this.dynamicPaneCounter;
      const id = `${panel.id}~split${counter}`;
      this.paneMeta.set(id, { ...meta, id });
      this.closedIds.delete(id);
      dockview.addPanel({
        id,
        component: 'workspace-surface',
        title: meta.title,
        params: {
          paneId: id,
          surface: meta.surface,
          config: meta.config,
          viewId: meta.viewId,
          view: meta.view,
        },
        position: {
          referencePanel: panel.id,
          direction: action === 'split-right' ? 'right' : 'down',
        },
      });
      this.notify();
      return true;
    }
    if (action === 'maximize') {
      if (panel.api.isMaximized()) panel.api.exitMaximized();
      else panel.api.maximize();
      this.publishContext(this.dockContext());
      this.notify();
      return true;
    }
    if (action === 'float') {
      if (panel.api.location.type === 'floating') return false;
      dockview.addFloatingGroup(panel as unknown as DockviewPanel);
      this.notify();
      return true;
    }
    if (action === 'dock') {
      if (panel.api.location.type !== 'floating') return false;
      const target = dockview.groups.find(
        (group) => group.api.location.type !== 'floating' && group.api.location.type !== 'popout'
      );
      if (!target) return false;
      panel.api.moveTo({ group: target, position: 'center' });
      this.notify();
      return true;
    }
    if (action === 'popout') {
      void dockview
        .addPopoutGroup(panel as unknown as DockviewPanel)
        .then((opened) => {
          if (!opened) return;
          this.copyPopoutChrome(panel.api.getWindow());
          this.syncActivation();
          this.notify();
        })
        .catch(() => undefined);
      return true;
    }
    if (action === 'tab-next') {
      const groups = dockview.groups.filter((group) => group !== panel.group);
      if (groups.length === 0) return false;
      const currentIndex = dockview.groups.indexOf(panel.group);
      const target = groups[(currentIndex + 1) % groups.length] ?? groups[0];
      if (!target) return false;
      panel.api.moveTo({ group: target, position: 'center' });
      this.notify();
      return true;
    }
    return false;
  }

  serializeHost(): unknown {
    return this.dockview?.toJSON();
  }

  override closed(): readonly string[] {
    return [...this.closedIds];
  }

  override reset(ast?: WorkspaceLayout): boolean {
    const target = ast ?? this.defaultLayout;
    if (!target || !this.options) return false;
    this.closedIds.clear();
    this.trackedPanels.clear();
    this.options = { ...this.options, hostState: undefined, closed: [] };
    this.renderLayout(target, this.options);
    this.options.onLayoutReset?.();
    return true;
  }

  protected override get groupCount(): number {
    return this.dockview?.groups?.length ?? 1;
  }

  override dispose(): void {
    this.destroyDockview();
    this.paneMeta.clear();
    super.dispose();
  }

  private destroyDockview(): void {
    for (const cleanup of [...this.layoutListeners, ...this.popoutCleanups]) cleanup();
    this.layoutListeners = [];
    this.popoutCleanups = [];
    this.trackedPanels.clear();
    document.removeEventListener('visibilitychange', this.onDocumentVisibility);
    try {
      this.dockview?.dispose();
    } catch {
      // Disposal is best-effort during shell teardown.
    }
    this.dockview = undefined;
  }
}
