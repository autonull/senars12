/**
 * App shell — the universal container for a SeNARS app.
 *
 * Mounts surfaces by placement, provides connection management,
 * and exposes the test API for e2e.
 */

import { css, html, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import {
  applyGlobals,
  compositionFromLocation,
  syncCompositionToLocation,
} from '../apps/shared/config-sync';
import { BaseComponent } from '../core/base-component';
import { eventBus } from '../core/events';
import { $workspaceStateNotice, hydrateFromUrl } from '../core/store';
import { mountLiveAnnouncer } from '../core/live-announcer';
import { mountOverlayWiring } from '../core/overlay-wiring';
import { mountWorkspaceShortcuts } from '../core/workspace-shortcuts';
import './overlays/index';
import { APP_SHELL_TAG, type AppDescriptor, appFor, type ConnectionConfig } from '../framework/app';
import { type Composition, compositionFor } from '../framework/composition';
import { surfaceTag } from '../framework/surface';
import { connect, disconnect, mountWorkspaceProjection } from '../kernel/index';
import '../apps/shared/app-chrome';
import '../apps/shared/composer-controls';
import '../core/view-host';
import './views/index';
import './composition-view';
import '../layout/workspace-layout-host';
import './composer';

/** The workspace projection binds global atoms; mount it once per page, not per shell. */
let workspaceProjectionMounted = false;

@customElement(APP_SHELL_TAG)
export class AppShell extends BaseComponent {
  static override styles = css`
    :host {
      display: block;
      height: 100vh;
      background: var(--colors-semantic-bg-base);
      color: var(--colors-semantic-text-primary);
      container-type: inline-size;
      container-name: app;
    }
    .viewport {
      width: 100%;
      height: 100%;
      flex: 1 1 auto;
      min-height: 0;
      position: relative;
    }
    .composition-app {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100vh;
    }
    composition-view,
    workspace-layout-host {
      flex: 1 1 auto;
      min-height: 0;
    }
    .panels {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 10;
    }
    .overlays {
      position: fixed;
      inset: 0;
      z-index: 100;
      pointer-events: none;
    }
    .overlay {
      pointer-events: auto;
    }
    .inline {
      display: contents;
    }
    slot[name='viewport'] {
      display: block;
      width: 100%;
      height: 100%;
    }
    ::slotted([slot='viewport']) {
      display: block;
      width: 100%;
      height: 100%;
    }
    ::slotted([slot='panel']) {
      display: block;
    }
    ::slotted([slot='overlay']) {
      display: block;
      position: fixed;
      inset: 0;
      z-index: 100;
    }
  `;

  @property({ attribute: 'app-id' }) appId = '';
  @property({ attribute: 'auto-connect' }) autoConnect = true;

  @state() private connectionState: 'disconnected' | 'connecting' | 'connected' = 'disconnected';
  @state() private mounted = false;
  @state() private app: AppDescriptor | undefined;
  @state() private composition: Composition | undefined;
  #wiring?: ReturnType<typeof mountOverlayWiring>;
  #disposeShortcuts?: () => void;
  #disposeLiveAnnouncer?: () => void;
  #disposeFocusSurface?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    if (!workspaceProjectionMounted) {
      workspaceProjectionMounted = true;
      mountWorkspaceProjection();
    }
    hydrateFromUrl();
    this.#wiring ??= mountOverlayWiring();
    this.#disposeShortcuts ??= mountWorkspaceShortcuts(this.#wiring.host.manager);
    this.#disposeLiveAnnouncer ??= mountLiveAnnouncer();
    this.#disposeFocusSurface = eventBus.on('workspace:focus-surface', ({ surface }) => {
      const host = this.renderRoot.querySelector('workspace-layout-host') as
        | (HTMLElement & { focusSurface?: (surface: string) => boolean })
        | null;
      if (host?.focusSurface?.(surface)) return;
      const fallback = compositionFor('workspace-debug');
      if (!fallback) return;
      syncCompositionToLocation(fallback);
      applyGlobals(fallback.globals);
      this.composition = fallback;
    });
    globalThis.addEventListener?.('popstate', this.resolveComposition);
    this.resolveAppWithRetry();
  }

  override disconnectedCallback(): void {
    this.#disposeFocusSurface?.();
    this.#disposeFocusSurface = undefined;
    globalThis.removeEventListener?.('popstate', this.resolveComposition);
    this.#disposeShortcuts?.();
    this.#disposeShortcuts = undefined;
    this.#disposeLiveAnnouncer?.();
    this.#disposeLiveAnnouncer = undefined;
    this.#wiring?.dispose();
    this.#wiring = undefined;
    this.disconnectApp();
    super.disconnectedCallback();
  }

  private resolveAppWithRetry(attempt = 0): void {
    if (!this.appId) {
      console.warn('[AppShell] No app-id provided');
      return;
    }
    this.app = appFor(this.appId);
    if (!this.app) {
      if (attempt < 50) {
        // Retry every 50ms for up to 2.5 seconds
        setTimeout(() => this.resolveAppWithRetry(attempt + 1), 50);
      } else {
        console.error(`[AppShell] App not found after retries: ${this.appId}`);
      }
      return;
    }
    this.mountSurfaces();
    this.resolveComposition();
    if (this.autoConnect) {
      this.connectApp();
    }
  }

  /** Resolve the composition a URL addresses, then apply its globals to the atoms. */
  private resolveComposition = (): void => {
    const base = this.app?.composition;
    if (!base) return;
    const result = compositionFromLocation(base);
    this.composition = result.composition;
    if (result.reason) $workspaceStateNotice.set(result.reason);
    applyGlobals(this.composition?.globals);
  };

  /** A control changed the composition: reflect it in the URL, atoms and view. */
  private onCompositionChange = (event: CustomEvent<Composition>): void => {
    const composition = event.detail;
    syncCompositionToLocation(composition);
    applyGlobals(composition.globals);
    this.composition = composition;
  };

  /** The chrome's preset switcher chose another registered composition. */
  private onPresetChange = (event: CustomEvent<Composition>): void => {
    const composition = event.detail;
    syncCompositionToLocation(composition);
    applyGlobals(composition.globals);
    this.composition = composition;
  };

  /**
   * Mount slotted surfaces. A composition app owns its viewport (the
   * `composition-view` mounts cells), so only its panels/overlays/inline mount
   * here; legacy apps still mount their viewport surfaces.
   */
  private mountSurfaces(): void {
    if (!this.app) return;
    const placements = this.app.composition
      ? (['panel', 'overlay', 'inline'] as const)
      : (['viewport', 'panel', 'overlay', 'inline'] as const);
    for (const placement of placements) {
      for (const surface of this.app.surfaces[placement] ?? []) {
        const element = document.createElement(surfaceTag(surface));
        element.setAttribute('slot', placement);
        this.appendChild(element);
      }
    }
    this.mounted = true;
  }

  private async connectApp(): Promise<void> {
    if (!this.app) return;

    this.connectionState = 'connecting';

    try {
      await connect();
      this.connectionState = 'connected';
    } catch (error) {
      console.error('[AppShell] Connection failed:', error);
      this.connectionState = 'disconnected';
    }
  }

  private async disconnectApp(): Promise<void> {
    if (this.connectionState === 'connected') {
      await disconnect();
      this.connectionState = 'disconnected';
    }
  }

  protected override render(): TemplateResult {
    const composition = this.composition;
    return html`
      ${
        composition
          ? html`
            <div class="composition-app">
              <app-chrome
                .appId=${this.appId}
                .showPresetSwitcher=${true}
                .presetId=${composition.id}
                @preset-change=${this.onPresetChange}
              >
                <composer-controls
                  slot="controls"
                  .composition=${composition}
                  @composition-change=${this.onCompositionChange}
                ></composer-controls>
              </app-chrome>
              <workspace-layout-host .composition=${composition}></workspace-layout-host>
            </div>
          `
          : html`
            <app-chrome .appId=${this.appId}></app-chrome>
            <div class="viewport"><slot name="viewport"></slot></div>
          `
      }
      <div class="panels">
        <slot name="panel"></slot>
      </div>
      <div class="overlays">
        <slot name="overlay"></slot>
      </div>
      <senars-composer placement="floating"></senars-composer>
      <slot name="inline" class="inline"></slot>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-app-shell': AppShell;
  }
}
