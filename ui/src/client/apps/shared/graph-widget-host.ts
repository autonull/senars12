/**
 * GraphWidgetHost — renders registered Graph widgets for one view scope.
 * The graph toolbar and its overflow/settings popover mount this host instead
 * of hardcoding a control matrix (TODO36 §5.4).
 */
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import { BaseComponent } from '../../core/base-component';
import {
  graphWidgetsFor,
  graphWidgetValue,
  setGraphWidgetValue,
  type GraphWidgetDescriptor,
  type GraphWidgetSlot,
} from '../../core/graph-widgets';
import { getGlobalViewScope, getViewScope, type ViewScope } from '../../core/view-scope';

@customElement('graph-widget-host')
export class GraphWidgetHost extends BaseComponent {
  static override styles = css`
    :host { display: contents; }
    .widget {
      display: inline-flex; align-items: center; gap: var(--spacing-scale-1);
      min-width: 0;
    }
    .widget-label {
      font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-muted);
      white-space: nowrap;
    }
    select.widget-select {
      background: var(--colors-semantic-bg-base);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-button);
      color: var(--colors-semantic-text-secondary);
      font-size: var(--typography-scale-xs);
      font-family: var(--typography-fontFamilies-data);
      padding: 2px 6px;
      min-height: 28px;
      outline: none;
      cursor: pointer;
      max-width: 180px;
    }
    select.widget-select:focus-visible { outline: 2px solid var(--colors-semantic-focus-ring); outline-offset: 1px; }
    label.widget-toggle {
      display: inline-flex; align-items: center; gap: var(--spacing-scale-1);
      font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-secondary);
      cursor: pointer; min-height: 28px; white-space: nowrap;
    }
  `;

  @property({ type: String, attribute: 'view-id' }) viewId?: string;
  @property({ type: String, attribute: 'widget-slot' }) widgetSlot: GraphWidgetSlot =
    'toolbar-primary';

  private get scope(): ViewScope {
    return this.viewId ? getViewScope(this.viewId) : getGlobalViewScope();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const s = this.scope;
    const sources = [s.source, s.visualization, s.layout, s.modifiers, s.encoding, s.lens, s.layer, s.shape, s.mode, s.filter, s.aspect];
    for (const source of sources) this.watch(source as any);
  }

  private renderWidget(widget: GraphWidgetDescriptor, scope: ViewScope): TemplateResult {
    const scoped = Boolean(this.viewId);
    const value = graphWidgetValue(widget, scope, scoped);
    if (widget.kind === 'toggle') {
      return html`<label class="widget-toggle" title=${widget.description ?? widget.label}>
        <input type="checkbox" data-widget=${widget.id} .checked=${Boolean(value)}
          @change=${(e: Event) =>
            setGraphWidgetValue(widget, scope, (e.target as HTMLInputElement).checked, scoped)} />
        <span>${widget.label}</span>
      </label>`;
    }
    const options =
      widget.options?.({
        scope,
        source: scope.source.get(),
        visualization: scope.visualization.get(),
        scoped,
      }) ?? [];
    return html`<span class="widget" data-widget=${widget.id}>
      ${this.widgetSlot === 'toolbar-primary' && widget.id !== 'layout'
        ? ''
        : html`<span class="widget-label">${widget.label}</span>`}
      <select
        class=${widget.className ? `widget-select ${widget.className}` : 'widget-select'}
        aria-label=${widget.label}
        title=${widget.description ?? widget.label}
        .value=${String(value ?? '')}
        @change=${(e: Event) =>
          setGraphWidgetValue(widget, scope, (e.target as HTMLSelectElement).value, scoped)}
      >
        ${options.map(
          (option) =>
            html`<option value=${option.value} ?selected=${String(value) === option.value}>
              ${option.label ?? option.value}
            </option>`
        )}
      </select>
    </span>`;
  }

  protected override render(): TemplateResult {
    const scope = this.scope;
    const scoped = Boolean(this.viewId);
    const widgets = graphWidgetsFor(this.widgetSlot, scope, scoped);
    if (widgets.length === 0) return html`${nothing}`;
    return html`${widgets.map((widget) => this.renderWidget(widget, scope))}`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'graph-widget-host': GraphWidgetHost;
  }
}
