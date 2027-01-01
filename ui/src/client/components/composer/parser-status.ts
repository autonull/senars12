import { html, nothing, type TemplateResult } from 'lit';
import { PARSER_CONFIDENCE_THRESHOLD, type Outcome, type ParserProposal } from '../../core/index';
import { glyphText } from '../../utils/glyph-registry';

export interface ParserProposalOptions {
  readonly proposal: ParserProposal;
  readonly proposals?: readonly ParserProposal[];
  readonly onSelect?: (proposal: ParserProposal) => void;
  readonly onConfirm: () => void;
  readonly onDismiss: () => void;
}

const candidateKey = (proposal: ParserProposal): string =>
  `${proposal.parserId}:${proposal.taskType}:${proposal.text}`;

export const renderParserProposal = ({
  proposal,
  proposals = [proposal],
  onSelect,
  onConfirm,
  onDismiss,
}: ParserProposalOptions): TemplateResult => {
  const candidates = proposals.length > 0 ? proposals : [proposal];
  const ambiguous = candidates.length > 1;
  const alternativeText = new Set(candidates.map((candidate) => candidate.text)).size > 1;
  return html`
  <div class="parser-proposal" data-action="parser-proposal" data-ambiguous=${ambiguous ? 'true' : 'false'}>
    <span class="parser-provenance">
      ${proposal.provenance.parserLabel} · ${Math.round(proposal.confidence * 100)}%
      ${
        proposal.confidence < PARSER_CONFIDENCE_THRESHOLD
          ? html`· <span data-action="proposal-ambiguity">${glyphText('unknown')} low confidence — needs confirmation</span>`
          : nothing
      }
      ${
        ambiguous
          ? html`· <span data-action="proposal-alternatives">${glyphText('unknown')} ${candidates.length} candidates${alternativeText ? ' · differing formalizations' : ''}</span>`
          : nothing
      }
    </span>
    ${
      ambiguous
        ? html`<div class="parser-candidates" data-action="parser-candidates">
          ${candidates.map(
            (candidate) => html`
              <button
                type="button"
                class="parser-candidate"
                data-action="proposal-candidate"
                data-parser=${candidate.parserId}
                data-selected=${candidateKey(candidate) === candidateKey(proposal) ? 'true' : 'false'}
                aria-pressed=${candidateKey(candidate) === candidateKey(proposal) ? 'true' : 'false'}
                @click=${() => onSelect?.(candidate)}
              >
                <code>${candidate.text}</code>
                <span>${candidate.provenance.parserLabel} · ${Math.round(candidate.confidence * 100)}%</span>
              </button>`
          )}
        </div>`
        : nothing
    }
    <code>${proposal.text}</code>
    ${proposal.explanation ? html`<span class="parser-provenance">${proposal.explanation}</span>` : nothing}
    <button type="button" data-action="confirm-proposal" @click=${onConfirm}>Admit</button>
    <button type="button" data-action="dismiss-proposal" @click=${onDismiss}>Dismiss</button>
  </div>
`;
};

export const renderParserStatus = (note: string | null): TemplateResult | typeof nothing =>
  note ? html`<div class="parser-provenance" data-action="parser-status">${note}</div>` : nothing;

const verdictOf = (outcome: Outcome): string =>
  outcome.status === 'ok' ? 'admitted' : outcome.status;

export const renderOutcome = (outcome: Outcome | null): TemplateResult | typeof nothing => {
  if (!outcome || outcome.status === 'pending') return nothing;
  const verdict = verdictOf(outcome);
  return html`
    <div class="outcome" data-action="outcome" data-status=${outcome.status} role="status">
      <span class="gate-verdict" data-action="gate-verdict" data-verdict=${verdict}>Gate: ${verdict}</span>
      <span>${outcome.message}</span>
      ${outcome.cause ? html`<span class="outcome-cause">${outcome.cause}</span>` : nothing}
      ${outcome.remedy ? html`<span class="outcome-cause">${outcome.remedy}</span>` : nothing}
    </div>
  `;
};
