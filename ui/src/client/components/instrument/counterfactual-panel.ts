/**
 * Counterfactual ablation sandbox — read-only "what if this source/modifier were
 * absent?" over the existing graph source/modifier pipeline. It never mutates
 * engine truth; the live view is untouched and the diff is a proposal preview.
 */
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { diffGraphSpecs, type GraphCounterfactualDiff } from '../../core/counterfactual';
import { listGraphSources } from '../../core/graph-source';
import {
  $cognitiveEvents,
  $graphEdges,
  $graphNodes,
  $knowledgeClaims,
  $workspaceGraph,
} from '../../core/store';
import { getViewScope, getGlobalViewScope, type ViewScope } from '../../core/view-scope';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import { buildGraphViewSpec } from '../../spacegraph/graph-view-model';

const formatValue = (value: number | boolean | undefined): string =>
  typeof value === 'number' ? value.toFixed(2) : String(value ?? '—');

@customElement('s-counterfactual-panel')
export class SCounterfactualPanel extends SurfaceComponent {
  static override styles = css`
    :host { display: block; font-family: var(--typography-fontFamilies-data); font-size: var(--typography-scale-sm); }
    .panel { display: flex; flex-direction: column; gap: var(--spacing-scale-2); padding: var(--spacing-scale-3); }
    .controls { display: flex; flex-wrap: wrap; align-items: center; gap: var(--spacing-scale-2); }
    label { display: inline-flex; align-items: center; gap: var(--spacing-scale-1); color: var(--colors-semantic-text-secondary); font-size: var(--typography-scale-xs); }
    select {
      background: var(--colors-semantic-bg-base); color: var(--colors-semantic-text-primary);
      border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-input);
      font: inherit; font-size: var(--typography-scale-xs); padding: 2px 4px;
    }
    button {
      border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-button);
      background: var(--colors-semantic-bg-base); color: var(--colors-semantic-text-secondary);
      font: inherit; font-size: var(--typography-scale-xs); padding: 2px 8px; cursor: pointer;
    }
    button:hover { color: var(--colors-semantic-text-primary); border-color: var(--colors-semantic-border-default); }
    .summary { display: flex; flex-wrap: wrap; gap: var(--spacing-scale-3); color: var(--colors-semantic-text-secondary); font-size: var(--typography-scale-xs); }
    .summary strong { color: var(--colors-semantic-text-primary); font-weight: var(--typography-fontWeights-semibold); }
    .change {
      display: flex; flex-wrap: wrap; gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-1) 0; border-bottom: 1px solid var(--colors-semantic-border-subtle);
      font-size: var(--typography-scale-xs);
    }
    .removed { color: var(--colors-primitive-error); }
    .added { color: var(--colors-semantic-status-connected); }
    .muted { color: var(--colors-semantic-text-muted); }
  `;

  @property({ type: String, attribute: 'view-id' }) viewId?: string;
  @state() private ablatedSource: string | null = null;

  private get scope(): ViewScope {
    return this.viewId ? getViewScope(this.viewId) : getGlobalViewScope();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const scope = this.scope;
    for (const source of [
      scope.source,
      scope.lens,
      scope.layer,
      scope.filter,
      scope.modifiers,
      scope.encoding,
      scope.visualization,
    ]) {
      this.watch(source as never);
    }
    for (const source of [
      $graphNodes,
      $graphEdges,
      $workspaceGraph,
      $knowledgeClaims,
      $cognitiveEvents,
    ]) {
      this.watch(source);
    }
  }

  protected override renderBody(): TemplateResult {
    const baseline = buildGraphViewSpec('2d', 'counterfactual', this.scope);
    const variant = this.ablatedSource
      ? buildGraphViewSpec('2d', 'counterfactual', this.scope, { ablateSource: this.ablatedSource })
      : baseline;
    const diff: GraphCounterfactualDiff = diffGraphSpecs(baseline, variant);
    const sources = listGraphSources();
    return html`
      <div class="panel" data-action="counterfactual-panel">
        <div class="controls">
          <label for="counterfactual-source">Ablate source</label>
          <select id="counterfactual-source" @change=${(event: Event) => {
            const value = (event.target as HTMLSelectElement).value;
            this.ablatedSource = value || null;
          }}>
            <option value="">None (live)</option>
            ${sources.map(
              (source) => html`<option value=${source.id} ?selected=${this.ablatedSource === source.id}>
                ${source.label}
              </option>`
            )}
          </select>
          <button type="button" data-action="counterfactual-clear" @click=${() => (this.ablatedSource = null)}>
            Clear
          </button>
        </div>
        <div class="summary" data-action="counterfactual-summary">
          <span>Nodes <strong>${diff.baseline.nodes} → ${diff.variant.nodes}</strong></span>
          <span>Edges <strong>${diff.baseline.edges} → ${diff.variant.edges}</strong></span>
          <span>Contradictions <strong>${diff.baseline.contradictions} → ${diff.variant.contradictions}</strong></span>
          <span>Derivations <strong>${diff.baseline.derivations} → ${diff.variant.derivations}</strong></span>
        </div>
        ${!this.ablatedSource
          ? html`<p class="muted">Choose a source to preview the counterfactual without changing live state.</p>`
          : diff.changes.length === 0
            ? html`<p class="muted" data-action="counterfactual-no-change">Ablating ${this.ablatedSource} changes no visible nodes.</p>`
            : html`<div data-action="counterfactual-changes">
                ${diff.changes.map(
                  (change) => html`<div class="change ${change.kind}" data-change=${change.kind} data-node-id=${change.id}>
                    <span class="muted">${change.kind}</span>
                    <span>${change.label}</span>
                    ${change.kind === 'removed' || change.kind === 'added'
                      ? nothing
                      : html`<span>${formatValue(change.before)} → ${formatValue(change.after)}</span>`}
                  </div>`
                )}
              </div>`}
      </div>
    `;
  }
}

defineSurface(
  {
    id: 'counterfactual-panel',
    title: 'Counterfactual ablation',
    group: 'instrument',
    a11y: { role: 'region' },
    capability: 'reasoning',
    placement: 'panel',
  },
  SCounterfactualPanel
);

declare global {
  interface HTMLElementTagNameMap {
    's-counterfactual-panel': SCounterfactualPanel;
  }
}
