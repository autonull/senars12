import { css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { dispatchCommand, dispatch } from '../core/commands';
import { startOfflineDemo } from '../core/demo';
import {
  $activeLens,
  $activeRenderer,
  $aspect,
  $collapsedBlocks,
  $connectionState,
  $graphNodes,
  $panels,
  $selectedEdgeId,
  $selectedNodeId,
  $workspaceGraph,
  eventBus,
  mountOverlayWiring,
  navigationForKey,
  setAspect,
  send,
  setWorkspaceFocus,
} from '../core/index';
import { $knowledgeAudit } from '../core/store';
import { type DrawerSection, type DrawerTab } from '../core/events';
import { ASPECT_ICONS, ASPECT_LABELS, ASPECTS, type Aspect } from '../framework/coordinates';
import { $focusStack } from '../kernel/state';
import { mountLiveAnnouncer } from '../core/live-announcer';
import './overlays/index';
import './unified-drawer';
import './work-status';

const isEditableTarget = (event: KeyboardEvent): boolean =>
  event
    .composedPath()
    .some(
      (node) =>
        node instanceof HTMLElement &&
        (node.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(node.tagName))
    );

import '../spacegraph/spacegraph-viewport';
import './graph-minimap';
import './graph-toolbar';
import './space-hud';
import './renderers/notebook';
import './workspace-host';
import './composer';
import './panel-dock';
import './contradiction-badge';
import './error-boundary';
import './first-run-tour';
import './chat-history-panel';
import './lens-designer';
import './connection-banner';
import './primitives/empty-state';

@customElement('app-layout')
export class AppLayout extends BaseComponent {
  static override styles = css`
    :host {
      display: grid; height: 100vh;
      grid-template-rows: auto 1fr auto;
      grid-template-areas:
        "top"
        "body"
        "bottom";
      container-type: inline-size;
      container-name: app;
    }

    .top-area { grid-area: top; display: flex; flex-direction: column; min-width: 0; }
    .workspace-bar {
      flex: 0 0 auto; display: flex; align-items: center; flex-wrap: wrap;
      gap: var(--spacing-scale-4);
      padding: var(--spacing-scale-2) var(--spacing-scale-4);
      background: var(--colors-semantic-bg-panel-solid);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
      min-width: 0;
    }
    .wordmark {
      font-weight: var(--typography-fontWeights-bold);
      font-size: var(--typography-scale-base);
      letter-spacing: 0.02em;
      color: var(--colors-semantic-text-primary);
    }
    s-work-status { margin-left: auto; flex: 1 1 auto; min-width: 0; justify-content: flex-end; }
    .toolbar-area { flex: 0 0 auto; min-width: 0; overflow-x: auto; scrollbar-width: none; }
    .toolbar-area::-webkit-scrollbar { display: none; }
    .banner-area { flex: 0 0 auto; min-width: 0; }

    .body-area {
      grid-area: body; display: flex; min-width: 0; min-height: 0;
      position: relative; overflow: hidden;
    }
    .graph-area {
      flex: 1; min-width: 0; position: relative;
      display: flex; flex-direction: column;
    }

    .panel-left { flex-shrink: 0; overflow: hidden; border-right: 1px solid var(--colors-semantic-border-subtle); }
    .panel-right { flex-shrink: 0; overflow: hidden; border-left: 1px solid var(--colors-semantic-border-subtle); }

    .bottom-area { grid-area: bottom; display: flex; flex-direction: column; min-width: 0; }

    .empty-overlay {
      position: absolute; inset: 0; display: flex;
      align-items: center; justify-content: center;
      background: var(--colors-semantic-bg-base);
      z-index: 1;
    }

    @container app (max-width: 640px) {
      .workspace-bar { gap: var(--spacing-scale-2); padding: var(--spacing-scale-2); }
      s-work-status { margin-left: 0; flex-basis: 100%; justify-content: flex-start; }
      .body-area { flex-direction: column; }
      .panel-left, .panel-right { border: none; border-bottom: 1px solid var(--colors-semantic-border-subtle); }
    }

    @container app (min-width: 641px) and (max-width: 1024px) {
      .panel-left { max-width: 280px; }
      .panel-right { max-width: 320px; }
    }

    @container app (min-width: 1025px) {
      .panel-left { max-width: 360px; }
      .panel-right { max-width: 400px; }
    }
  `;

  #wiring?: ReturnType<typeof mountOverlayWiring>;
  #disposeLiveAnnouncer?: () => void;
  #onDrawerOpen = ({ section, tab }: { section: DrawerSection; tab?: DrawerTab }): void => {
    const drawer = this.shadowRoot?.querySelector('s-unified-drawer') as
      | { open(section: DrawerSection, tab?: DrawerTab): void }
      | null;
    drawer?.open(section, tab);
  };
  #onDrawerClose = (): void => {
    const drawer = this.shadowRoot?.querySelector('s-unified-drawer') as
      | { close(): void }
      | null;
    drawer?.close();
  };
  #onGlobalKey = (event: KeyboardEvent): void => {
    if (event.metaKey || event.ctrlKey) {
      const key = event.key.toLowerCase();
      if (key === 'k') {
        event.preventDefault();
        dispatchCommand('overlay.palette');
      } else if ((key === 'z' || key === 'y') && !isEditableTarget(event)) {
        const redo = key === 'y' || event.shiftKey;
        const entry = [...$knowledgeAudit.get()]
          .reverse()
          .find((e) => e.undoable && (redo ? e.undone : !e.undone));
        if (entry) {
          event.preventDefault();
          send(redo ? { type: 'knowledge.redo', id: entry.id } : { type: 'knowledge.undo', id: entry.id });
        }
      }
      return;
    }
    const overlays = this.#wiring?.host.manager;
    if (event.altKey || overlays?.hasModal() || overlays?.containsFocus()) return;
    if (event.key === 'Escape') {
      this.#onDrawerClose();
      return;
    }
    if (isEditableTarget(event)) return;

    // Trail-first navigation: Backspace returns to the previous focus.
    if (event.key === 'Backspace' && $focusStack.canGoBack()) {
      event.preventDefault();
      $focusStack.back();
      return;
    }

    // Composer focus (N11): `/` lands on the docked composer under the same guards.
    if (event.key === '/') {
      event.preventDefault();
      dispatchCommand('composer.focus');
      return;
    }

    // Aspect switching shortcuts (no modifiers) — 1-7 for the 7 aspects
    const aspectKeys: Record<string, Aspect> = {
      '1': 'neighborhood',
      '2': 'content',
      '3': 'provenance',
      '4': 'origin',
      '5': 'history',
      '6': 'ambient',
      '7': 'direct',
    };
    const aspectKey = aspectKeys[event.key];
    if (aspectKey) {
      event.preventDefault();
      setAspect(aspectKey);
      return;
    }

    // Graph-specific shortcuts (no modifiers)
    const graph = $workspaceGraph.get();
    if ($activeRenderer.get() === 'graph-2d') {
      switch (event.key.toLowerCase()) {
        case 'a': {
          event.preventDefault();
          dispatchCommand('graph.ask-selection');
          return;
        }
      }
    }

    const target = navigationForKey(graph, event.key, graph.focus, $collapsedBlocks.get());
    if (target === undefined) return;
    event.preventDefault();
    setWorkspaceFocus(target);
  };

  /** Studio-specific shortcuts (meta/ctrl modifiers). */
  #onStudioKey = (event: KeyboardEvent): void => {
    if (!(event.metaKey || event.ctrlKey)) return;
    switch (event.key.toLowerCase()) {
      case 'e': {
        event.preventDefault();
        dispatch('studio:export');
        return;
      }
      case 'i': {
        event.preventDefault();
        dispatch('studio:import');
        return;
      }
      case 's': {
        event.preventDefault();
        // Save composition as preset (prompt for name)
        const name = prompt('Save preset as:', 'custom-preset');
        if (name) {
          import('../apps/studio/presets').then(({ registerStudioPresets }) => {
            // This would need more work to actually persist; for now just show the composition URL
            const params = new URLSearchParams(globalThis.location?.search ?? '');
            alert(`Preset URL: ${globalThis.location.origin}${globalThis.location.pathname}?preset=${params.get('preset')}`);
          });
        }
        return;
      }
    }
  };

  override connectedCallback() {
    super.connectedCallback();
    this.mountOverlays();
    this.#disposeLiveAnnouncer = mountLiveAnnouncer();
    eventBus.on('drawer:open', this.#onDrawerOpen);
    eventBus.on('drawer:close', this.#onDrawerClose);
    window.addEventListener('keydown', this.#onGlobalKey);
    window.addEventListener('keydown', this.#onStudioKey);
    this.watch($panels);
    this.watch($graphNodes);
    this.watch($workspaceGraph);
    this.watch($activeRenderer);
    this.watchWith($selectedNodeId, () => this.syncInspector());
    this.watchWith($selectedEdgeId, () => this.syncInspector());
  }

  override disconnectedCallback() {
    eventBus.off('drawer:open', this.#onDrawerOpen);
    eventBus.off('drawer:close', this.#onDrawerClose);
    window.removeEventListener('keydown', this.#onGlobalKey);
    window.removeEventListener('keydown', this.#onStudioKey);
    this.#disposeLiveAnnouncer?.();
    this.#disposeLiveAnnouncer = undefined;
    this.#wiring?.dispose();
    this.#wiring = undefined;
    super.disconnectedCallback();
  }

  private mountOverlays() {
    this.#wiring ??= mountOverlayWiring();
  }

  /** The inspector popover follows the live selection: open while a node/edge is chosen. */
  private syncInspector() {
    const active = $selectedNodeId.get() !== null || $selectedEdgeId.get() !== null;
    if (active) this.#wiring?.host.open('inspector');
    else this.#wiring?.host.close('inspector');
  }

  override render() {
    const panels = $panels.get();
    const hasNodes = $graphNodes.get().size > 0 || $workspaceGraph.get().blocks.size > 0;
    const renderer = $activeRenderer.get();
    const notebook = renderer === 'notebook';
    const is3D = renderer === 'graph-3d';
    const anyPanelOpen = ['search', 'chat', 'lens-designer', 'split'].some(
      (id) => panels.get(id)?.open
    );

    return html`
      <div class="top-area">
        <div class="workspace-bar">
          <span class="wordmark">SeNARS</span>
          <s-work-status></s-work-status>
        </div>
        <div class="toolbar-area">
          ${notebook || is3D ? '' : html`<graph-toolbar></graph-toolbar>`}
        </div>
        <div class="banner-area"><connection-banner></connection-banner></div>
      </div>

      <div class="body-area">
        ${
          anyPanelOpen
            ? html`
          <div class="panel-right" style="width:360px">
            <panel-dock></panel-dock>
          </div>
        `
            : ''
        }

        <div class="graph-area">
          ${!notebook && is3D ? html`<s-space-hud></s-space-hud><graph-minimap></graph-minimap>` : ''}
${
  !notebook && !hasNodes
    ? html`
            <div class="empty-overlay">
              <s-empty-state
                icon="brain"
                heading="Start with SeNARS"
                description="Explore the graph or run the labeled offline demo to see an answer with Why? — no credentials needed."
                size="lg"
              >
                <div slot="action" style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
                  <s-button variant="primary" @click=${startOfflineDemo}>Try offline demo</s-button>
                  <s-button @click=${() => dispatchCommand('overlay.provider')}>Choose a model</s-button>
                </div>
              </s-empty-state>
            </div>
          `
    : ''
}
          <workspace-host></workspace-host>
          <s-first-run-tour></s-first-run-tour>
        </div>

        <s-unified-drawer hidden></s-unified-drawer>
      </div>

      <div class="bottom-area">
        <senars-composer placement="docked"></senars-composer>
      </div>

      <!-- Floating composer: opens on composer:open (agent-driven positioning);
           composer:focus/prefill land on the docked instance above. -->
      <senars-composer placement="floating"></senars-composer>

      <error-boundary></error-boundary>
    `;
  }

  private focusInput() {
    const composer = this.shadowRoot?.querySelector('senars-composer[placement="docked"]');
    (composer as { focusInput?: () => void })?.focusInput?.();
  }
}
