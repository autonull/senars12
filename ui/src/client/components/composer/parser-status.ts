import { html, nothing, type TemplateResult } from 'lit';
import type { Outcome, ParserProposal } from '../../core/index';

export interface ParserProposalOptions {
  readonly proposal: ParserProposal;
  readonly onConfirm: () => void;
  readonly onDismiss: () => void;
}

export const renderParserProposal = ({
  proposal,
  onConfirm,
  onDismiss,
}: ParserProposalOptions): TemplateResult => html`
  <div class="parser-proposal" data-action="parser-proposal">
    <span class="parser-provenance">
      ${proposal.provenance.parserLabel} · ${Math.round(proposal.confidence * 100)}%
    </span>
    <code>${proposal.text}</code>
    <button type="button" data-action="confirm-proposal" @click=${onConfirm}>Admit</button>
    <button type="button" data-action="dismiss-proposal" @click=${onDismiss}>Dismiss</button>
  </div>
`;

export const renderParserStatus = (note: string | null): TemplateResult | typeof nothing =>
  note ? html`<div class="parser-provenance" data-action="parser-status">${note}</div>` : nothing;

export const renderOutcome = (outcome: Outcome | null): TemplateResult | typeof nothing => {
  if (!outcome || outcome.status === 'pending') return nothing;
  return html`
    <div class="outcome" data-action="outcome" data-status=${outcome.status} role="status">
      <span>${outcome.message}</span>
      ${outcome.cause ? html`<span class="outcome-cause">${outcome.cause}</span>` : nothing}
      ${outcome.remedy ? html`<span class="outcome-cause">${outcome.remedy}</span>` : nothing}
    </div>
  `;
};
