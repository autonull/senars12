/**
 * The floating workspace HUD (§1, Phase 0.4) — the only always-present chrome,
 * and deliberately thin. It switches the active `WorkspaceRenderer` (the same
 * registry the shell mounts), shows the provider/backend chip, and expands two
 * popovers above the pill: a one-glance telemetry sparkline + latest-values
 * table, and a Panels menu derived from the `view.panel.*` commands. Controls
 * are added only when they do real work.
 */

import { css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { capabilityGate } from '../core/capabilities';
import { activeCommands, dispatchCommand } from '../core/commands';
import { eventBus } from '../core/events';
import { GRAPH_LAYERS, type GraphLayer, graphLayerDef } from '../core/graph-layer';
import { $lmProvider, type LmProviderState, providerLabel } from '../core/lm-provider';
import {
  $activeRenderer,
  $controlMode,
  $graphLayer,
  $graphNodes,
  $reasoningRunning,
  $telemetry,
  hasTemporalData,
  setGraphLayer,
} from '../core/store';
import type { ViewSpec } from '../core/view-spec';
import {
  rendererHasControl,
  workspaceRenderer,
  workspaceRenderers,
} from '../core/workspace-renderer';
import {
  DEFAULT_TELEMETRY_METRICS,
  TELEMETRY_RANGES,
  type TelemetryRange,
  telemetrySeries,
  telemetrySnapshot,
} from '../utils/telemetry-view';

/**
 * Open a registered overlay by id. The palette filters hidden overlays out of
 * its command list, but the HUD's own controls still reach them; the OverlayHost
 * enforces each descriptor's capability gate, so this never opens a locked one.
 */
const openOverlay = (id: string, event: Event): void =>
  eventBus.emit('overlay:open', { id, anchor: event.currentTarget as HTMLElement });

/** The provider chip is the provider switcher: it opens the Provider overlay. */
const providerChip = (provider: LmProviderState) =>
  provider.id === 'unknown'
    ? ''
    : html`<button
        class="chip"
        data-action="provider"
        title=${
          provider.stale
            ? `Requested ${provider.pending} — the engine kept ${providerLabel(provider.id)}`
            : 'Language model provider'
        }
        @click=${(event: Event) => openOverlay('provider', event)}
      >${providerLabel(provider.id)}
          ${
            provider.stale ? html`<s-icon name="warningTriangle" size="10"></s-icon>` : ''
          }</button>`;

@customElement('workspace-hud')
export class WorkspaceHud extends BaseComponent {
  static override styles = css`
    :host {
      position: absolute;
      bottom: calc(var(--composer-height, 0px) + var(--spacing-scale-4));
      left: 50%;
      transform: translateX(-50%);
      z-index: var(--zIndex-layers-panel);
    }
    .hud {
      display: flex;
      align-items: center;
      gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-1) var(--spacing-scale-2);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 999px;
      background: var(--colors-semantic-bg-overlay);
      backdrop-filter: blur(8px);
      box-shadow: var(--shadows-md, 0 2px 12px rgb(0 0 0 / 0.3));
    }
    .modes,
    .layers {
      display: flex;
      gap: 2px;
    }
    .layers {
      border-left: 1px solid var(--colors-semantic-border-subtle);
      padding-left: var(--spacing-scale-2);
    }
    button {
      border: none;
      border-radius: 999px;
      cursor: pointer;
      padding: var(--spacing-scale-1) var(--spacing-scale-3);
      background: transparent;
      color: var(--colors-semantic-text-secondary);
      font-family: var(--typography-fontFamilies-ui);
      font-size: var(--typography-scale-xs);
    }
    button:hover {
      background: var(--colors-semantic-bg-subtle);
      color: var(--colors-semantic-text-primary);
    }
    button[aria-pressed='true'] {
      background: var(--colors-semantic-accent-cyan);
      color: var(--colors-semantic-bg-base);
    }
    button.control-on[aria-pressed='true'] {
      background: var(--colors-semantic-accent-amber);
      color: var(--colors-semantic-bg-base);
    }
    button.stop-btn {
      background: var(--colors-semantic-accent-red);
      color: var(--colors-semantic-bg-base);
    }
    button.stop-btn:hover {
      background: var(--colors-semantic-accent-red);
      filter: brightness(1.2);
    }
    .chip {
      padding: 0 var(--spacing-scale-2);
      color: var(--colors-semantic-text-muted);
      font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-xs);
      border-left: 1px solid var(--colors-semantic-border-subtle);
    }
    .popover {
      position: absolute; bottom: calc(100% + var(--spacing-scale-2));
      background: var(--colors-semantic-bg-panel-solid);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-panel);
      box-shadow: var(--shadows-panel);
      overflow: hidden;
    }
    .stats {
      left: 50%;
      transform: translateX(-50%);
      width: min(340px, 92vw);
    }
    .stats header {
      display: flex;
      align-items: center;
      gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-1) var(--spacing-scale-2);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
    }
    .stats .title {
      flex: 1;
      font-family: var(--typography-fontFamilies-ui);
      font-size: var(--typography-scale-xs);
      font-weight: var(--typography-fontWeights-semibold);
      color: var(--colors-semantic-text-primary);
    }
    .ranges {
      display: flex;
      gap: 2px;
    }
    .ranges button {
      padding: 0 var(--spacing-scale-2);
      font-size: var(--typography-scale-xs);
    }
    .ranges button[aria-pressed='true'] {
      color: var(--colors-semantic-accent-primary);
    }
    .spark {
      height: 28px;
      padding: var(--spacing-scale-1) 0;
    }
    .snapshot {
      max-height: 132px;
      overflow: auto;
    }
    .panels {
      right: 0;
      display: flex;
      flex-direction: column;
      padding: var(--spacing-scale-1);
      min-width: 160px;
    }
    .panels button {
      text-align: left;
      border-radius: var(--borderRadius-scale-sm);
    }
  `;

  @state() private statsOpen = false;
  @state() private panelsOpen = false;
  @state() private range: TelemetryRange = '5m';
  @state() private metrics = new Set<string>(DEFAULT_TELEMETRY_METRICS);

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($activeRenderer);
    this.watch($controlMode);
    this.watch($graphLayer);
    this.watch($graphNodes);
    this.watch($lmProvider);
    this.watch($reasoningRunning);
    this.watch($telemetry);
  }

  override render() {
    const active = $activeRenderer.get();
    const activeRenderer = workspaceRenderer(active);
    const layer = $graphLayer.get();
    const provider = $lmProvider.get();
    const controlMode = $controlMode.get();
    const reasoningRunning = $reasoningRunning.get();
    const data = $telemetry.get();
    return html`
      ${this.statsOpen ? this.renderStats(data) : ''}
      ${this.panelsOpen ? this.renderPanels() : ''}
      <div class="hud" role="toolbar" aria-label="Workspace">
        <button
          data-action="toc"
          title="Table of contents"
          aria-label="Table of contents"
          @click=${(event: Event) => openOverlay('toc', event)}
        >
          <s-icon name="menu" size="14"></s-icon>
        </button>
        ${
          hasTemporalData()
            ? html`<button
                data-action="timeline"
                title="Timeline"
                aria-label="Timeline"
                @click=${(event: Event) => openOverlay('timeline', event)}
              >
                <s-icon name="history" size="14"></s-icon>
              </button>`
            : ''
        }
        <button
          data-action="telemetry"
          title="Telemetry"
          aria-label="Telemetry"
          aria-pressed=${this.statsOpen}
          @click=${() => this.toggleStats()}
        >
          <s-icon name="chart" size="14"></s-icon>
        </button>
        <button
          data-action="panels"
          title="Panels"
          aria-label="Panels"
          aria-pressed=${this.panelsOpen}
          @click=${() => this.togglePanels()}
        >
          <s-icon name="chevronDown" size="14"></s-icon>
        </button>
        <div class="modes">
          ${workspaceRenderers()
            .filter((renderer) => {
              const caps = renderer.capabilities();
              return !caps.requiredCapability || capabilityGate(caps.requiredCapability);
            })
            .map(
              (renderer) => html`
                <button
                  data-renderer=${renderer.id}
                  aria-pressed=${renderer.id === active}
                  @click=${() => $activeRenderer.set(renderer.id)}
                >${renderer.label}</button>
              `
            )}
        </div>
        ${
          activeRenderer && rendererHasControl(activeRenderer, 'layers')
            ? html`
                <div class="layers" role="group" aria-label="Graph layer">
                  ${GRAPH_LAYERS.map(
                    (id) => html`<button
                      data-layer=${id}
                      aria-pressed=${id === layer}
                      title=${`Show ${graphLayerDef(id).label}`}
                      @click=${() => setGraphLayer(id)}
                    >${graphLayerDef(id).label}</button>`
                  )}
                </div>
              `
            : ''
        }
        ${
          controlMode
            ? html`
                <button
                  data-action="control-mode"
                  title="Control mode: ON (click to disable)"
                  aria-label="Control mode"
                  aria-pressed=${true}
                  @click=${() => dispatchCommand('control.mode.toggle')}
                  class="control-on"
                >
                  <s-icon name="focus" size="14"></s-icon>
                </button>
                ${
                  reasoningRunning
                    ? html`<button
                        data-action="reasoning.abort"
                        title="Abort reasoning run"
                        aria-label="Abort reasoning run"
                        @click=${() => dispatchCommand('reasoning.abort')}
                        class="stop-btn"
                      >
                        <s-icon name="abort" size="14"></s-icon>
                      </button>`
                    : ''
                }
              `
            : html`<button
                data-action="control-mode"
                title="Control mode: OFF (click to enable)"
                aria-label="Control mode"
                aria-pressed=${false}
                @click=${() => dispatchCommand('control.mode.toggle')}
              >
                <s-icon name="focus" size="14"></s-icon>
              </button>`
        }
        <button
          data-action="settings"
          title="Settings"
          aria-label="Settings"
          @click=${(event: Event) => openOverlay('settings', event)}
        >
          <s-icon name="settingsGear" size="14"></s-icon>
        </button>
        <button
          data-action="palette"
          title="Command palette (⌘K)"
          aria-label="Command palette"
          @click=${(event: Event) =>
            dispatchCommand('overlay.palette', { anchor: event.currentTarget as HTMLElement })}
        >
          <kbd style="font-size:0.7rem;opacity:0.7">⌘K</kbd>
        </button>
        ${providerChip(provider)}
      </div>
    `;
  }

  private renderStats(data: ReturnType<typeof $telemetry.get>) {
    const seriesSpec: ViewSpec = {
      id: 'hud-telemetry',
      title: 'Telemetry',
      shapes: ['series'],
      source: {
        get: () => ({ kind: 'series', series: telemetrySeries(data, this.metrics, this.range) }),
      },
      states: { empty: { heading: 'No telemetry yet' } },
    };
    const snapshotSpec: ViewSpec = {
      id: 'hud-telemetry-snapshot',
      title: 'Latest',
      shapes: ['table'],
      source: { get: () => telemetrySnapshot(data, this.metrics) },
      states: { empty: { heading: 'No metrics yet' } },
    };
    return html`
      <div class="popover stats" role="region" aria-label="Telemetry">
        <header>
          <span class="title">Telemetry</span>
          <div class="ranges" role="group" aria-label="Range">
            ${TELEMETRY_RANGES.map(
              (r) => html`<button
                data-range=${r}
                aria-pressed=${this.range === r}
                @click=${() => this.setRange(r)}
              >${r}</button>`
            )}
          </div>
          <button
            data-action="telemetry-full"
            title="Open full telemetry"
              @click=${(event: Event) => openOverlay('telemetry', event)}
          >Full</button>
        </header>
        <div class="spark"><s-view .spec=${seriesSpec} budget="embedded" .chrome=${false}></s-view></div>
        <div class="snapshot"><s-view .spec=${snapshotSpec} budget="embedded" .chrome=${false}></s-view></div>
      </div>
    `;
  }

  private renderPanels() {
    const panels = activeCommands().filter((command) => command.id.startsWith('view.panel.'));
    return html`
      <div class="popover panels" role="menu" aria-label="Panels">
        ${panels.map(
          (command) => html`<button
            role="menuitem"
            data-panel=${command.id}
            @click=${() => {
              dispatchCommand(command.id);
              this.panelsOpen = false;
            }}
          >${command.title.replace(/^Toggle /, '')}</button>`
        )}
      </div>
    `;
  }

  private toggleStats() {
    this.statsOpen = !this.statsOpen;
    this.panelsOpen = false;
  }

  private togglePanels() {
    this.panelsOpen = !this.panelsOpen;
    this.statsOpen = false;
  }

  private setRange(range: TelemetryRange) {
    this.range = range;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'workspace-hud': WorkspaceHud;
  }
}
