/**
 * GraphToolbar — per-view chrome for one graph surface (TODO36 §5.4).
 *
 * Primary controls are registered widgets (source · visualization · layout)
 * plus zoom/fit. Modifiers and encodings live behind the settings overflow so
 * the default stays quiet; every control writes only the view scope.
 */
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';
import { eventBus } from '../../kernel/index';
import { getGlobalViewScope, getViewScope, type ViewScope } from '../../core/view-scope';
import { getViewportInstance } from '../../spacegraph/active-viewport';
import '../../components/primitives/icon';
import './graph-widget-host';

export interface GraphToolbarConfig {
  showLens?: boolean;
  showLayer?: boolean;
  showShape?: boolean;
  showMode?: boolean;
  showFilter?: boolean;
  showAspect?: boolean;
  defaultLens?: string;
  defaultLayer?: string;
}

@customElement('graph-toolbar')
export class GraphToolbar extends BaseComponent {
  static override styles = css`
    :host {
      display: flex;
      gap: 6px 8px;
      flex-wrap: nowrap;
      align-items: center;
      min-width: 0;
      padding: 2px 0;
      position: relative;
    }
    .overflow { position: relative; display: inline-flex; margin-left: auto; }
    .overflow > summary {
      display: flex; align-items: center; justify-content: center;
      min-width: 28px; min-height: 28px; padding: var(--spacing-scale-1) var(--spacing-scale-2);
      border: 1px solid transparent; border-radius: var(--borderRadius-component-button);
      color: var(--colors-semantic-text-muted); cursor: pointer; list-style: none;
      font-size: var(--typography-scale-xs); line-height: 1;
    }
    .overflow > summary::-webkit-details-marker { display: none; }
    .overflow > summary:hover { color: var(--colors-semantic-text-primary); border-color: var(--colors-semantic-border-default); background: var(--colors-semantic-bg-panel); }
    .overflow > summary:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: 1px; }
    .overflow-menu {
      position: absolute; right: 0; top: calc(100% + 4px); z-index: var(--zIndex-layers-panel);
      display: flex; flex-direction: column; align-items: stretch; gap: 4px; min-width: 220px;
      padding: var(--spacing-scale-2);
      background: var(--colors-semantic-bg-panel-solid);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-panel);
      box-shadow: var(--shadows-panel);
    }
    .overflow-menu graph-widget-host { display: flex; flex-direction: column; gap: 4px; }
    .divider { width: 1px; height: 18px; background: var(--colors-semantic-border-subtle); margin: 0 var(--spacing-scale-1); }
    .zoom-group { display: flex; align-items: center; gap: 2px; }
    .zoom-pct {
      min-width: 32px; text-align: center; color: var(--colors-semantic-text-muted);
      font-variant-numeric: tabular-nums; font-size: var(--typography-scale-xs);
      font-family: var(--typography-fontFamilies-data);
    }
    .toolbar-btn {
      display: flex; align-items: center; justify-content: center;
      background: none; border: 1px solid transparent; border-radius: var(--borderRadius-component-button);
      color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs);
      font-family: var(--typography-fontFamilies-data); padding: var(--spacing-scale-1) var(--spacing-scale-2);
      min-height: 28px; min-width: 28px; cursor: pointer;
    }
    .toolbar-btn.icon { padding: var(--spacing-scale-1); min-width: 28px; }
    .toolbar-btn:hover { color: var(--colors-semantic-text-primary); border-color: var(--colors-semantic-border-default); background: var(--colors-semantic-bg-panel); }
    .toolbar-btn:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: 1px; }
    @media (max-width: 520px) {
      :host { flex-wrap: wrap; row-gap: 2px; }
      .toolbar-btn, .overflow > summary { min-width: 36px; min-height: 36px; }
      .zoom-pct { min-width: 36px; font-size: var(--typography-scale-sm); }
    }
  `;

  @property({ type: Boolean }) showLens = true;
  @property({ type: Boolean }) showLayer = true;
  @property({ type: Boolean }) showShape = true;
  @property({ type: Boolean }) showMode = true;
  @property({ type: Boolean }) showFilter = true;
  @property({ type: Boolean }) showAspect = true;
  @property({ type: String }) defaultLens = 'belief';
  @property({ type: String }) defaultLayer = 'both';
  @property({ type: String, attribute: 'view-id' }) viewId?: string;

  private get scope(): ViewScope {
    return this.viewId ? getViewScope(this.viewId) : getGlobalViewScope();
  }

  /** Live scoped read-outs used by behavior tests and chrome helpers. */
  get zoom(): number {
    return this.scope.viewport.get().zoom;
  }

  get activeLens(): string {
    return this.scope.lens.get();
  }

  get activeLayoutName(): string {
    return this.scope.layout.get();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.watchWith(this.scope.viewport, () => this.requestUpdate());
  }

  private viewportInstance() {
    return this.viewId ? getViewportInstance(this.viewId) : undefined;
  }

  private zoomIn = (): void => {
    const viewport = this.viewportInstance();
    if (viewport) viewport.commandZoomIn();
    else {
      const scope = this.scope;
      const vp = scope.viewport.get();
      scope.viewport.set({ ...vp, zoom: Math.min(vp.zoom * 1.5, 4) });
    }
    if (!this.viewId) eventBus.emit('graph:zoom-in');
  };

  private zoomOut = (): void => {
    const viewport = this.viewportInstance();
    if (viewport) viewport.commandZoomOut();
    else {
      const scope = this.scope;
      const vp = scope.viewport.get();
      scope.viewport.set({ ...vp, zoom: Math.max(vp.zoom / 1.5, 0.1) });
    }
    if (!this.viewId) eventBus.emit('graph:zoom-out');
  };

  private fitGraph = (): void => {
    const viewport = this.viewportInstance();
    if (viewport) viewport.commandFit();
    else this.scope.viewport.set({ x: 0, y: 0, zoom: 1 });
    if (!this.viewId) eventBus.emit('graph:fit');
  };

  private toggleLegend = (): void => {
    eventBus.emit('graph:legend-toggle');
  };

  protected override render(): TemplateResult {
    const zoom = this.scope.viewport.get().zoom;
    return html`
      <div class="zoom-group">
        <button class="toolbar-btn icon" @click=${this.zoomOut} title="Zoom out" aria-label="Zoom out">−</button>
        <span class="zoom-pct">${Math.round(zoom * 100)}%</span>
        <button class="toolbar-btn icon" @click=${this.zoomIn} title="Zoom in" aria-label="Zoom in">+</button>
        <button class="toolbar-btn" @click=${this.fitGraph} title="Fit graph to viewport">Fit</button>
        <button
          class="toolbar-btn"
          @click=${this.toggleLegend}
          title="Show the encoding legend"
          aria-label="Toggle graph legend"
        >Legend</button>
      </div>
      <div class="divider"></div>
      <graph-widget-host
        .viewId=${this.viewId}
        widget-slot="toolbar-primary"
      ></graph-widget-host>
      <details class="overflow">
        <summary aria-label="Graph settings" title="Modifiers and encodings"><s-icon name="settings" size="14"></s-icon></summary>
        <div class="overflow-menu" role="group" aria-label="Graph settings">
          <graph-widget-host
            .viewId=${this.viewId}
            widget-slot="settings"
          ></graph-widget-host>
        </div>
      </details>
      ${nothing}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'graph-toolbar': GraphToolbar;
  }
}
