/**
 * GraphToolbar — composite toolbar for lens/layer/filter/mode/aspect controls.
 *
 * Used by apps that need standard graph controls.
 */
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';
import { FILTER_FACETS } from '../../core/filter-facets';
import { GRAPH_LAYER_FACETS } from '../../core/graph-layer-defs';
import { ASPECT_ICONS, ASPECT_LABELS, ASPECTS } from '../../framework/coordinates';
import {
  $activeLens,
  $activeRenderer,
  $aspect,
  $graphLayer,
  eventBus,
  setActiveRenderer,
  setAspect,
} from '../../kernel/index';
import { $layoutScope, $viewport, setActiveLayout } from '../../core/store';
import { getViewportScope, type ViewportScope } from '../../core/viewport-scope';
import { LENS_FACETS } from '../../utils/lens-catalog';
import { layoutRegistry } from '../../utils/layout-registry';
import './toolbar-select';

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

/** Scope key — when set, the toolbar controls a specific graph view's
 *  independent viewport/lens/filter state instead of the global atoms. */
export interface GraphToolbarScope {
  viewId?: string;
}

@customElement('graph-toolbar')
export class GraphToolbar extends BaseComponent {
  static override styles = css`
    :host {
      display: flex;
      gap: 8px;
      flex-wrap: nowrap;
      overflow-x: auto;
      align-items: center;
      scrollbar-width: thin;
    }
    .toolbar-group {
      display: flex;
      flex: 0 0 auto;
      gap: 4px;
      padding: 0 8px;
      border-left: 1px solid var(--colors-semantic-border-subtle);
    }
    .divider {
      width: 1px;
      height: 18px;
      background: var(--colors-semantic-border-subtle);
      margin: 0 var(--spacing-scale-1);
    }
    .zoom-group {
      display: flex;
      align-items: center;
      gap: 2px;
    }
    .zoom-pct {
      min-width: 32px;
      text-align: center;
      color: var(--colors-semantic-text-muted);
      font-variant-numeric: tabular-nums;
      font-size: var(--typography-scale-xs);
      font-family: var(--typography-fontFamilies-data);
    }
    .layout-select {
      background: var(--colors-semantic-bg-base);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-button);
      color: var(--colors-semantic-text-secondary);
      font-size: var(--typography-scale-xs);
      font-family: var(--typography-fontFamilies-data);
      padding: 2px 6px;
      outline: none;
      cursor: pointer;
      min-height: 28px;
    }
    .toolbar-btn {
      display: flex;
      align-items: center;
      justify-content: center;
      background: none;
      border: 1px solid transparent;
      border-radius: var(--borderRadius-component-button);
      color: var(--colors-semantic-text-muted);
      font-size: var(--typography-scale-xs);
      font-family: var(--typography-fontFamilies-data);
      padding: var(--spacing-scale-1) var(--spacing-scale-2);
      min-height: 28px;
      min-width: 28px;
      cursor: pointer;
    }
    .toolbar-btn.icon {
      padding: var(--spacing-scale-1);
      min-width: 28px;
    }
    .toolbar-btn:hover {
      color: var(--colors-semantic-text-primary);
      border-color: var(--colors-semantic-border-default);
      background: var(--colors-semantic-bg-panel);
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
  /** When set, controls a specific graph view's scoped state. */
  @property({ type: String }) viewId?: string;

  private scope?: ViewportScope;
  @state() private activeLens = 'belief';
  @state() private activeLayer = 'both';
  @state() private activeRenderer = 'graph-2d';
  @state() private activeFilter = 'all';
  @state() private activeAspect = 'content';
  @state() private zoom = 1;

  private get activeLayoutName(): string {
    return layoutRegistry.getForScope($layoutScope.get());
  }

  private get activeShape(): 'graph' | 'table' {
    return this.activeRenderer === 'notebook' ? 'table' : 'graph';
  }

  private get activeMode(): '2d' | '3d' {
    return this.activeRenderer === 'graph-3d' ? '3d' : '2d';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#resolveScope();
    if (this.scope) {
      this.#bindScoped();
    } else {
      this.#bindGlobal();
    }
  }

  #resolveScope(): void {
    if (this.viewId) {
      this.scope = getViewportScope(this.viewId);
    }
  }

  #bindScoped(): void {
    const s = this.scope!;
    this.watchWith(s.viewport, (vp) => (this.zoom = vp.zoom));
    this.watchWith(s.lens, (v) => (this.activeLens = v));
    this.watchWith(s.layer, (v) => (this.activeLayer = v));
    this.watchWith(s.filter, (v) => (this.activeFilter = v ?? 'all'));
    this.activeLens = s.lens.get();
    this.activeLayer = s.layer.get();
    this.activeFilter = s.filter.get() ?? 'all';
    this.zoom = s.viewport.get().zoom;
    this.activeRenderer = $activeRenderer.get();
    this.activeAspect = $aspect.get();
  }

  #bindGlobal(): void {
    this.watchWith($activeLens, (v) => (this.activeLens = v));
    this.watchWith($activeRenderer, (v) => (this.activeRenderer = v));
    this.watchWith($graphLayer, (v) => (this.activeLayer = v));
    this.watchWith($aspect, (v) => (this.activeAspect = v));
    this.watchWith($viewport, (vp) => (this.zoom = vp.zoom));
    this.activeLens = $activeLens.get();
    this.activeRenderer = $activeRenderer.get();
    this.activeLayer = $graphLayer.get();
    this.activeAspect = $aspect.get();
    this.zoom = $viewport.get().zoom;
  }

  private handleLensChange = (e: CustomEvent): void => {
    if (this.scope) this.scope.lens.set(e.detail.value);
    else $activeLens.set(e.detail.value);
  };

  private handleLayerChange = (e: CustomEvent): void => {
    if (this.scope) this.scope.layer.set(e.detail.value);
    else $graphLayer.set(e.detail.value);
  };

  private handleShapeChange = (e: CustomEvent): void => {
    const shape = e.detail.value as 'graph' | 'table';
    const renderer = shape === 'table' ? 'notebook' : 'graph-2d';
    setActiveRenderer(renderer);
  };

  private handleModeChange = (e: CustomEvent): void => {
    const mode = e.detail.value as '2d' | '3d';
    const renderer = mode === '3d' ? 'graph-3d' : 'graph-2d';
    setActiveRenderer(renderer);
  };

  private handleFilterChange = (e: CustomEvent): void => {
    this.activeFilter = e.detail.value;
    if (this.scope) this.scope.filter.set(e.detail.value);
    this.dispatchEvent(
      new CustomEvent('filter-change', { detail: { value: e.detail.value }, bubbles: true })
    );
  };

  private handleAspectChange = (e: CustomEvent): void => {
    setAspect(e.detail.value);
  };

  private lensOptions = LENS_FACETS.ids.map((id) => {
    const facet = LENS_FACETS.get(id);
    return { value: id, label: facet!.label };
  });

  private layerOptions = GRAPH_LAYER_FACETS.ids.map((id) => {
    const facet = GRAPH_LAYER_FACETS.get(id);
    return { value: id, label: facet!.label };
  });

  private shapeOptions = [
    { value: 'graph', label: 'Graph' },
    { value: 'table', label: 'Table' },
  ];

  private modeOptions = [
    { value: '2d', label: '2D' },
    { value: '3d', label: '3D' },
  ];

  private filterOptions = FILTER_FACETS.ids.map((id) => {
    const facet = FILTER_FACETS.get(id);
    return { value: id, label: facet!.label };
  });

  private aspectOptions = ASPECTS.map((aspect) => ({
    value: aspect,
    label: ASPECT_LABELS[aspect],
  }));

  protected override render(): TemplateResult {
    return html`
      <div class="zoom-group">
        <button class="toolbar-btn icon" @click=${this.zoomOut} title="Zoom out" aria-label="Zoom out">−</button>
        <span class="zoom-pct">${Math.round(this.zoom * 100)}%</span>
        <button class="toolbar-btn icon" @click=${this.zoomIn} title="Zoom in" aria-label="Zoom in">+</button>
        <button class="toolbar-btn" @click=${this.fitGraph} title="Fit graph to viewport">Fit</button>
      </div>
      <div class="divider"></div>
      <select class="layout-select" @change=${this.selectLayout} title="Graph layout" aria-label="Graph layout"
        .value=${this.activeLayoutName}>
        <optgroup label="Concept">
          ${layoutRegistry.layoutsFor('concept').map(
            (layout) => html`<option value=${layout.id}>${layout.label}</option>`
          )}
        </optgroup>
        <optgroup label="Conversation">
          ${layoutRegistry.layoutsFor('conversation').map(
            (layout) => html`<option value=${layout.id}>${layout.label}</option>`
          )}
        </optgroup>
      </select>
      <div class="divider"></div>
      ${
        this.showLens
          ? html`
        <div class="toolbar-group">
          <toolbar-select
            .selectLabel=${'Lens'}
            .selectedValue=${this.activeLens}
            .options=${this.lensOptions}
            .selectAriaLabel=${'Graph lens'}
            @change=${this.handleLensChange}
          ></toolbar-select>
        </div>
      `
          : nothing
      }
      ${
        this.showLayer
          ? html`
        <div class="toolbar-group">
          <toolbar-select
            .selectLabel=${'Layer'}
            .selectedValue=${this.activeLayer}
            .options=${this.layerOptions}
            .selectAriaLabel=${'Graph layer'}
            @change=${this.handleLayerChange}
          ></toolbar-select>
        </div>
      `
          : nothing
      }
      ${
        this.showShape
          ? html`
        <div class="toolbar-group">
          <toolbar-select
            .selectLabel=${'Shape'}
            .selectedValue=${this.activeShape}
            .options=${this.shapeOptions}
            .selectAriaLabel=${'Graph shape'}
            @change=${this.handleShapeChange}
          ></toolbar-select>
        </div>
      `
          : nothing
      }
      ${
        this.showMode
          ? html`
        <div class="toolbar-group">
          <toolbar-select
            .selectLabel=${'Mode'}
            .selectedValue=${this.activeMode}
            .options=${this.modeOptions}
            .selectAriaLabel=${'Graph mode'}
            @change=${this.handleModeChange}
          ></toolbar-select>
        </div>
      `
          : nothing
      }
      ${
        this.showAspect
          ? html`
        <div class="toolbar-group">
          <toolbar-select
            .selectLabel=${'Aspect'}
            .selectedValue=${this.activeAspect}
            .options=${this.aspectOptions}
            .selectAriaLabel=${'Focus aspect'}
            @change=${this.handleAspectChange}
          ></toolbar-select>
        </div>
      `
          : nothing
      }
      ${
        this.showFilter
          ? html`
        <div class="toolbar-group">
          <toolbar-select
            .selectLabel=${'Filter'}
            .selectedValue=${this.activeFilter}
            .options=${this.filterOptions}
            .selectAriaLabel=${'Graph filter'}
            @change=${this.handleFilterChange}
          ></toolbar-select>
        </div>
      `
          : nothing
      }
    `;
  }

  private zoomIn = (): void => {
    if (this.scope) {
      const vp = this.scope.viewport.get();
      this.scope.viewport.set({ ...vp, zoom: Math.min(vp.zoom * 1.5, 4) });
    } else {
      eventBus.emit('graph:zoom-in');
    }
  };

  private zoomOut = (): void => {
    if (this.scope) {
      const vp = this.scope.viewport.get();
      this.scope.viewport.set({ ...vp, zoom: Math.max(vp.zoom / 1.5, 0.1) });
    } else {
      eventBus.emit('graph:zoom-out');
    }
  };

  private fitGraph = (): void => {
    if (this.scope) {
      this.scope.viewport.set({ x: 0, y: 0, zoom: 1 });
    } else {
      eventBus.emit('graph:fit');
    }
  };

  private selectLayout = (e: Event): void => {
    const id = (e.target as HTMLSelectElement).value;
    setActiveLayout(id);
    eventBus.emit('graph:layout', id);
  };
}
