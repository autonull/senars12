import { css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { dispatchCommand, dispatch } from '../core/commands';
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
  $shell,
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
import './shell';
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
      position: relative;
      grid-template-rows: auto 1fr auto;
      grid-template-areas:
        "top"
        "body"
        "bottom";
      container-type: inline-size;
      container-name: app;
    }

    /* Region components render light-DOM so the shell owns layout and selectors. */
    s-shell-topbar, s-shell-toolbar, s-shell-panels, s-shell-canvas,
    s-shell-drawer, s-shell-composer { display: contents; }

    .shell-tabs {
      display: inline-flex; flex-wrap: wrap; gap: var(--spacing-scale-1);
      padding: 2px; border-radius: 999px;
      background: var(--colors-semantic-bg-panel);
      border: 1px solid var(--colors-semantic-border-subtle);
    }
    .shell-tab {
      display: inline-flex; align-items: center; min-height: 28px;
      padding: 0 var(--spacing-scale-3); border-radius: 999px;
      border: 1px solid transparent; background: transparent;
      color: var(--colors-semantic-text-secondary); cursor: pointer;
      font: inherit; font-size: var(--typography-scale-xs); white-space: nowrap;
      transition: var(--transitions-fast);
    }
    a.shell-tab { text-decoration: none; }
    .shell-tab:hover { color: var(--colors-semantic-text-primary); }
    .shell-tab[aria-selected='true'] {
      color: var(--colors-semantic-accent-primary);
      border-color: var(--colors-semantic-accent-primary);
      background: var(--colors-semantic-accent-primary-subtle);
    }
    .shell-tab:focus-visible {
      outline: 2px solid var(--colors-semantic-accent-primary); outline-offset: 2px;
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
    .workspace-bar[data-topbar='compact'] s-work-status { margin-left: 0; justify-content: flex-start; }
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
    .panel-dock { width: clamp(280px, 32vw, 380px); }
    .empty-actions {
      display: flex; gap: var(--spacing-scale-2); justify-content: center; flex-wrap: wrap;
    }

    .bottom-area { grid-area: bottom; display: flex; flex-direction: column; min-width: 0; }
    .bottom-area[data-composer='overlay'] {
      position: absolute; left: 50%; bottom: var(--spacing-scale-4);
      transform: translateX(-50%);
      width: min(760px, calc(100% - 2 * var(--spacing-scale-4)));
      z-index: 6; pointer-events: none;
    }
    .bottom-area[data-composer='overlay'] senars-composer { pointer-events: auto; }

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
    this.watch($shell);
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
    const shell = $shell.get();
    const drawer = html`<s-shell-drawer></s-shell-drawer>`;
    return html`
      <div class="top-area">
        <s-shell-topbar></s-shell-topbar>
        <s-shell-toolbar></s-shell-toolbar>
        <div class="banner-area"><connection-banner></connection-banner></div>
      </div>

      <div class="body-area">
        ${shell.drawerSide === 'left' ? drawer : ''}
        <s-shell-panels></s-shell-panels>
        <s-shell-canvas></s-shell-canvas>
        ${shell.drawerSide === 'left' ? '' : drawer}
      </div>

      <div class="bottom-area" data-composer=${shell.composer}>
        <s-shell-composer></s-shell-composer>
      </div>

      <error-boundary></error-boundary>
    `;
  }

  private focusInput() {
    const composer = this.shadowRoot?.querySelector('senars-composer[placement="docked"]');
    (composer as { focusInput?: () => void })?.focusInput?.();
  }
}
