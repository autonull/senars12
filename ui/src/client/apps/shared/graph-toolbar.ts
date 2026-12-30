/**
 * GraphToolbar — per-view controls for a single graph surface.
 *
 * When `view-id` is set, every control (zoom, layout, lens, layer, shape,
 * mode, filter, aspect) operates on that view's independent scope. Multiple
 * graph views can each have their own layout, lens, zoom, and layer without
 * stepping on each other. Without `view-id`, falls back to the global atoms.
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
import { $layoutScope, setActiveLayout } from '../../core/store';
import { getViewScope, type ViewScope } from '../../core/view-scope';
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

@customElement('graph-toolbar')
export class GraphToolbar extends BaseComponent {
  static override styles = css`
    :host {
      display: flex;
      gap: 6px 8px;
      /* Narrow panes wrap to a second row instead of clipping controls
         behind horizontal scroll (twin-graph panes are half-width). */
      flex-wrap: wrap;
      align-items: center;
      padding: 2px 0;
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
  /** When set, ALL controls operate on this view's independent scope. */
  @property({ type: String, attribute: 'view-id' }) viewId?: string;

  private scope?: ViewScope;
  @state() private activeLens = 'belief';
  @state() private activeLayer = 'both';
  @state() private activeShape: 'graph' | 'table' = 'graph';
  @state() private activeMode: '2d' | '3d' = '2d';
  @state() private activeFilter = 'all';
  @state() private activeAspect = 'content';
  @state() private zoom = 1;

  @state() private scopedLayout = 'breadthfirst';

  private get activeLayoutName(): string {
    return this.scope ? this.scopedLayout : layoutRegistry.getForScope($layoutScope.get());
  }

  protected override updated(): void {
    // `.value=` binds before <option>s exist on first render, leaving the
    // select on its first option; re-sync once options are in the DOM.
    const select = this.shadowRoot?.querySelector<HTMLSelectElement>('.layout-select');
    if (select && select.value !== this.activeLayoutName)
      select.value = this.activeLayoutName;
  }

  private get activeRenderer(): string {
    return this.activeMode === '3d' ? 'graph-3d' : 'graph-2d';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    if (this.viewId) {
      this.scope = getViewScope(this.viewId);
      this.#bindScoped();
    } else {
      this.#bindGlobal();
    }
  }

  #bindScoped(): void {
    const s = this.scope!;
    this.watchWith(s.viewport, (vp) => (this.zoom = vp.zoom));
    this.watchWith(s.lens, (v) => (this.activeLens = v));
    this.watchWith(s.layer, (v) => (this.activeLayer = v));
    this.watchWith(s.filter, (v) => (this.activeFilter = v ?? 'all'));
    this.watchWith(s.aspect, (v) => (this.activeAspect = v));
    this.watchWith(s.shape, (v) => (this.activeShape = v));
    this.watchWith(s.mode, (v) => (this.activeMode = v));
    this.watchWith(s.layout, (v) => {
      this.scopedLayout = v;
    });
    this.scopedLayout = s.layout.get();
    this.activeLens = s.lens.get();
    this.activeLayer = s.layer.get();
    this.activeFilter = s.filter.get() ?? 'all';
    this.activeAspect = s.aspect.get();
    this.activeShape = s.shape.get();
    this.activeMode = s.mode.get();
    this.zoom = s.viewport.get().zoom;
  }

  #bindGlobal(): void {
    this.watchWith($activeLens, (v) => (this.activeLens = v));
    this.watchWith($activeRenderer as any, (v) => (this.activeMode = v === 'graph-3d' ? '3d' : '2d'));
    this.watchWith($graphLayer, (v) => (this.activeLayer = v));
    this.watchWith($aspect, (v) => (this.activeAspect = v));
    this.watchWith($layoutScope as any, () => {});
    this.activeLens = $activeLens.get();
    this.activeLayer = $graphLayer.get();
    this.activeFilter = 'all';
    this.activeAspect = $aspect.get();
    this.activeShape = 'graph';
    this.activeMode = '2d';
    this.zoom = 1;
  }

  private handleLensChange = (e: CustomEvent): void => {
    if (this.scope) this.scope.lens.set(e.detail.value);
    else (globalThis as any).$activeLens?.set?.(e.detail.value);
  };

  private handleLayerChange = (e: CustomEvent): void => {
    if (this.scope) this.scope.layer.set(e.detail.value);
  };

  private handleShapeChange = (e: CustomEvent): void => {
    const shape = e.detail.value as 'graph' | 'table';
    if (this.scope) {
      this.scope.shape.set(shape);
    }
  };

  private handleModeChange = (e: CustomEvent): void => {
    const mode = e.detail.value as '2d' | '3d';
    if (this.scope) {
      this.scope.mode.set(mode);
    }
  };

  private handleFilterChange = (e: CustomEvent): void => {
    this.activeFilter = e.detail.value;
    if (this.scope) this.scope.filter.set(e.detail.value);
    this.dispatchEvent(
      new CustomEvent('filter-change', { detail: { value: e.detail.value }, bubbles: true })
    );
  };

  private handleAspectChange = (e: CustomEvent): void => {
    if (this.scope) {
      this.scope.aspect.set(e.detail.value);
    }
  };

  private handleLayoutChange = (e: CustomEvent): void => {
    const id = (e.target as HTMLSelectElement).value;
    if (this.scope) {
      // Scoped: only this view's scope changes (its viewport watches it);
      // emitting the global event would re-layout every other pane.
      this.scope.layout.set(id);
    } else {
      setActiveLayout(id);
      eventBus.emit('graph:layout', id);
    }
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

  private layoutOptions = () =>
    layoutRegistry.layoutsFor('concept').map((layout) => ({
      value: layout.id,
      label: layout.label,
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
      <select class="layout-select" @change=${this.handleLayoutChange} title="Graph layout" aria-label="Graph layout"
        .value=${this.activeLayoutName}>
        ${this.layoutOptions().map(
          (layout) => html`<option value=${layout.value}>${layout.label}</option>`
        )}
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
}
