import { html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface } from '../../core/surface';
import { $activity, latestOutcomes, send } from '../../core/index';
import { $focusStack, $knowledgeContradictions } from '../../core/store';
import { focus } from '../../framework/coordinates';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../../utils/virtual-list';
import { glyphSpan, knowledgeStyles, KnowledgeSurfaceBase } from './shared';

type GateFilter = 'all' | 'pending' | 'refusals' | 'near-miss';

const nearMiss = (outcome: { status: string }): boolean => outcome.status === 'unparsed';

@customElement('s-knowledge-contradictions')
export class KnowledgeContradictions extends KnowledgeSurfaceBase {
  static override styles = knowledgeStyles;
  protected readonly queries = ['contradictions'] as const;

  @state() private shownContradictions = DEFAULT_VISIBLE_ROWS;
  @state() private gateFilter: GateFilter = 'all';

  protected bindAtoms(): void {
    this.watch($knowledgeContradictions);
    this.watch($activity);
  }

  private visibleDecisions<T extends { status: string }>(outcomes: readonly T[]): T[] {
    switch (this.gateFilter) {
      case 'pending':
        return outcomes.filter((outcome) => outcome.status === 'pending');
      case 'refusals':
        return outcomes.filter(
          (outcome) => outcome.status === 'refused' || outcome.status === 'error'
        );
      case 'near-miss':
        return outcomes.filter(nearMiss);
      default:
        return [...outcomes];
    }
  }

  protected override renderContent(): TemplateResult {
    const contradictions = $knowledgeContradictions.get();
    const decisions = latestOutcomes();
    const shown = this.visibleDecisions(decisions);
    const filterCount = (filter: GateFilter): number =>
      filter === 'all'
        ? decisions.length
        : filter === 'pending'
          ? decisions.filter((outcome) => outcome.status === 'pending').length
          : filter === 'near-miss'
            ? decisions.filter(nearMiss).length
            : decisions.filter(
                (outcome) => outcome.status === 'refused' || outcome.status === 'error'
              ).length;
    const filters: ReadonlyArray<{ id: GateFilter; label: string }> = [
      { id: 'all', label: 'All decisions' },
      { id: 'pending', label: 'Pending' },
      { id: 'refusals', label: 'Refusals' },
      { id: 'near-miss', label: 'Near-miss' },
    ];
    return html`
      ${decisions.length === 0
        ? html`<p class="muted">No gate decisions yet.</p>`
        : html`<div class="toolbar" role="tablist" aria-label="Gate decisions">
            ${filters.map(
              (filter) => html`<button
                role="tab"
                data-action="gate-filter"
                data-filter=${filter.id}
                aria-selected=${this.gateFilter === filter.id}
                @click=${() => (this.gateFilter = filter.id)}>
                ${filter.label} (${filterCount(filter.id)})
              </button>`
            )}
          </div>`}
      ${shown.length > 0
        ? html`<h3>Gate inbox (${shown.length})</h3>
            ${shown.map(
              (outcome) => html`<div class="row"
                data-action=${outcome.status === 'refused' || outcome.status === 'error'
                  ? 'gate-refusal'
                  : 'gate-decision'}
                data-outcome-id=${outcome.id}
                data-status=${outcome.status}>
                <span class=${outcome.status === 'refused' || outcome.status === 'error' ? 'warn' : 'muted'}>
                  ${nearMiss(outcome) ? 'near-miss' : outcome.status}
                </span>
                <span class="mono">${outcome.intent}</span>
                <span>${outcome.message}</span>
                ${outcome.cause ? html`<span class="muted">Cause: ${outcome.cause}</span>` : ''}
                ${outcome.remedy ? html`<span class="muted">Remedy: ${outcome.remedy}</span>` : ''}
              </div>`
            )}`
        : decisions.length > 0
          ? html`<p class="muted">No gate decisions match this filter.</p>`
          : ''}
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
