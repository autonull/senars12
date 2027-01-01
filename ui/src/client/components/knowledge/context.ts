import { html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface } from '../../core/surface';
import { $contextSections, $contextTruncations } from '../../core/store';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../../utils/virtual-list';
import { knowledgeStyles, KnowledgeSurfaceBase } from './shared';

@customElement('s-knowledge-context')
export class KnowledgeContext extends KnowledgeSurfaceBase {
  static override styles = knowledgeStyles;
  protected readonly queries = ['context'] as const;

  @state() private shownSections = DEFAULT_VISIBLE_ROWS;

  protected bindAtoms(): void {
    this.watch($contextSections);
    this.watch($contextTruncations);
  }

  protected override renderContent(): TemplateResult {
    const sections = $contextSections.get();
    const truncations = $contextTruncations.get();
    return html`
      <h3>What is in the prompt</h3>
      ${truncations.length ? html`<p class="warn" data-action="context-truncations">Truncated: ${truncations.join(', ')}</p>` : ''}
      ${sections.length === 0 ? html`<p class="muted">No context preview available.</p>` : ''}
      ${(() => {
        const slice = visibleRows(sections, this.shownSections);
        return html`${slice.items.map(
          (s) => html`<div data-section=${s.kind}>
            <div class="row"><strong>${s.label}</strong><span class="muted">${s.chars} chars${s.truncated ? ` · ${s.reason ?? 'truncated'}` : ''}</span></div>
            <pre>${s.content}</pre>
          </div>`
        )}
        ${slice.hidden > 0
          ? html`<button data-action="sections-more" @click=${() => (this.shownSections = slice.next)}>Show ${slice.hidden} more</button>`
          : ''}`;
      })()}
    `;
  }
}

defineSurface({ id: 'knowledge-context', title: 'Context', group: 'knowledge', placement: 'panel' }, KnowledgeContext);

declare global {
  interface HTMLElementTagNameMap {
    's-knowledge-context': KnowledgeContext;
  }
}
