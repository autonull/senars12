import { html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface } from '../../core/surface';
import { send } from '../../core/index';
import { $knowledgeAudit } from '../../core/store';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../../utils/virtual-list';
import { knowledgeStyles, KnowledgeSurfaceBase } from './shared';

@customElement('s-knowledge-audit')
export class KnowledgeAudit extends KnowledgeSurfaceBase {
  static override styles = knowledgeStyles;
  protected readonly queries = ['audit'] as const;

  @state() private shownAudit = DEFAULT_VISIBLE_ROWS;

  protected bindAtoms(): void {
    this.watch($knowledgeAudit);
  }

  protected override renderContent(): TemplateResult {
    const audit = $knowledgeAudit.get();
    return html`
      <h3>Audit (${audit.length})</h3>
      ${audit.length === 0 ? html`<p class="muted">No audited actions yet.</p>` : ''}
      ${(() => {
        const slice = visibleRows([...audit].reverse(), this.shownAudit);
        return html`${slice.items.map(
          (entry) => html`<div class="row" data-action="audit-row" data-audit-id=${entry.id}>
            <span class="bar" aria-hidden="true"></span>
            <span class="status">${entry.action}</span>
            <span class="id">${entry.term}</span>
            ${entry.detail ? html`<span class="warn">${entry.detail}</span>` : ''}
            ${entry.undone
              ? entry.undoable
                ? html`<span class="muted">undone</span><button data-action="audit-redo" @click=${() => send({ type: 'knowledge.redo', id: entry.id })}>Redo</button>`
                : html`<span class="muted">undone</span>`
              : entry.undoable
                ? html`<button data-action="audit-undo" @click=${() => send({ type: 'knowledge.undo', id: entry.id })}>Undo</button>`
                : ''}
          </div>`
        )}
        ${slice.hidden > 0
          ? html`<button data-action="audit-more" @click=${() => (this.shownAudit = slice.next)}>Show ${slice.hidden} more</button>`
          : ''}`;
      })()}
    `;
  }
}

defineSurface({ id: 'knowledge-audit', title: 'Audit', group: 'knowledge', placement: 'panel' }, KnowledgeAudit);

declare global {
  interface HTMLElementTagNameMap {
    's-knowledge-audit': KnowledgeAudit;
  }
}
