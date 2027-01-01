import { html, type TemplateResult } from 'lit';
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
  @state() private shownAtoms = DEFAULT_VISIBLE_ROWS;

  protected bindAtoms(): void {
    this.watch($mettaResult);
  }

  protected override renderContent(): TemplateResult {
    const metta = $mettaResult.get();
    return html`
      <h3>MeTTa space</h3>
      <div class="toolbar">
        <input aria-label="MeTTa query" data-action="metta-input" placeholder="Filter atoms or evaluate (+ 2 2)"
          .value=${this.mettaDraft} @input=${(e: Event) => {
            this.mettaDraft = (e.target as HTMLInputElement).value;
          }}
          @keydown=${(e: KeyboardEvent) => {
            if (e.key === 'Enter') send({ type: 'knowledge.metta.query', query: this.mettaDraft });
          }} />
        <button data-action="metta-query" @click=${() => send({ type: 'knowledge.metta.query', query: this.mettaDraft })}>Query</button>
      </div>
      ${metta?.error ? html`<p class="warn" data-action="metta-error">${metta.error}</p>` : ''}
      ${metta?.result ? html`<pre data-action="metta-result">${metta.result}</pre>` : ''}
      ${metta?.atoms.length === 0 && !metta.result ? html`<p class="muted">No matching atoms.</p>` : ''}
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
