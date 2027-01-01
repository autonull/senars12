import { html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface } from '../../core/surface';
import {
  $focusStack,
  $workspaceGraph,
  eventBus,
  payloadOf,
  tracePayloadOf,
} from '../../core/index';
import { verifyDerivationRecord, type DerivationVerification } from '../../core/index';
import { focus } from '../../framework/coordinates';
import { glyphText } from '../../utils/glyph-registry';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../../utils/virtual-list';
import { knowledgeStyles, KnowledgeSurfaceBase } from './shared';

@customElement('s-knowledge-proofs')
export class KnowledgeProofs extends KnowledgeSurfaceBase {
  static override styles = knowledgeStyles;
  protected readonly queries = [] as const;

  @state() private shownProofs = DEFAULT_VISIBLE_ROWS;
  @state() private verification: ({ derivationId: string } & DerivationVerification) | null = null;

  protected bindAtoms(): void {
    this.watch($workspaceGraph);
  }

  private async verify(derivationId: string, record: Parameters<typeof verifyDerivationRecord>[0]) {
    const result = await verifyDerivationRecord(record);
    this.verification = { derivationId, ...result };
  }

  protected override renderContent(): TemplateResult {
    const proofs = [...$workspaceGraph.get().blocks.values()]
      .flatMap((block) => {
        const record = payloadOf(block.data, 'derivation-record');
        return record ? [{ block, record }] : [];
      })
      .sort((a, b) => b.record.timestamp - a.record.timestamp);
    return html`
      <h3>Derivation proofs</h3>
      ${proofs.length === 0 ? html`<p class="muted">No derivations recorded yet.</p>` : ''}
      ${(() => {
        const slice = visibleRows(proofs, this.shownProofs);
        return html`${slice.items.map(
          ({ block, record }) => html`<div class="row" data-proof=${record.derivationId}>
            <strong>${record.goalTerm || block.title}</strong>
            <span class="mono">f=${record.finalTruth.frequency.toFixed(2)} c=${record.finalTruth.confidence.toFixed(2)}</span>
            <span class="muted">${record.steps.length} ${record.steps.length === 1 ? 'step' : 'steps'} · ${record.engine}</span>
            <button data-action="proof-focus" @click=${() => {
              $focusStack.set(focus.concept(record.goalTerm));
            }}>Focus goal</button>
            <button data-action="proof-trace" @click=${() =>
              eventBus.emit('derivation:trace', tracePayloadOf(record))}>Trace in graph</button>
            <button data-action="proof-verify" @click=${() => void this.verify(record.derivationId, record)}>Verify proof</button>
            <details>
              <summary>Steps</summary>
              <ol class="proof-steps">
                ${record.steps.map(
                  (step) => html`<li>
                    ${step.premises.join(' + ')}
                    <span class="proof-rule">── ${step.ruleId} ──▶</span>
                    ${step.conclusion}
                    <span class="muted">[f=${step.truth.frequency.toFixed(2)} c=${step.truth.confidence.toFixed(2)}]</span>
                  </li>`
                )}
              </ol>
            </details>
            ${this.verification?.derivationId === record.derivationId
              ? this.verification.ok
                ? html`<div class="verify-result ok" data-action="verification-result">${glyphText('verified')} ${this.verification.summary}</div>`
                : html`<div class="verify-result fail" data-action="verification-result">${glyphText('invalid')} ${this.verification.summary}</div>`
              : nothing}
          </div>`
        )}
        ${slice.hidden > 0
          ? html`<button data-action="proofs-more" @click=${() => (this.shownProofs = slice.next)}>Show ${slice.hidden} more</button>`
          : ''}`;
      })()}
    `;
  }
}

defineSurface({ id: 'knowledge-proofs', title: 'Proofs', group: 'knowledge', placement: 'panel' }, KnowledgeProofs);

declare global {
  interface HTMLElementTagNameMap {
    's-knowledge-proofs': KnowledgeProofs;
  }
}
