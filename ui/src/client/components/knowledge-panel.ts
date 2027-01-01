import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import {
  $activity,
  eventBus,
  latestOutcomes,
  payloadOf,
  send,
  tracePayloadOf,
} from '../core/index';
import {
  $artifactContent,
  $artifactExport,
  $artifacts,
  $cognitiveEvents,
  $connectionState,
  $contextSections,
  $contextTruncations,
  $focusStack,
  $knowledgeAudit,
  $knowledgeClaim,
  $knowledgeClaims,
  $knowledgeContradictions,
  $memoryBudget,
  $memoryContent,
  $memoryFiles,
  $mettaResult,
  $shareUrl,
  $workspaceGraph,
} from '../core/store';
import { focus } from '../framework/coordinates';
import { glyphFor, glyphText, sourceGlyphId } from '../utils/glyph-registry';
import { findDerivationRecord, type DerivationRecordData, type DerivationVerification, verifyDerivationRecord } from '../core/index';
import { truthColor, unknownTruthColor } from '../utils/theme';
import { DEFAULT_VISIBLE_ROWS, visibleRows } from '../utils/virtual-list';

/** Audit action → left-bar token (retract=error, promote=success, revise=warning, ask=info, undo/redo=unknown). */
const AUDIT_BAR: Readonly<Record<string, string>> = {
  retract: 'colors.primitive.error',
  promote: 'colors.primitive.success',
  revise: 'colors.primitive.warning',
  ask: 'colors.primitive.info',
  undo: 'colors.epistemic.unknown.primary',
  redo: 'colors.epistemic.unknown.primary',
};
const auditBarVar = (action: string): string =>
  `var(--${(AUDIT_BAR[action] ?? 'colors.semantic.border-default').replace(/\./g, '-')})`;

const glyphMeta = (id: string) => glyphFor(id) ?? glyphFor('unknown')!;
const glyphSpan = (id: string, title: string) => {
  const meta = glyphMeta(id);
  return html`<span class="glyph" style="color:var(--${meta.hue.replace(/\./g, '-')})" title=${title} aria-hidden="true">${meta.glyph}</span>`;
};
/** Provenance glyph for a claim row: contradiction > derivation > first source > unknown. */
const claimGlyphId = (c: { derivations: string[]; sources: string[]; contradictions: string[] }): string =>
  c.contradictions.length ? 'contradiction'
  : c.derivations.length ? 'nal'
  : c.sources[0] ? sourceGlyphId(c.sources[0])
  : 'unknown';

import { observePaneVisibility } from './pane-visibility';

type Tab = 'review' | 'memory' | 'context' | 'metta' | 'notebook' | 'proofs';

@customElement('s-knowledge-panel')
export class KnowledgePanel extends BaseComponent {
  static override styles = css`
    :host { display: block; color: var(--colors-semantic-text-primary); font-size: var(--typography-scale-sm); }
    :host([docked]) { height: 100%; min-height: 0; overflow: hidden; }
    :host([docked]) .panel {
      margin: 0; height: 100%; max-height: none;
      border: none; border-radius: 0; box-shadow: none;
    }
    .panel {
      margin: var(--spacing-scale-4) var(--spacing-scale-5); padding: var(--spacing-scale-4);
      max-width: 760px; max-height: 60vh; overflow-y: auto; box-sizing: border-box;
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-panel);
      background: var(--colors-semantic-bg-panel); box-shadow: var(--shadows-panel);
    }
    .toolbar { display: flex; align-items: center; gap: var(--spacing-scale-2); flex-wrap: wrap; margin-bottom: var(--spacing-scale-4); }
    h2 { margin: 0 var(--spacing-scale-2) 0 0; font-size: var(--typography-scale-lg); }
    h3 {
      font-size: var(--typography-scale-xs); margin: var(--spacing-scale-4) 0 var(--spacing-scale-2);
      color: var(--colors-semantic-text-secondary); text-transform: uppercase; letter-spacing: 0.04em;
    }
    button {
      min-height: 26px; padding: 0 var(--spacing-scale-3);
      background: var(--colors-semantic-bg-base); color: var(--colors-semantic-text-secondary);
      cursor: pointer; font: inherit;
      border: 1px solid var(--colors-semantic-border-subtle); border-radius: 999px;
      transition: var(--transitions-fast);
    }
    button:hover { color: var(--colors-semantic-text-primary); border-color: var(--colors-semantic-border-default); }
    button[aria-selected='true'] {
      background: var(--colors-semantic-accent-primary-subtle);
      border-color: var(--colors-semantic-accent-primary); color: var(--colors-semantic-accent-primary);
      font-weight: var(--typography-fontWeights-semibold);
    }
    .row {
      display: flex; align-items: center; flex-wrap: wrap; gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-2) var(--spacing-scale-3);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
    }
    .row:hover { background: var(--colors-semantic-bg-panel-hover); }
    .id, .mono { font-family: var(--typography-fontFamilies-data, monospace); }
    .muted { color: var(--colors-semantic-text-muted); }
    .warn { color: var(--colors-primitive-accent-amber); }
    .glyph { flex: none; }
    .bar {
      width: 3px; align-self: stretch; flex: none; border-radius: 2px;
      background: var(--bar, var(--colors-semantic-border-default));
    }
    pre, textarea {
      margin: 8px 0; padding: 8px; width: 100%; box-sizing: border-box;
      min-height: 80px; max-height: 220px; overflow: auto;
      background: var(--colors-semantic-bg-base); color: inherit;
      border: 1px solid var(--colors-semantic-border-subtle); border-radius: 4px;
      font: inherit; font-family: var(--typography-fontFamilies-data, monospace);
    }
    .proof-steps {
      margin: var(--spacing-scale-2) 0; padding-left: var(--spacing-scale-4);
      font-family: var(--typography-fontFamilies-data, monospace);
    }
    .proof-rule { color: var(--colors-semantic-accent-primary); }
    .verify-result { margin: var(--spacing-scale-2) 0; font-size: var(--typography-scale-xs); font-weight: var(--typography-fontWeights-semibold); }
    .verify-result.ok { color: var(--colors-epistemic-verified-primary); }
    .verify-result.fail { color: var(--colors-primitive-error); }
  `;

  /** Docked in a workspace cell: always open, fills its cell, no Close affordance. */
  @property({ type: Boolean, reflect: true }) docked = false;

  @state() private open = false;
  @state() private tab: Tab = 'review';
  @state() private draft = '';
  @state() private mettaDraft = '';
  @state() private shownAudit = DEFAULT_VISIBLE_ROWS;
  @state() private shownClaims = DEFAULT_VISIBLE_ROWS;
  @state() private shownContradictions = DEFAULT_VISIBLE_ROWS;
  @state() private shownFiles = DEFAULT_VISIBLE_ROWS;
  @state() private shownAtoms = DEFAULT_VISIBLE_ROWS;
  @state() private shownSections = DEFAULT_VISIBLE_ROWS;
  @state() private shownProofs = DEFAULT_VISIBLE_ROWS;
  @state() private shownArtifacts = DEFAULT_VISIBLE_ROWS;
  @state() private verification: ({ derivationId: string } & DerivationVerification) | null = null;
  #stopVisibility?: () => void;
  #resyncUnsub?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($activity);
    this.watch($cognitiveEvents);
    this.#stopVisibility = observePaneVisibility(this, 'knowledge');
    this.watch($knowledgeContradictions);
    this.watch($knowledgeClaim);
    this.watch($knowledgeClaims);
    this.watch($knowledgeAudit);
    this.watch($memoryFiles);
    this.watch($memoryContent);
    this.watch($memoryBudget);
    this.watch($contextSections);
    this.watch($contextTruncations);
    this.watch($mettaResult);
    this.watch($artifacts);
    this.watch($artifactContent);
    this.watch($artifactExport);
    this.watch($shareUrl);
    this.watch($workspaceGraph);
    if (this.docked) {
      this.open = true;
      this.refresh();
    }
    // A docked inspector may mount before the socket opens; refresh on connect
    // (and on reconnect) so it never sits empty beside a live workspace.
    this.watchWith($connectionState, (state) => {
      if (this.open && state === 'connected') this.refresh();
    });
    // Keep the docked inspector current as the session reasons: debounce so a
    // burst of derivations costs one query, not one per event.
    this.watchWith($cognitiveEvents, () => this.scheduleRefresh());
    this.#resyncUnsub = eventBus.on('workspace:resync', () => this.scheduleRefresh());
  }

  private refreshTimer: ReturnType<typeof setTimeout> | undefined;

  private scheduleRefresh(): void {
    if (!this.open || this.refreshTimer) return;
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = undefined;
      if (this.open) this.refresh();
    }, 900);
  }

  private async verifyClaimDerivation(derivationId: string): Promise<void> {
    const events = $cognitiveEvents.get();
    const record = findDerivationRecord(events, derivationId);
    if (!record) {
      this.verification = { derivationId, ok: false, summary: 'Record not found', errors: ['Derivation record not in cognitive events'] };
      return;
    }
    const result = await verifyDerivationRecord(record);
    this.verification = { derivationId, ...result };
  }

  override disconnectedCallback(): void {
    clearTimeout(this.refreshTimer);
    this.refreshTimer = undefined;
    this.#stopVisibility?.();
    this.#stopVisibility = undefined;
    this.#resyncUnsub?.();
    this.#resyncUnsub = undefined;
    super.disconnectedCallback();
  }

  show(): void {
    if (this.open) return;
    this.open = true;
    this.refresh();
  }

  toggle(): void {
    this.open = !this.open;
    if (this.open) this.refresh();
  }

  private refresh(): void {
    send({ type: 'knowledge.contradictions' });
    send({ type: 'knowledge.claims' });
    send({ type: 'knowledge.audit' });
    send({ type: 'memory.list' });
    send({ type: 'context.preview' });
  }

  private selectTab(tab: Tab): void {
    this.tab = tab;
    if (tab === 'review') {
      send({ type: 'knowledge.contradictions' });
      send({ type: 'knowledge.claims' });
    }
    if (tab === 'memory') send({ type: 'memory.list' });
    if (tab === 'context') send({ type: 'context.preview' });
    if (tab === 'metta') send({ type: 'knowledge.metta.query', query: '' });
    if (tab === 'notebook') send({ type: 'artifacts.list' });
  }

  protected override render(): TemplateResult {
    if (!this.open) return html``;
    const contradictions = $knowledgeContradictions.get();
    const claims = $knowledgeClaims.get();
    const claim = $knowledgeClaim.get();
    const audit = $knowledgeAudit.get();
    const files = $memoryFiles.get();
    const content = $memoryContent.get();
    const budget = $memoryBudget.get();
    const sections = $contextSections.get();
    const truncations = $contextTruncations.get();
    const metta = $mettaResult.get();
    const artifactList = $artifacts.get();
    const artifact = $artifactContent.get();
    const exported = $artifactExport.get();
    const share = $shareUrl.get();
    const proofs = [...$workspaceGraph.get().blocks.values()]
      .flatMap((block) => {
        const record = payloadOf(block.data, 'derivation-record');
        return record ? [{ block, record }] : [];
      })
      .sort((a, b) => b.record.timestamp - a.record.timestamp);
    const refusals = latestOutcomes().filter(
      (outcome) => outcome.status === 'refused' || outcome.status === 'error'
    );
    return html`
      <div class="panel" data-action="knowledge-panel">
        <div class="toolbar">
          <h2>Knowledge</h2>
          <button role="tab" data-action="tab-review" aria-selected=${this.tab === 'review'} @click=${() => this.selectTab('review')}>Review (${contradictions.length || claims.length})</button>
          <button role="tab" data-action="tab-memory" aria-selected=${this.tab === 'memory'} @click=${() => this.selectTab('memory')}>Memory (${files.length})</button>
          <button role="tab" data-action="tab-context" aria-selected=${this.tab === 'context'} @click=${() => this.selectTab('context')}>Context</button>
          <button role="tab" data-action="tab-metta" aria-selected=${this.tab === 'metta'} @click=${() => this.selectTab('metta')}>MeTTa</button>
          <button role="tab" data-action="tab-proofs" aria-selected=${this.tab === 'proofs'} @click=${() => this.selectTab('proofs')}>Proofs (${proofs.length})</button>
          <button role="tab" data-action="tab-notebook" aria-selected=${this.tab === 'notebook'} @click=${() => this.selectTab('notebook')}>Notebook</button>
          ${this.docked ? '' : html`<button data-action="knowledge-close" @click=${() => this.toggle()}>Close</button>`}
        </div>
        ${
          this.tab === 'review'
            ? html`
          ${
            refusals.length === 0
              ? ''
              : html`<h3>Gate refusals (${refusals.length})</h3>
          ${refusals.map(
                  (outcome) => html`<div class="row" data-action="gate-refusal" data-outcome-id=${outcome.id}>
                    <span class="warn">${outcome.intent}</span>
                    <span>${outcome.message}</span>
                    ${outcome.cause ? html`<span class="muted">Cause: ${outcome.cause}</span>` : ''}
                    ${outcome.remedy ? html`<span class="muted">Remedy: ${outcome.remedy}</span>` : ''}
                  </div>`
                )}`
          }
          ${contradictions.length === 0 ? '' : html`<h3>Contradictions (${contradictions.length})</h3>`}
          ${(() => {
            const slice = visibleRows(contradictions, this.shownContradictions);
            return html`${slice.items.map(
              (c) => html`<div class="row" data-contradiction=${c.term}>
                <span class="bar" style="--bar:var(--colors-cognitiveLens-contradiction-primary)" title="Contradiction" aria-hidden="true"></span>
                ${glyphSpan('contradiction', 'Contradiction')}
                <button data-action="inspect-claim" @click=${() => {
                  $focusStack.set(focus.concept(c.term));
                  send({ type: 'knowledge.claim', term: c.term });
                }}>${c.term}</button>
                <span class="muted">${c.reason}</span>
              </div>`
            )}
            ${
              slice.hidden > 0
                ? html`<button data-action="contradictions-more" @click=${() => (this.shownContradictions = slice.next)}>Show ${slice.hidden} more</button>`
                : ''
            }`;
          })()}
          ${claims.length
            ? html`<h3>Claims (${claims.length})</h3>
            ${(() => {
              const slice = visibleRows(claims, this.shownClaims);
              return html`${slice.items.map(
                (c) => html`<div class="row" data-claim=${c.term}>
                <span class="bar" aria-hidden="true"
                  style="--bar:${c.truth ? truthColor(c.truth.f) : unknownTruthColor()};opacity:${c.truth ? (0.35 + 0.65 * c.truth.c).toFixed(2) : '0.6'}"
                  title=${c.truth ? `f=${c.truth.f.toFixed(2)} c=${c.truth.c.toFixed(2)}` : 'No truth value'}></span>
                ${glyphSpan(claimGlyphId(c), glyphMeta(claimGlyphId(c)).label)}
                <button data-action="inspect-claim" @click=${() => {
                  $focusStack.set(focus.concept(c.term));
                  send({ type: 'knowledge.claim', term: c.term });
                }}>${c.term}</button>
                <span class="mono">${c.truth ? `f=${c.truth.f.toFixed(2)} c=${c.truth.c.toFixed(2)}` : `${glyphText('unknown')} no truth`}</span>
              </div>`
              )}
              ${
                slice.hidden > 0
                  ? html`<button data-action="claims-more" @click=${() => (this.shownClaims = slice.next)}>Show ${slice.hidden} more</button>`
                  : ''
              }`;
            })()}`
            : ''
          }
          ${
            claim
              ? html`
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
              ${
                this.verification
                  ? this.verification.ok
                    ? html`<div class="verify-result ok" data-action="verification-result">${glyphText('verified')} ${this.verification.summary}</div>`
                    : html`<div class="verify-result fail" data-action="verification-result">${glyphText('invalid')} ${this.verification.summary}</div>`
                  : ''
              }
            </div>
          `
              : ''
          }
          ${
            audit.length
              ? html`<h3>Audit (${audit.length})</h3>
          ${(() => {
            const slice = visibleRows([...audit].reverse(), this.shownAudit);
            return html`${slice.items.map(
              (entry) => html`<div class="row" data-action="audit-row" data-audit-id=${entry.id}>
              <span class="bar" style="--bar:${auditBarVar(entry.action)}" title=${entry.action} aria-hidden="true"></span>
              <span class="status">${entry.action}</span>
              <span class="id">${entry.term}</span>
              ${entry.detail ? html`<span class="warn">${entry.detail}</span>` : ''}
              ${
                entry.undone
                  ? entry.undoable
                    ? html`<span class="muted">undone</span><button data-action="audit-redo" @click=${() => send({ type: 'knowledge.redo', id: entry.id })}>Redo</button>`
                    : html`<span class="muted">undone</span>`
                  : entry.undoable
                    ? html`<button data-action="audit-undo" @click=${() => send({ type: 'knowledge.undo', id: entry.id })}>Undo</button>`
                    : ''
              }
            </div>`
            )}
          ${
            slice.hidden > 0
              ? html`<button data-action="audit-more" @click=${() => (this.shownAudit = slice.next)}>Show ${slice.hidden} more</button>`
              : ''
          }`;
          })()}`
              : nothing
          }
        `
            : ''
        }
        ${
          this.tab === 'memory'
            ? html`
          <h3>Memory documents ${budget.maxChars ? `(${budget.usedChars ?? 0}/${budget.maxChars} chars)` : ''}</h3>
          ${budget.overflow ? html`<p class="warn" data-action="memory-overflow">Budget exceeded — projection includes paths only.</p>` : ''}
          ${files.length === 0 ? html`<p class="muted">No memory documents.</p>` : ''}
          ${(() => {
            const slice = visibleRows(files, this.shownFiles);
            return html`${slice.items.map(
              (f) => html`<div class="row" data-memory=${f.path}>
                <button data-action="read-memory" @click=${() => send({ type: 'memory.read', path: f.path })}>${f.path}</button>
                <span class="muted">${f.chars} chars</span>
              </div>`
            )}
            ${
              slice.hidden > 0
                ? html`<button data-action="files-more" @click=${() => (this.shownFiles = slice.next)}>Show ${slice.hidden} more</button>`
                : ''
            }`;
          })()}
          ${
            content
              ? html`
            <textarea data-action="memory-editor" .value=${this.draft || content.content}
              @input=${(e: Event) => {
                this.draft = (e.target as HTMLTextAreaElement).value;
              }}></textarea>
            <button data-action="save-memory" @click=${() => {
              send({
                type: 'memory.write',
                path: content.path,
                content: this.draft || content.content,
              });
              this.draft = '';
            }}>Save ${content.path}</button>
          `
              : html`<p class="muted">Select a document to edit.</p>`
          }
        `
            : ''
        }
        ${
          this.tab === 'context'
            ? html`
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
            ${
              slice.hidden > 0
                ? html`<button data-action="sections-more" @click=${() => (this.shownSections = slice.next)}>Show ${slice.hidden} more</button>`
                : ''
            }`;
          })()}
        `
            : ''
        }
        ${
          this.tab === 'metta'
            ? html`
          <h3>MeTTa space</h3>
          <div class="toolbar">
            <input aria-label="MeTTa query" data-action="metta-input" placeholder="Filter atoms or evaluate (+ 2 2)"
              .value=${this.mettaDraft} @input=${(e: Event) => {
                this.mettaDraft = (e.target as HTMLInputElement).value;
              }}
              @keydown=${(e: KeyboardEvent) => {
                if (e.key === 'Enter')
                  send({ type: 'knowledge.metta.query', query: this.mettaDraft });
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
            ${
              slice.hidden > 0
                ? html`<button data-action="atoms-more" @click=${() => (this.shownAtoms = slice.next)}>Show ${slice.hidden} more</button>`
                : ''
            }`;
          })()}
        `
            : ''
        }
        ${
          this.tab === 'proofs'
            ? html`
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
            </div>`
            )}
            ${
              slice.hidden > 0
                ? html`<button data-action="proofs-more" @click=${() => (this.shownProofs = slice.next)}>Show ${slice.hidden} more</button>`
                : ''
            }`;
          })()}
        `
            : ''
        }
        ${
          this.tab === 'notebook'
            ? html`
          <h3>Notebook &amp; export</h3>
          ${artifactList.length === 0 ? html`<p class="muted">No artifacts available.</p>` : ''}
          ${(() => {
            const slice = visibleRows(artifactList, this.shownArtifacts);
            return html`${slice.items.map(
              (a) => html`<div class="row" data-artifact=${a.id}>
              <button data-action="read-artifact" @click=${() => send({ type: 'artifacts.read', id: a.id })}>${a.title}</button>
              <span class="muted">${a.format}${a.size !== undefined ? ` · ${a.size} chars` : ''}</span>
            </div>`
            )}
            ${
              slice.hidden > 0
                ? html`<button data-action="artifacts-more" @click=${() => (this.shownArtifacts = slice.next)}>Show ${slice.hidden} more</button>`
                : ''
            }`;
          })()}
          <div class="toolbar">
            <button data-action="export-markdown" @click=${() => send({ type: 'artifacts.export', format: 'markdown' })}>Export Markdown</button>
            <button data-action="export-mermaid" @click=${() => send({ type: 'artifacts.export', format: 'mermaid' })}>Export Mermaid</button>
            <button data-action="export-narsese" @click=${() => send({ type: 'artifacts.export', format: 'narsese' })}>Export Narsese</button>
            <button data-action="create-share" @click=${() => send({ type: 'share.create', title: 'Notebook brief' })}>Share link</button>
          </div>
          ${artifact ? html`<pre data-action="artifact-content">${artifact.content}</pre>` : ''}
          ${
            exported
              ? html`
            <h4>${exported.filename}</h4>
            <pre data-action="artifact-export">${exported.content}</pre>
            <button data-action="download-export" @click=${() => {
              const blob = new Blob([exported.content], { type: 'text/plain' });
              const link = document.createElement('a');
              link.href = URL.createObjectURL(blob);
              link.download = exported.filename;
              link.click();
              URL.revokeObjectURL(link.href);
            }}>Download</button>
          `
              : ''
          }
          ${
            share
              ? html`<div class="row" data-action="share-url">
            <span class="mono">${share}</span>
            <button data-action="copy-share" @click=${() => void navigator.clipboard?.writeText(share)}>Copy</button>
          </div>`
              : ''
          }
        `
            : ''
        }
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-knowledge-panel': KnowledgePanel;
  }
}
