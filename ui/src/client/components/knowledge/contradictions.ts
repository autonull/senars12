import { html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface } from '../../core/surface';
import { $activity, latestOutcomes, send } from '../../core/index';
import { $focusStack, $knowledgeContradictions } from '../../core/store';
import { focus } from '../../framework/coordinates';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../../utils/virtual-list';
import { glyphSpan, knowledgeStyles, KnowledgeSurfaceBase } from './shared';

@customElement('s-knowledge-contradictions')
export class KnowledgeContradictions extends KnowledgeSurfaceBase {
  static override styles = knowledgeStyles;
  protected readonly queries = ['contradictions'] as const;

  @state() private shownContradictions = DEFAULT_VISIBLE_ROWS;

  protected bindAtoms(): void {
    this.watch($knowledgeContradictions);
    this.watch($activity);
  }

  protected override renderContent(): TemplateResult {
    const contradictions = $knowledgeContradictions.get();
    const refusals = latestOutcomes().filter(
      (outcome) => outcome.status === 'refused' || outcome.status === 'error'
    );
    return html`
      ${refusals.length === 0 ? html`<p class="muted">No gate refusals.</p>` : html`<h3>Gate refusals (${refusals.length})</h3>`}
      ${refusals.map(
        (outcome) => html`<div class="row" data-action="gate-refusal" data-outcome-id=${outcome.id}>
          <span class="warn">${outcome.intent}</span>
          <span>${outcome.message}</span>
          ${outcome.cause ? html`<span class="muted">Cause: ${outcome.cause}</span>` : ''}
          ${outcome.remedy ? html`<span class="muted">Remedy: ${outcome.remedy}</span>` : ''}
        </div>`
      )}
      ${contradictions.length === 0
        ? html`<h3>Contradictions</h3><p class="muted">No live contradictions in scope.</p>`
        : html`<h3>Contradictions (${contradictions.length})</h3>`}
      ${(() => {
        const slice = visibleRows(contradictions, this.shownContradictions);
        return html`${slice.items.map(
          (c) => html`<div class="row" data-contradiction=${c.term}>
            <span class="bar" aria-hidden="true"></span>
            ${glyphSpan('contradiction', 'Contradiction')}
            <button data-action="inspect-claim" @click=${() => {
              $focusStack.set(focus.concept(c.term));
              send({ type: 'knowledge.claim', term: c.term });
            }}>${c.term}</button>
            <span class="muted">${c.reason}</span>
          </div>`
        )}
        ${slice.hidden > 0
          ? html`<button data-action="contradictions-more" @click=${() => (this.shownContradictions = slice.next)}>Show ${slice.hidden} more</button>`
          : ''}`;
      })()}
    `;
  }
}

defineSurface({ id: 'knowledge-contradictions', title: 'Contradictions', group: 'knowledge', placement: 'panel' }, KnowledgeContradictions);

declare global {
  interface HTMLElementTagNameMap {
    's-knowledge-contradictions': KnowledgeContradictions;
  }
}
