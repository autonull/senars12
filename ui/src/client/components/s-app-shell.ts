/**
 * App shell — the universal container for a SeNARS app.
 *
 * Mounts surfaces by placement, provides connection management,
 * and exposes the test API for e2e.
 */

import { css, html, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { applyGlobals, compositionFromUrl, compositionToSearch } from '../apps/shared/config-sync';
import { BaseComponent } from '../core/base-component';
import { hydrateFromUrl } from '../core/store';
import { mountOverlayWiring } from '../core/overlay-wiring';
import './overlays/index';
import { APP_SHELL_TAG, type AppDescriptor, appFor, type ConnectionConfig } from '../framework/app';
import type { Composition } from '../framework/composition';
import { surfaceTag } from '../framework/surface';
import { connect, disconnect, mountWorkspaceProjection } from '../kernel/index';
import '../apps/shared/app-chrome';
import '../apps/shared/composer-controls';
import '../core/view-host';
import './views/index';
import './composition-view';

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
    @container app (max-width: 760px) {
      .panels { position: fixed; }
      .panel-dock.left, .panel-dock.right {
        max-width: 100vw;
        bottom: 0;
      }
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
    composition-view {
      flex: 1 1 auto;
      min-height: 0;
    }
    .panels {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 10;
    }
    .panel-dock {
      pointer-events: auto;
    }
    .panel-dock.left {
      left: 0;
      top: 0;
      bottom: 0;
      display: flex;
      flex-direction: column;
    }
    .panel-dock.right {
      right: 0;
      top: 0;
      bottom: 0;
      display: flex;
      flex-direction: column;
    }
    .panel-dock.bottom {
      bottom: 0;
      left: 0;
      right: 0;
      display: flex;
      flex-direction: row;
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

  override connectedCallback(): void {
    super.connectedCallback();
    if (!workspaceProjectionMounted) {
      workspaceProjectionMounted = true;
      mountWorkspaceProjection();
    }
    hydrateFromUrl();
    this.#wiring ??= mountOverlayWiring();
    globalThis.addEventListener?.('popstate', this.resolveComposition);
    this.resolveAppWithRetry();
  }

  override disconnectedCallback(): void {
    globalThis.removeEventListener?.('popstate', this.resolveComposition);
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
    const params = new URLSearchParams(globalThis.location?.search ?? '');
    this.composition = compositionFromUrl(params, base);
    applyGlobals(this.composition?.globals);
  };

  /** A control changed the composition: reflect it in the URL, atoms and view. */
  private onCompositionChange = (event: CustomEvent<Composition>): void => {
    const composition = event.detail;
    globalThis.history?.replaceState(null, '', compositionToSearch(composition));
    applyGlobals(composition.globals);
    this.composition = composition;
  };

  /** The chrome's preset switcher chose another registered composition. */
  private onPresetChange = (event: CustomEvent<Composition>): void => {
    const composition = event.detail;
    globalThis.history?.replaceState(null, '', compositionToSearch(composition));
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
                .appTitle=${this.app?.name ?? ''}
                .tagline=${this.app?.description ?? ''}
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
              <composition-view .composition=${composition}></composition-view>
            </div>
          `
          : html`
            <app-chrome .appId=${this.appId} .appTitle=${this.app?.name ?? ''} .tagline=${this.app?.description ?? ''}></app-chrome>
            <div class="viewport"><slot name="viewport"></slot></div>
          `
      }
      <div class="panels">
        <slot name="panel"></slot>
        <div class="panel-dock left"></div>
        <div class="panel-dock right"></div>
        <div class="panel-dock bottom"></div>
      </div>
      <div class="overlays">
        <slot name="overlay"></slot>
      </div>
      <slot name="inline" class="inline"></slot>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-app-shell': AppShell;
  }
}
