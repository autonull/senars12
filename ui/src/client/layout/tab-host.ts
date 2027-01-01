import type { LayoutAction } from '../core/workspace-layout';
import type { PaneLayout, WorkspaceLayout } from '../framework/layout';
import { BaseLayoutHost, type LayoutHostOptions, panePriority, surfaceTitle } from './host-base';
import { renderTabContent } from './tab-indicators';

/** Flattened tab/preset host for phones and coarse pointers. */
export class TabHost extends BaseLayoutHost {
  readonly kind = 'tabs' as const;
  private panes: PaneLayout[] = [];
  private readonly tabBar = document.createElement('div');
  private readonly body = document.createElement('div');

  constructor() {
    super();
    this.element.classList.add('workspace-tabs-host');
    this.tabBar.className = 'workspace-tabs-bar';
    this.tabBar.setAttribute('role', 'tablist');
    this.tabBar.setAttribute('aria-label', 'Workspace panes');
    this.body.className = 'workspace-tabs-body';
    this.element.addEventListener('pointerdown', (event) => {
      this.updateActiveFromElement(event.target);
      this.syncActivity();
      this.notify();
    });
    this.element.addEventListener('focusin', (event) => {
      this.updateActiveFromElement(event.target);
      this.syncActivity();
    });
  }

  renderLayout(layout: WorkspaceLayout, options: LayoutHostOptions): void {
    const state = (options.hostState ?? {}) as { activePaneId?: string };
    this.panes = this.collectPanes(layout);
    const ordered = this.openPanes();
    // Default to the first content pane (Graph/Notebook/Console on Overview),
    // never a chrome strip — a phone landing on a 40px status rail is a blank
    // screen with one extra tap.
    this.activePaneId =
      state.activePaneId && ordered.some((pane) => pane.id === state.activePaneId)
        ? state.activePaneId
        : ordered[0]?.id;
    this.build();
    this.watchIndicators(() => this.refreshIndicators());
  }

  private refreshIndicators(): void {
    for (const button of this.tabBar.querySelectorAll<HTMLButtonElement>('[data-pane-tab]')) {
      const surface = button.dataset.surface;
      if (!surface) continue;
      renderTabContent(button, surface, surfaceTitle(surface));
    }
  }

  /** Tabs display content first, then composer/inspector, then chrome/timeline. */
  private openPanes(): PaneLayout[] {
    return this.panes
      .filter((pane) => !this.closedIds.has(pane.id))
      .sort((a, b) => panePriority(a.surface) - panePriority(b.surface));
  }

  private collectPanes(layout: WorkspaceLayout): PaneLayout[] {
    const out: PaneLayout[] = [];
    const visit = (node: WorkspaceLayout): void => {
      if (node.kind === 'pane') out.push(node);
      else if (node.kind === 'grid') Object.values(node.children).forEach(visit);
      else node.children.forEach(visit);
    };
    visit(layout);
    return out;
  }

  private build(): void {
    this.element.replaceChildren();
    this.tabBar.replaceChildren();
    this.body.replaceChildren();
    for (const pane of this.openPanes()) {
      const title = surfaceTitle(pane.surface);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'workspace-tab';
      button.dataset.paneTab = pane.id;
      button.dataset.surface = pane.surface;
      button.setAttribute('role', 'tab');
      button.setAttribute('aria-selected', String(pane.id === this.activePaneId));
      renderTabContent(button, pane.surface, title);
      button.addEventListener('click', () => {
        this.activePaneId = pane.id;
        this.build();
        this.publishContext();
        this.notify();
      });
      button.addEventListener('keydown', (event: Event) => {
        const key = (event as KeyboardEvent).key;
        if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
        event.preventDefault();
        const open = this.openPanes();
        const index = open.findIndex((candidate) => candidate.id === pane.id);
        const delta = key === 'ArrowRight' ? 1 : -1;
        const next = open[(index + delta + open.length) % open.length];
        if (!next) return;
        this.activePaneId = next.id;
        this.build();
        this.publishContext();
        this.notify();
        this.tabBar
          .querySelector<HTMLButtonElement>(`[data-pane-tab="${next.id}"]`)
          ?.focus();
      });
      this.tabBar.appendChild(button);
    }
    const active = this.panes.find((pane) => pane.id === this.activePaneId);
    if (active) {
      const wrapper = document.createElement('div');
      wrapper.className = 'workspace-tab-pane';
      wrapper.append(this.paneElement(active));
      this.body.appendChild(wrapper);
    }
    this.element.append(this.tabBar, this.body);
    this.syncActivity();
  }

  private syncActivity(): void {
    for (const [id, element] of this.paneElements) {
      const shown = id === this.activePaneId && !this.closedIds.has(id);
      this.setActivity(element, shown, shown);
    }
  }

  override focusSurface(surface: string): boolean {
    const pane = this.panes.find((candidate) => candidate.surface === surface);
    if (!pane) return false;
    this.closedIds.delete(pane.id);
    this.activePaneId = pane.id;
    this.build();
    this.publishContext();
    this.notify();
    return true;
  }
  firstPaneId(): string | undefined {
    return this.paneOrder()[0];
  }

  paneOrder(): string[] {
    return this.panes.map((pane) => pane.id);
  }

  run(action: LayoutAction): boolean {
    const open = this.openPanes().map((pane) => pane.id);
    if (action === 'close') {
      if (!this.activePaneId) return false;
      this.closedIds.add(this.activePaneId);
      this.activePaneId = open.find((id) => id !== this.activePaneId);
      this.build();
      this.publishContext();
      this.notify();
      return true;
    }
    if (action === 'reopen') {
      const closed = this.panes.map((pane) => pane.id).find((id) => this.closedIds.has(id));
      if (!closed) return false;
      this.closedIds.delete(closed);
      this.activePaneId = closed;
      this.build();
      this.publishContext();
      this.notify();
      return true;
    }
    if (action === 'focus-next' || action === 'focus-prev') {
      if (open.length < 2) return false;
      const index = Math.max(open.indexOf(this.activePaneId ?? ''), 0);
      const delta = action === 'focus-next' ? 1 : -1;
      this.activePaneId = open[(index + delta + open.length) % open.length];
      this.build();
      this.publishContext();
      this.notify();
      return true;
    }
    return false;
  }

  serializeHost(): unknown {
    return { kind: 'tabs', activePaneId: this.activePaneId };
  }

  override dispose(): void {
    this.panes = [];
    super.dispose();
  }
}
