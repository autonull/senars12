import { css, html, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { property, state } from 'lit/decorators.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import { $selectedNodeId, $viewSelection } from './store';
import { defineSurface, SurfaceComponent, type SurfaceState } from './surface';
import { viewAdapterFor } from './view-adapter';
import { datasetIsEmpty, projectDataset } from './view-projection';
import type { Budget, Shape, ViewSpec, ViewStateSpec } from './view-spec';
import {
  resetViewOptions,
  SHAPE_OPTION_CONTROLS,
  setViewOption,
  viewOptionsFor,
  type ViewOptionControl,
  type ViewOptionKey,
} from './view-options';
import '../components/primitives/empty-state';
import '../components/primitives/icon';

/**
 * `<s-view>` — the one host every dataset renders through. It resolves an adapter
 * by shape + budget, projects the dataset into that shape, and owns the shared
 * chrome (title, shape switcher, fullscreen) plus descriptor-driven empty/error
 * slots. A surface that needs many shapes embeds this instead of a renderer.
 */
export class ViewHost extends SurfaceComponent {
  static override styles = css`
    :host { display: block; min-height: 0; }
    .view { display: flex; flex-direction: column; height: 100%; min-height: 0; }
    .view.full { position: fixed; inset: 0; z-index: var(--zIndex-layers-modal); background: var(--colors-semantic-bg-base); }
    .chrome {
      display: flex; align-items: center; gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-1) var(--spacing-scale-3);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
      font-family: var(--typography-fontFamilies-ui); font-size: var(--typography-scale-xs);
    }
    .title { font-weight: var(--typography-fontWeights-semibold); color: var(--colors-semantic-text-primary); }
    .spacer { flex: 1; }
    .switcher { display: flex; gap: var(--spacing-scale-1); }
    .shape-btn {
      padding: 1px 6px; border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-scale-sm); background: transparent;
      color: var(--colors-semantic-text-secondary); cursor: pointer;
      font-family: inherit; font-size: inherit; text-transform: capitalize;
    }
    .shape-btn.active { border-color: var(--colors-semantic-accent-primary); color: var(--colors-semantic-accent-primary); }
    .chrome-btn {
      padding: 1px 6px; border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-scale-sm); background: transparent;
      color: var(--colors-semantic-text-secondary); cursor: pointer;
      font-family: inherit; font-size: inherit;
    }
    .view-settings { position: relative; }
    .view-settings > summary {
      display: inline-flex; align-items: center; justify-content: center;
      min-width: 24px; min-height: 24px; padding: 1px 4px;
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-scale-sm);
      color: var(--colors-semantic-text-secondary);
      cursor: pointer; list-style: none;
    }
    .view-settings > summary::-webkit-details-marker { display: none; }
    .view-settings > summary:hover,
    .view-settings > summary:focus-visible {
      color: var(--colors-semantic-text-primary);
      border-color: var(--colors-semantic-border-default);
      outline: none;
    }
    .settings-menu {
      position: absolute; right: 0; top: calc(100% + 4px); z-index: var(--zIndex-layers-panel);
      display: flex; flex-direction: column; gap: var(--spacing-scale-2);
      min-width: 170px; padding: var(--spacing-scale-2);
      border: 1px solid var(--colors-semantic-border-default);
      border-radius: var(--borderRadius-component-panel);
      background: var(--colors-semantic-bg-panel-solid);
      box-shadow: var(--shadows-panel);
    }
    .settings-row {
      display: flex; align-items: center; justify-content: space-between;
      gap: var(--spacing-scale-2); white-space: nowrap;
    }
    .settings-row select {
      background: var(--colors-semantic-bg-base);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-button);
      color: var(--colors-semantic-text-secondary);
      font: inherit; font-size: inherit; padding: 1px 4px;
    }
    .settings-actions {
      display: flex; gap: var(--spacing-scale-2); padding-top: var(--spacing-scale-1);
      border-top: 1px solid var(--colors-semantic-border-subtle);
    }
    .settings-actions button {
      flex: 1; padding: 2px 6px; border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-button); background: transparent;
      color: var(--colors-semantic-text-secondary); cursor: pointer;
      font: inherit; font-size: inherit;
    }
    .settings-actions button:hover { color: var(--colors-semantic-text-primary); }
    .body { flex: 1; min-height: 0; overflow: auto; }
    .adapter { display: block; height: 100%; }
    .slot { padding: var(--spacing-scale-3); color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs); }
  `;
  @property({ attribute: false }) spec?: ViewSpec;
  @property({ type: String }) budget: Budget = 'full';
  /** How many projections this one is nested inside (§Move 2.1) — threaded to an embedding adapter. */
  @property({ type: Number }) depth = 0;
  /** `false` drops the chrome — for a view embedded in a surface that owns its own header. */
  @property({ attribute: false }) chrome = true;
  @state() private shape?: Shape;
  @state() private fullscreen = false;
  private sourceUnsub: (() => void) | null = null;

  protected override surfaceState(): SurfaceState {
    const spec = this.spec;
    if (!spec) return 'empty';
    if (spec.source.loading?.()) return 'loading';
    if (!viewAdapterFor(this.activeShape(), this.budget)) return 'error';
    if (this.activeShape() !== 'graph' && datasetIsEmpty(spec.source.get())) return 'empty';
    return 'ready';
  }

  protected override renderLoading(): TemplateResult {
    return this.renderState(this.spec?.states?.loading, 'Loading…', 'status');
  }

  protected override renderEmpty(): TemplateResult {
    const title = this.spec?.title ?? 'this view';
    return this.renderState(
      this.spec?.states?.empty,
      `No content for ${title} yet — add or run something to populate this view.`,
      'status'
    );
  }

  protected override renderError(): TemplateResult {
    return this.renderState(this.spec?.states?.error, 'No view adapter for this shape', 'alert');
  }

  /** One non-ready slot: the spec's `<s-empty-state>` when named, else the host's generic text. */
  private renderState(
    template: ViewStateSpec | undefined,
    fallback: string,
    role: 'status' | 'alert'
  ): TemplateResult {
    return html`<div class="slot" role=${role}>${
      template
        ? html`<s-empty-state
              icon=${template.icon ?? ''}
              heading=${template.heading}
              description=${template.description ?? ''}
            ></s-empty-state>`
        : fallback
    }</div>`;
  }

  protected override renderBody(): TemplateResult {
    const spec = this.spec;
    const shape = this.activeShape();
    const adapter = viewAdapterFor(shape, this.budget);
    if (!spec || !adapter) return html``;
    const data = projectDataset(spec.source.get(), shape);
    const tag = unsafeStatic(adapter.tag);
    return html`
      <div class="view ${this.fullscreen ? 'full' : ''}">
        ${
          this.chrome
            ? html`<header class="chrome">
            <span class="title">${spec.title}</span>
            ${this.renderSwitcher()}
            <span class="spacer"></span>
            ${this.renderSettings(shape)}
            <button class="chrome-btn" @click=${() => (this.fullscreen = !this.fullscreen)}>
              ${this.fullscreen ? 'Exit' : 'Full'}
            </button>
          </header>`
            : nothing
        }
        <div class="body" @view-select=${this.handleSelect}>
          ${staticHtml`<${tag} class="adapter" .data=${data}
            .selection=${$viewSelection.get()} .budget=${this.budget}
            .options=${viewOptionsFor(shape)} .embedDepth=${this.depth}></${tag}>`}
        </div>
      </div>
    `;
  }

  private renderSettings(shape: Shape) {
    const adapter = viewAdapterFor(shape, this.budget);
    const controls = (SHAPE_OPTION_CONTROLS[shape] ?? []).filter(
      (control) => !adapter?.optionKeys || adapter.optionKeys.includes(control.key)
    );
    if (controls.length === 0) return nothing;
    const options = viewOptionsFor(shape);
    return html`<details class="view-settings">
      <summary aria-label="View settings" title="View settings">
        <s-icon name="settings" size="14"></s-icon>
      </summary>
      <div class="settings-menu" role="group" aria-label="View settings">
        ${controls.map((control) => this.renderControl(control, options))}
        <div class="settings-actions">
          <button type="button" data-action="reset-view-options"
            @click=${() => this.resetOptions(shape)}>Reset ${shape}</button>
          <button type="button" data-action="reset-all-view-options"
            @click=${() => this.resetOptions()}>Reset all</button>
        </div>
      </div>
    </details>`;
  }

  private renderControl(control: ViewOptionControl, options: ReturnType<typeof viewOptionsFor>) {
    const value = options[control.key];
    return html`<label class="settings-row">
      <span>${control.label}</span>
      ${
        control.kind === 'toggle'
          ? html`<input type="checkbox" .checked=${Boolean(value)}
              @change=${(event: Event) =>
                this.setOption(control.key, (event.target as HTMLInputElement).checked)} />`
          : html`<select .value=${String(value)}
              @change=${(event: Event) =>
                this.setOption(control.key, (event.target as HTMLSelectElement).value)}>
              ${control.options.map(
                (option) =>
                  html`<option value=${option.value} ?selected=${String(value) === option.value}>
                    ${option.label}
                  </option>`
              )}
            </select>`
      }
    </label>`;
  }

  private setOption(key: ViewOptionKey, value: string | boolean): void {
    setViewOption(this.activeShape(), key, value as never);
    this.requestUpdate();
  }

  private resetOptions(shape?: Shape): void {
    resetViewOptions(shape);
    this.requestUpdate();
  }

  protected override surfaceApi() {
    return {
      shapes: () => this.spec?.shapes ?? [],
      shape: () => this.activeShape(),
      setShape: (shape: Shape) => this.setShape(shape),
    };
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (changed.has('spec')) this.resubscribe();
  }

  override disconnectedCallback(): void {
    this.sourceUnsub?.();
    this.sourceUnsub = null;
    super.disconnectedCallback();
  }

  private activeShape(): Shape {
    return this.shape ?? this.spec?.shape ?? this.spec?.shapes[0] ?? 'series';
  }

  private setShape(shape: Shape): void {
    this.shape = shape;
  }

  private renderSwitcher() {
    const spec = this.spec;
    if (!spec) return nothing;
    const shapes = spec.shapes.filter((shape) => viewAdapterFor(shape, this.budget));
    if (shapes.length < 2) return nothing;
    return html`<span class="switcher" role="tablist">
      ${shapes.map(
        (shape) => html`<button
          role="tab"
          aria-selected=${shape === this.activeShape()}
          class="shape-btn ${shape === this.activeShape() ? 'active' : ''}"
          @click=${() => this.setShape(shape)}>${shape}</button>`
      )}
    </span>`;
  }

  private handleSelect = (event: Event): void => {
    const detail = (event as CustomEvent<{ id?: string }>).detail;
    if (detail?.id) $selectedNodeId.set(detail.id);
  };

  private resubscribe(): void {
    this.sourceUnsub?.();
    this.sourceUnsub = null;
    const source = this.spec?.source;
    if (source?.subscribe) {
      this.sourceUnsub = source.subscribe(() => this.requestUpdate());
    }
  }
}

defineSurface({ id: 'view', title: 'View', group: 'Views', placement: 'viewport' }, ViewHost);

declare global {
  interface HTMLElementTagNameMap {
    's-view': ViewHost;
  }
}
