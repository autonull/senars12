import { html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface } from '../../core/surface';
import { send } from '../../core/index';
import {
  $cognitiveEvents,
  $focusStack,
  $knowledgeClaim,
  $knowledgeClaims,
} from '../../core/store';
import {
  findDerivationRecord,
  type DerivationVerification,
  verifyDerivationRecord,
} from '../../core/index';
import { focus } from '../../framework/coordinates';
import { glyphText, sourceGlyphId } from '../../utils/glyph-registry';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../../utils/virtual-list';
import { glyphMeta, glyphSpan, knowledgeStyles, KnowledgeSurfaceBase } from './shared';

const claimGlyphId = (c: { derivations: string[]; sources: string[]; contradictions: string[] }): string =>
  c.contradictions.length ? 'contradiction'
  : c.derivations.length ? 'nal'
  : c.sources[0] ? sourceGlyphId(c.sources[0])
  : 'unknown';

@customElement('s-knowledge-claims')
export class KnowledgeClaims extends KnowledgeSurfaceBase {
  static override styles = knowledgeStyles;
  protected readonly queries = ['claims'] as const;
  protected override paneName = 'knowledge';

  @state() private shownClaims = DEFAULT_VISIBLE_ROWS;
  @state() private verification: ({ derivationId: string } & DerivationVerification) | null = null;

  protected bindAtoms(): void {
    this.watch($knowledgeClaims);
    this.watch($knowledgeClaim);
    this.watch($cognitiveEvents);
  }

  private async verifyClaimDerivation(derivationId: string): Promise<void> {
    const events = $cognitiveEvents.get();
    const record = findDerivationRecord(events, derivationId);
    if (!record) {
      this.verification = {
        derivationId,
        ok: false,
        summary: 'Record not found',
        errors: ['Derivation record not in cognitive events'],
      };
      return;
    }
    const result = await verifyDerivationRecord(record);
    this.verification = { derivationId, ...result };
  }

  protected override renderContent(): TemplateResult {
    const claims = $knowledgeClaims.get();
    const claim = $knowledgeClaim.get();
    return html`
      ${claims.length ? html`<h3>Claims (${claims.length})</h3>` : html`<p class="muted">No claims yet. Add a belief in the composer.</p>`}
      ${(() => {
        const slice = visibleRows(claims, this.shownClaims);
        return html`${slice.items.map(
          (c) => html`<div class="row" data-claim=${c.term}>
            <span class="bar" aria-hidden="true"></span>
            ${glyphSpan(claimGlyphId(c), glyphMeta(claimGlyphId(c)).label)}
            <button data-action="inspect-claim" @click=${() => {
              $focusStack.set(focus.concept(c.term));
              send({ type: 'knowledge.claim', term: c.term });
            }}>${c.term}</button>
            <span class="mono">${c.truth ? `f=${c.truth.f.toFixed(2)} c=${c.truth.c.toFixed(2)}` : `${glyphText('unknown')} no truth`}</span>
          </div>`
        )}
        ${slice.hidden > 0
          ? html`<button data-action="claims-more" @click=${() => (this.shownClaims = slice.next)}>Show ${slice.hidden} more</button>`
          : ''}`;
      })()}
      ${claim ? html`
        <h3>Claim inspector</h3>
        <div data-action="claim-detail">
          <div class="id">${claim.term}</div>
          <div class="mono">${claim.truth ? `f=${claim.truth.f.toFixed(2)} c=${claim.truth.c.toFixed(2)}` : `${glyphText('unknown')} no truth`} · ${claim.evidenceCount} evidence</div>
          <div class="muted">Sources: ${claim.sources.length ? claim.sources.map((src, i) => html`${i > 0 ? ', ' : ''}${glyphSpan(sourceGlyphId(src), glyphMeta(sourceGlyphId(src)).label)} ${src}`) : 'none'}</div>
          <div class="muted">${glyphSpan('nal', 'Derivations')} Derivations: ${claim.derivations.join(', ') || 'none'}</div>
          <div class="muted">Related: ${claim.related.join(', ') || 'none'}</div>
          ${claim.contradictions.length ? html`<div class="warn">${glyphSpan('contradiction', 'Contradiction')} Contradicts: ${claim.contradictions.join(', ')}</div>` : ''}
          <div class="toolbar" aria-label="Claim reactions (audited, undoable)">
            <button data-action="claim-promote" title="Accept this claim (audited, undoable)" @click=${() => send({ type: 'knowledge.act', term: claim.term, action: 'promote', frequency: 1, confidence: 0.9 })}>${glyphSpan('human', 'Human')} Accept</button>
            <button data-action="claim-revise" title="Correct this claim (audited, undoable)" @click=${() => send({ type: 'knowledge.act', term: claim.term, action: 'revise', frequency: 0.9, confidence: 0.9 })}>${glyphSpan('compose', 'Compose')} Correct</button>
            <button data-action="claim-retract" title="Reject this claim (audited, undoable)" @click=${() => send({ type: 'knowledge.act', term: claim.term, action: 'retract' })}>${glyphSpan('invalid', 'Reject')} Reject</button>
            <button data-action="claim-ask" title="Ask about this claim" @click=${() => send({ type: 'knowledge.act', term: claim.term, action: 'ask' })}>Ask</button>
            ${claim.derivations.length > 0
              ? html`<button data-action="claim-verify" @click=${() => this.verifyClaimDerivation(claim.derivations[0]!)}>Verify proof</button>`
              : nothing}
          </div>
          ${this.verification
            ? this.verification.ok
              ? html`<div class="verify-result ok" data-action="verification-result">${glyphText('verified')} ${this.verification.summary}</div>`
              : html`<div class="verify-result fail" data-action="verification-result">${glyphText('invalid')} ${this.verification.summary}</div>`
            : ''}
        </div>
      ` : ''}
    `;
  }
}

defineSurface({ id: 'knowledge-claims', title: 'Claims', group: 'knowledge', placement: 'panel' }, KnowledgeClaims);

declare global {
  interface HTMLElementTagNameMap {
    's-knowledge-claims': KnowledgeClaims;
  }
}
