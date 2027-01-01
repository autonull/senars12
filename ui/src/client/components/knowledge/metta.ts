import { html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface } from '../../core/surface';
import { send } from '../../core/index';
import { $mettaResult } from '../../core/store';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../../utils/virtual-list';
import { knowledgeStyles, KnowledgeSurfaceBase } from './shared';
@customElement('s-knowledge-metta')
export class KnowledgeMetta extends KnowledgeSurfaceBase {
  static override styles = knowledgeStyles;
  protected readonly queries = ['metta'] as const;
  @state() private mettaDraft = '';
  @state() private mettaMode: 'auto' | 'filter' | 'eval' = 'auto';
  @state() private mettaSpace = 'nar-beliefs';
  @state() private shownAtoms = DEFAULT_VISIBLE_ROWS;
  protected bindAtoms(): void {
    this.watch($mettaResult);
  }
  override connectedCallback(): void {
    super.connectedCallback();
    send({ type: 'knowledge.metta.query', query: '' });
  }
  private query(): void {
    const mode = this.mettaMode === 'auto' ? undefined : this.mettaMode;
    const space = this.mettaSpace.trim();
    send({
      type: 'knowledge.metta.query',
      query: this.mettaDraft,
      ...(mode ? { mode } : {}),
      ...(space && space !== 'nar-beliefs' ? { space } : {}),
    });
  }
  protected override renderContent(): TemplateResult {
    const metta = $mettaResult.get();
    const format = metta?.format;
    return html`
      <h3>MeTTa space</h3>
      <div class="toolbar">
        <input aria-label="MeTTa query" data-action="metta-input" placeholder="Filter atoms or evaluate (+ 2 2)"
          .value=${this.mettaDraft} @input=${(e: Event) => {
            this.mettaDraft = (e.target as HTMLInputElement).value;
          }}
          @keydown=${(e: KeyboardEvent) => {
            if (e.key === 'Enter') this.query();
          }} />
        <select aria-label="MeTTa query mode" data-action="metta-mode"
          @change=${(e: Event) => {
            this.mettaMode = (e.target as HTMLSelectElement).value as 'auto' | 'filter' | 'eval';
          }}>
          <option value="auto" ?selected=${this.mettaMode === 'auto'}>Auto</option>
          <option value="filter" ?selected=${this.mettaMode === 'filter'}>Filter</option>
          <option value="eval" ?selected=${this.mettaMode === 'eval'}>Evaluate</option>
        </select>
        <input aria-label="MeTTa space" data-action="metta-space" value=${this.mettaSpace}
          @input=${(e: Event) => {
            this.mettaSpace = (e.target as HTMLInputElement).value;
          }} />
        <button data-action="metta-query" @click=${() => this.query()}>Query</button>
      </div>
      ${metta?.unavailable
        ? html`<p class="warn" data-action="metta-unavailable">MeTTa is unavailable: ${metta.error ?? 'no engine for this backend'}</p>`
        : metta?.error
          ? html`<p class="warn" data-action="metta-error">${metta.error}</p>`
          : nothing}
      ${metta && !metta.unavailable
        ? html`<div class="muted" data-action="metta-format">
            ${metta.result
              ? format === 'define'
                ? 'Definition result (stateless, bounded)'
                : `Result (${format ?? 'eval'})`
              : `${format ?? 'list'}${metta.result ? '' : ` · ${metta.atoms.length} atom(s)`}`}
            ${metta.space ? ` · space ${metta.space}` : ''}
          </div>`
        : nothing}
      ${metta?.result ? html`<pre data-action="metta-result">${metta.result}</pre>` : nothing}
      ${metta?.atoms.length === 0 && !metta.result && !metta.error && !metta.unavailable
        ? html`<p class="muted">No matching atoms.</p>`
        : nothing}
      ${(() => {
        const slice = visibleRows(metta?.atoms ?? [], this.shownAtoms);
        return html`${slice.items.map(
          (atom) => html`<div class="row mono" data-metta-atom=${atom}>${atom}</div>`
        )}
        ${slice.hidden > 0
          ? html`<button data-action="atoms-more" @click=${() => (this.shownAtoms = slice.next)}>Show ${slice.hidden} more</button>`
          : ''}`;
      })()}
    `;
  }
}
defineSurface({ id: 'knowledge-metta', title: 'MeTTa', group: 'knowledge', placement: 'panel' }, KnowledgeMetta);
declare global {
  interface HTMLElementTagNameMap {
    's-knowledge-metta': KnowledgeMetta;
  }
}
