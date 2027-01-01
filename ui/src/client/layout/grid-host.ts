import type { LayoutAction } from '../core/workspace-layout';
import type {
  GridLayout,
  SplitLayout,
  TabsLayout,
  WorkspaceLayout,
} from '../framework/layout';
import { BaseLayoutHost, type LayoutHostOptions, surfaceTitle } from './host-base';
import { renderTabContent } from './tab-indicators';

interface RenderState {
  readonly activeTabs: Map<string, string>;
}

export class GridHost extends BaseLayoutHost {
  readonly kind = 'grid' as const;

  constructor() {
    super();
    this.element.classList.add('workspace-layout-grid');
  }
  private readonly activeTabs = new Map<string, string>();
  private storedActive?: string;

  renderLayout(layout: WorkspaceLayout, options: LayoutHostOptions): void {
    const state = (options.hostState ?? {}) as {
      activePaneId?: string;
      activeTabs?: Record<string, string>;
    };
    this.storedActive = state.activePaneId;
    this.activeTabs.clear();
    for (const [tabsId, childId] of Object.entries(state.activeTabs ?? {})) {
      this.activeTabs.set(tabsId, childId);
    }
    this.element.replaceChildren();
    this.element.addEventListener('pointerdown', this.onPointerDown);
    this.element.addEventListener('focusin', this.onPointerDown);
    const tree = this.renderNode(layout, { activeTabs: this.activeTabs });
    this.element.appendChild(tree);
    const panes = this.paneOrder();
    const preferred = this.storedActive && panes.includes(this.storedActive) ? this.storedActive : panes[0];
    this.activePaneId = preferred;
    this.syncActivity();
    this.watchIndicators(() => this.refreshIndicators());
  }

  private refreshIndicators(): void {
    for (const button of this.element.querySelectorAll<HTMLButtonElement>('[data-tab-id]')) {
      const surface = button.dataset.surface;
      if (!surface) continue;
      renderTabContent(button, surface, surfaceTitle(surface));
    }
  }

  private onPointerDown = (event: Event): void => {
    this.updateActiveFromElement(event.target);
    this.syncActivity();
    this.notify();
  };

  private renderNode(layout: WorkspaceLayout, state: RenderState): HTMLElement {
    if (layout.kind === 'pane') return this.renderPane(layout);
    if (layout.kind === 'tabs') return this.renderTabs(layout, state);
    if (layout.kind === 'split') return this.renderSplit(layout, state);
    return this.renderGrid(layout, state);
  }

  private renderPane(layout: Extract<WorkspaceLayout, { kind: 'pane' }>): HTMLElement {
    const wrapper = document.createElement('div');
    wrapper.className = 'layout-pane';
    wrapper.append(this.paneElement(layout));
    return wrapper;
  }

  private renderTabs(layout: TabsLayout, state: RenderState): HTMLElement {
    const container = document.createElement('div');
    container.className = 'layout-grid-tabs';
    const activeId =
      state.activeTabs.get(layout.id) ??
      (this.storedActive && layout.children.some((child) => child.kind === 'pane' && child.id === this.storedActive)
        ? this.storedActive
        : layout.active);
    state.activeTabs.set(layout.id, activeId);
    const bar = document.createElement('div');
    bar.className = 'layout-grid-tabbar';
    const body = document.createElement('div');
    body.className = 'layout-grid-tabbody';
    for (const child of layout.children) {
      const paneId = child.kind === 'pane' ? child.id : child.id;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'layout-grid-tab';
      button.dataset.tabId = child.id;
      button.dataset.surface = child.kind === 'pane' ? child.surface : '';
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', String(child.id === activeId));
      const title = this.labelForChild(child);
      if (child.kind === 'pane') renderTabContent(button, child.surface, title);
      else button.textContent = title;
      button.setAttribute('data-action', 'switch-tab');
      button.addEventListener('click', () => {
        state.activeTabs.set(layout.id, child.id);
        this.rerender();
      });
      button.addEventListener('keydown', (event: Event) => {
        const key = (event as KeyboardEvent).key;
        if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
        event.preventDefault();
        const index = layout.children.findIndex((item) => item.id === child.id);
        const delta = key === 'ArrowRight' ? 1 : -1;
        const next = layout.children[(index + delta + layout.children.length) % layout.children.length];
        if (!next) return;
        state.activeTabs.set(layout.id, next.id);
        this.rerender();
        this.element
          .querySelector<HTMLElement>(`[data-tab-id="${next.id}"]`)
          ?.focus?.();
      });
      bar.appendChild(button);
      if (child.id === activeId) {
        body.appendChild(this.renderNode(child, state));
        if (child.kind === 'pane' && paneId) this.activePaneId = child.id;
      }
    }
    container.append(bar, body);
    return container;
  }

  private labelForChild(child: WorkspaceLayout): string {
    if (child.kind === 'pane') return this.labelForPane(child.id, child.surface);
    return child.id;
  }

  private labelForPane(_id: string, surface: string): string {
    return surfaceTitle(surface);
  }

  private renderSplit(layout: SplitLayout, state: RenderState): HTMLElement {
    const container = document.createElement('div');
    container.className = `layout-split layout-split-${layout.direction}`;
    layout.children.forEach((child, index) => {
      const cell = document.createElement('div');
      cell.className = 'layout-split-cell';
      const size = layout.sizes[index] ?? 1;
      cell.style.flex = `${Math.max(size, 0.001)} 1 0`;
      cell.appendChild(this.renderNode(child, state));
      container.appendChild(cell);
    });
    return container;
  }

  private renderGrid(layout: GridLayout, state: RenderState): HTMLElement {
    const container = document.createElement('div');
    container.className = 'layout-grid';
    container.style.gridTemplateColumns = layout.columns;
    container.style.gridTemplateRows = layout.rows;
    container.style.gridTemplateAreas = layout.areas;
    for (const [area, child] of Object.entries(layout.children)) {
      const cell = document.createElement('div');
      cell.className = 'layout-grid-cell';
      cell.style.gridArea = area;
      cell.appendChild(this.renderNode(child, state));
      container.appendChild(cell);
    }
    return container;
  }

  private rerender(): void {
    if (!this.layout || !this.options) return;
    this.element.replaceChildren();
    const tree = this.renderNode(this.layout, { activeTabs: this.activeTabs });
    this.element.appendChild(tree);
    this.syncActivity();
    this.publishContext();
  }

  private syncActivity(): void {
    if (!this.layout) return;
    const visible = new Set<string>();
    const visit = (node: WorkspaceLayout): void => {
      if (node.kind === 'pane') {
        if (!this.closedIds.has(node.id)) visible.add(node.id);
      } else if (node.kind === 'grid') Object.values(node.children).forEach(visit);
      else if (node.kind === 'split') node.children.forEach(visit);
      else {
        const active = this.activeTabs.get(node.id) ?? node.active;
        const child = node.children.find((candidate) => candidate.id === active) ?? node.children[0];
        if (child) visit(child);
      }
    };
    visit(this.layout);
    for (const [id, element] of this.paneElements) {
      const shown = visible.has(id);
      this.setActivity(element, shown, shown);
    }
  }

  firstPaneId(): string | undefined {
    return this.paneOrder()[0];
  }

  paneOrder(): string[] {
    if (!this.layout) return [];
    const ids: string[] = [];
    const visit = (node: WorkspaceLayout): void => {
      if (node.kind === 'pane') ids.push(node.id);
      else if (node.kind === 'grid') Object.values(node.children).forEach(visit);
      else node.children.forEach(visit);
    };
    visit(this.layout);
    return ids;
  }

  run(action: LayoutAction): boolean {
    const order = this.paneOrder().filter((id) => !this.closedIds.has(id));
    if (action === 'close') {
      if (!this.activePaneId) return false;
      this.closedIds.add(this.activePaneId);
      this.activePaneId = order.find((id) => id !== this.activePaneId);
      this.rerender();
      return true;
    }
    if (action === 'reopen') {
      const closed = this.paneOrder().find((id) => this.closedIds.has(id));
      if (!closed) return false;
      this.closedIds.delete(closed);
      this.activePaneId = closed;
      this.rerender();
      return true;
    }
    if (action === 'focus-next' || action === 'focus-prev') {
      if (order.length < 2) return false;
      const index = Math.max(order.indexOf(this.activePaneId ?? ''), 0);
      const delta = action === 'focus-next' ? 1 : -1;
      this.activePaneId = order[(index + delta + order.length) % order.length];
      this.rerender();
      return true;
    }
    return false;
  }

  override focusSurface(surface: string): boolean {
    if (!this.layout) return false;
    let found: { paneId: string; tabsId?: string } | undefined;
    const visit = (node: WorkspaceLayout, tabsId?: string): void => {
      if (found) return;
      if (node.kind === 'pane') {
        if (node.surface === surface) found = { paneId: node.id, tabsId };
      } else if (node.kind === 'tabs') {
        node.children.forEach((child) => visit(child, node.id));
      } else if (node.kind === 'grid') {
        Object.values(node.children).forEach((child) => visit(child, tabsId));
      } else {
        node.children.forEach((child) => visit(child, tabsId));
      }
    };
    visit(this.layout);
    if (!found) return false;
    const target = found;
    if (target.tabsId) this.activeTabs.set(target.tabsId, target.paneId);
    this.activePaneId = target.paneId;
    this.rerender();
    return true;
  }

  serializeHost(): unknown {
    return {
      kind: 'grid',
      activePaneId: this.activePaneId,
      activeTabs: Object.fromEntries(this.activeTabs),
    };
  }

  override dispose(): void {
    this.element.removeEventListener('pointerdown', this.onPointerDown);
    this.element.removeEventListener('focusin', this.onPointerDown);
    super.dispose();
  }
}
