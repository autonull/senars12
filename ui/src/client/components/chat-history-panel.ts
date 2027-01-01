import type { ChatMessage } from '@senars/core';
import DOMPurify from 'dompurify';
import { css, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { classMap } from 'lit/directives/class-map.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { marked } from 'marked';
import { Announcer } from '../core/announcer';
import {
  $chatMessages,
  $cognitiveEvents,
  $focus,
  $focusTerm,
  $streamingDelta,
  $workspaceGraph,
  BaseComponent,
  claimId,
  type SemanticBlock,
  currentDerivationRecord,
  type DerivationRecordData,
  type DerivationVerification,
  eventBus,
  send,
  tracePayloadOf,
  verifyDerivationRecord,
} from '../core/index';
import { focus, focusRefId } from '../framework/coordinates';
import { $focusStack, setWorkspaceFocus } from '../kernel/state';
import { glyphText } from '../utils/glyph-registry';
import { truthColor } from '../utils/theme';

@customElement('chat-history-panel')
export class ChatHistoryPanel extends BaseComponent {
  static override styles = css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
    }
    .chat-scroll {
      flex: 1;
      overflow-y: auto;
      padding: var(--spacing-scale-2);
      display: flex;
      flex-direction: column;
      gap: var(--spacing-scale-3);
    }
    .chat-scroll::-webkit-scrollbar {
      width: 4px;
    }
    .chat-scroll::-webkit-scrollbar-thumb {
      background: var(--colors-semantic-border-default);
      border-radius: 2px;
    }

    .message {
      display: flex;
      flex-direction: column;
      gap: var(--spacing-scale-1);
      animation: fadeIn var(--motion-durations-fast, 200ms) ease;
    }
    @keyframes fadeIn {
      from {
        opacity: 0;
        transform: translateY(4px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }
    .msg-header {
      display: flex;
      align-items: center;
      gap: var(--spacing-scale-2);
      font-size: var(--typography-scale-xs);
      color: var(--colors-semantic-text-muted);
    }
    .msg-role {
      font-family: var(--typography-fontFamilies-data);
      text-transform: uppercase;
      font-weight: var(--typography-fontWeights-semibold);
      letter-spacing: 0.05em;
    }
    .msg-time {
      font-family: var(--typography-fontFamilies-data);
      font-size: 0.6rem;
    }
    .truth-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 1px 6px;
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: 999px;
      font-family: var(--typography-fontFamilies-data);
      font-size: 0.65rem;
      color: var(--colors-semantic-text-secondary);
      font-variant-numeric: tabular-nums;
    }
    .truth-chip::before {
      content: '';
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--truth-color, currentColor);
    }
    .derivation {
      font-size: var(--typography-scale-xs);
    }
    .derivation summary {
      display: inline-flex;
      align-items: center;
      gap: var(--spacing-scale-2);
      min-height: 28px;
      cursor: pointer;
      color: var(--colors-semantic-accent-primary);
      list-style: none;
    }
    .derivation summary::-webkit-details-marker {
      display: none;
    }
    .derivation summary:focus-visible {
      outline: 2px solid var(--colors-semantic-border-focus);
      outline-offset: 2px;
    }
    .proof-steps {
      margin: var(--spacing-scale-2) 0;
      padding-left: var(--spacing-scale-4);
      display: flex;
      flex-direction: column;
      gap: var(--spacing-scale-1);
      font-family: var(--typography-fontFamilies-data);
      color: var(--colors-semantic-text-secondary);
    }
    .proof-step .rule {
      color: var(--colors-semantic-accent-primary);
    }
    .proof-step .step-truth {
      color: var(--colors-semantic-text-muted);
      white-space: nowrap;
    }
    .trace-btn {
      background: var(--colors-semantic-accent-primary);
      border: 1px solid var(--colors-semantic-accent-primary);
      color: var(--colors-semantic-text-on-accent);
      border-radius: var(--borderRadius-component-button);
      min-height: 28px;
      padding: 0 var(--spacing-scale-2);
      cursor: pointer;
      font-family: var(--typography-fontFamilies-ui);
      font-size: var(--typography-scale-xs);
    }
    .trace-btn:focus-visible {
      outline: 2px solid var(--colors-semantic-border-focus);
      outline-offset: 2px;
    }
    .verify-btns { display: flex; gap: var(--spacing-scale-2); align-items: center; flex-wrap: wrap; }
    .verify-ok { color: var(--colors-epistemic-verified-primary); font-size: var(--typography-scale-xs); font-weight: var(--typography-fontWeights-semibold); }
    .verify-fail { color: var(--colors-primitive-error); font-size: var(--typography-scale-xs); font-weight: var(--typography-fontWeights-semibold); }
    .verify-errors { margin: var(--spacing-scale-1) 0 0; padding-left: var(--spacing-scale-4); color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs); }
    .claim-card {
      display: flex; flex-wrap: wrap; align-items: center; gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-2) var(--spacing-scale-3);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-left: 3px solid var(--truth-color, var(--colors-semantic-border-default));
      border-radius: var(--borderRadius-component-panel);
      background: var(--colors-semantic-bg-panel-solid);
      font-size: var(--typography-scale-xs);
      color: var(--colors-semantic-text-secondary);
    }
    .claim-card .claim-term {
      font-family: var(--typography-fontFamilies-data);
      color: var(--colors-semantic-text-primary);
      min-width: 0;
    }
    .claim-card .claim-source { color: var(--colors-semantic-text-muted); }
    .msg-body {
      font-family: var(--typography-fontFamilies-ui);
      font-size: var(--typography-scale-sm);
      line-height: 1.6;
      color: var(--colors-semantic-text-primary);
      white-space: pre-wrap;
      word-break: break-word;
    }
    .msg-body.user {
      color: var(--colors-semantic-accent-primary);
    }
    .msg-body.system {
      color: var(--colors-semantic-text-muted);
      font-family: var(--typography-fontFamilies-data);
      font-size: 0.65rem;
    }
    .msg-body.agent {
      background: var(--colors-semantic-bg-panel);
      border: 1px solid var(--colors-semantic-border-subtle);
      border-radius: var(--borderRadius-component-panel);
      padding: var(--spacing-scale-3);
    }
    .msg-body.agent :first-child {
      margin-top: 0;
    }
    .msg-body.agent :last-child {
      margin-bottom: 0;
    }
    .msg-body.agent p {
      margin: 0.5em 0;
    }
    .msg-body.agent code {
      background: var(--colors-semantic-bg-base);
      padding: 1px 4px;
      border-radius: 3px;
      font-family: var(--typography-fontFamilies-data);
      font-size: 0.75rem;
    }
    .msg-body.agent pre code {
      display: block;
      padding: var(--spacing-scale-3);
      overflow-x: auto;
    }
    .msg-body.agent ul,
    .msg-body.agent ol {
      padding-left: var(--spacing-scale-4);
    }
    .msg-body.agent table {
      border-collapse: collapse;
      display: block;
      overflow-x: auto;
      max-width: 100%;
      font-size: var(--typography-scale-xs);
    }
    .msg-body.agent th,
    .msg-body.agent td {
      border: 1px solid var(--colors-semantic-border-subtle);
      padding: var(--spacing-scale-1) var(--spacing-scale-2);
      text-align: left;
    }
    .msg-body.agent th {
      background: var(--colors-semantic-bg-panel-hover);
      color: var(--colors-semantic-text-primary);
    }

    .msg-actions {
      display: flex;
      flex-wrap: wrap;
      gap: var(--spacing-scale-1);
      opacity: 0.8;
      transition: var(--transitions-fast);
    }
    .message:hover .msg-actions,
    .message:focus-within .msg-actions {
      opacity: 1;
    }
    @media (hover: none) {
      .msg-actions { opacity: 1; }
    }
    .msg-actions button {
      background: transparent;
      border: 1px solid var(--colors-semantic-border-subtle);
      color: var(--colors-semantic-text-secondary);
      min-height: 28px;
      padding: 0 var(--spacing-scale-2);
      font-size: var(--typography-scale-xs);
      border-radius: var(--borderRadius-component-button);
      cursor: pointer;
      font-family: var(--typography-fontFamilies-ui);
      transition: var(--transitions-fast);
    }
    .msg-actions button:hover {
      border-color: var(--colors-semantic-accent-primary);
      color: var(--colors-semantic-accent-primary);
    }
    .msg-actions button:focus-visible {
      outline: 2px solid var(--colors-semantic-border-focus);
      outline-offset: 2px;
    }

    .streaming {
      position: relative;
    }
    .streaming::after {
      content: '▊';
      animation: blink var(--motion-durations-slow, 800ms) step-end infinite;
      color: var(--colors-semantic-accent-primary);
    }
    @keyframes blink {
      50% {
        opacity: 0;
      }
    }

    .empty {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
    }
    .divider {
      display: flex;
      align-items: center;
      gap: var(--spacing-scale-3);
      color: var(--colors-semantic-text-muted);
      font-size: 0.6rem;
      padding: var(--spacing-scale-1) 0;
    }
    .divider-line {
      flex: 1;
      height: 1px;
      background: var(--colors-semantic-border-subtle);
    }

    .focus-btn {
      background: none;
      border: none;
      min-height: 28px;
      padding: 0 var(--spacing-scale-1);
      font: inherit;
      font-size: var(--typography-scale-xs);
      cursor: pointer;
      color: var(--colors-semantic-accent-primary);
      text-decoration: underline;
      text-decoration-style: dotted;
      transition: var(--transitions-fast);
    }
    .focus-btn:hover {
      color: var(--colors-semantic-accent-primary-dim);
    }
    .focus-btn:focus-visible {
      outline: 2px solid var(--colors-semantic-border-focus);
      outline-offset: 2px;
    }
  `;
  @state() private autoScroll = true;
  @state() private verification: ({ derivationId: string } & DerivationVerification) | null = null;

  override connectedCallback() {
    super.connectedCallback();
    this.watch($chatMessages);
    this.watch($streamingDelta);
    this.watch($cognitiveEvents);
    this.watch($workspaceGraph);
  }

  override updated() {
    if (this.autoScroll) this.scrollToBottom();
  }

  override render() {
    const messages = $chatMessages.get();
    const streaming = $streamingDelta.get();
    const hasContent = messages.length > 0 || streaming;
    const derivation = currentDerivationRecord($cognitiveEvents.get(), messages);
    const lastAgentId = [...messages].reverse().find((msg) => msg.role === 'agent')?.id;

    if (!hasContent) {
      return html`
        <div class="empty">
          <s-empty-state
            icon="chat"
            heading="No messages"
            description="Ask a question to start a conversation"
            size="sm"
          ></s-empty-state>
        </div>`;
    }

    return html`
      <div class="chat-scroll" @scroll=${this.handleScroll}>
        ${messages.map((msg, i) => {
          const prev = i > 0 ? messages[i - 1] : null;
          const prevDay = prev ? new Date(prev.timestamp).toDateString() : null;
          const curDay = new Date(msg.timestamp).toDateString();
          const showDivider = prevDay && prevDay !== curDay;
          return html`
            ${showDivider ? html`<div class="divider"><span class="divider-line"></span>${curDay}</div>` : ''}
            ${this.renderMessage(msg, msg.id === lastAgentId ? derivation : undefined)}`;
        })}
        ${
          streaming
            ? html`
          <div class="message streaming">
            <div class="msg-header">
              <span class="msg-role">agent</span>
              <span class="msg-time">streaming</span>
            </div>
            <div class="msg-body agent">${streaming}</div>
          </div>
        `
            : ''
        }
      </div>`;
  }

  private scrollToBottom() {
    requestAnimationFrame(() => {
      const scroll = this.shadowRoot?.querySelector('.chat-scroll');
      if (scroll) scroll.scrollTop = scroll.scrollHeight;
    });
  }

  private handleScroll(e: Event) {
    const el = e.target as HTMLElement;
    this.autoScroll = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
  }

  private formatTime(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  private renderMarkdown(content: string): string {
    const raw = marked.parse(content, { async: false }) as string;
    return DOMPurify.sanitize(raw);
  }

  private focusTerm(term: string) {
    $focusTerm.set(term);
    send({ type: 'focus.set', term });
  }

  private async copyMessage(msg: ChatMessage) {
    try {
      await navigator.clipboard.writeText(msg.content);
      Announcer.getInstance().announce('Message copied');
    } catch (error) {
      console.warn('[chat] clipboard unavailable', error);
      Announcer.getInstance().announce('Copy unavailable', 'assertive');
    }
  }

  private regenerate(msg: ChatMessage) {
    send({ type: 'chat.user', content: msg.content });
  }

  private answerRef(msg: ChatMessage): string | undefined {
    return msg.term ?? $workspaceGraph.get().focus ?? focusRefId($focus.get());
  }

  private why(msg: ChatMessage): void {
    eventBus.emit('overlay:open', { id: 'explain', ref: this.answerRef(msg) });
  }

  private showInGraph(msg: ChatMessage): void {
    const ref = this.answerRef(msg);
    if (!ref) return;
    setWorkspaceFocus(ref);
    $focusStack.set(focus.concept(ref));
  }

  private async verifyDerivation(record: DerivationRecordData): Promise<void> {
    const result = await verifyDerivationRecord(record);
    this.verification = { derivationId: record.derivationId, ...result };
    Announcer.getInstance().announce(
      result.ok ? 'Derivation verified' : 'Derivation verification failed',
      result.ok ? 'polite' : 'assertive'
    );
  }

  private traceDerivation(record: DerivationRecordData): void {
    eventBus.emit('derivation:trace', tracePayloadOf(record));
    Announcer.getInstance().announce('Derivation trace shown in the graph');
  }

  private renderDerivation(record: DerivationRecordData): unknown {
    const { finalTruth, steps } = record;
    return html`
      <details class="derivation" data-action="derivation-proof">
        <summary>
          <span class="truth-chip" style="--truth-color:${truthColor(finalTruth.frequency)}">
            f ${finalTruth.frequency.toFixed(2)} · c ${finalTruth.confidence.toFixed(2)}
          </span>
          <span>Proof · ${steps.length} ${steps.length === 1 ? 'step' : 'steps'}</span>
        </summary>
        <ol class="proof-steps">
          ${steps.map(
            (step) => html`<li class="proof-step" data-rule=${step.ruleId}>
              <span>${step.premises.join(' + ')}</span>
              <span class="rule">── ${step.ruleId} ──▶</span>
              <span>${step.conclusion}</span>
              <span class="step-truth">[f=${step.truth.frequency.toFixed(2)} c=${step.truth.confidence.toFixed(2)}]</span>
            </li>`
          )}
        </ol>
        <div class="verify-btns">
          <button class="trace-btn" data-action="trace-derivation"
            title="Visualize this derivation in the graph"
            @click=${() => this.traceDerivation(record)}>Trace in graph</button>
          <button class="trace-btn" data-action="verify-derivation"
            title="Re-run the standalone verifier on this proof in your browser"
            @click=${() => void this.verifyDerivation(record)}>Verify proof</button>
          ${
            this.verification?.derivationId === record.derivationId
              ? this.verification.ok
                ? html`<span class="verify-ok" data-action="verification-result">${glyphText('verified')} ${this.verification.summary}</span>`
                : html`<span class="verify-fail" data-action="verification-result">${glyphText('invalid')} ${this.verification.summary}</span>`
              : ''
          }
        </div>
        ${
          this.verification?.derivationId === record.derivationId && !this.verification.ok && this.verification.errors.length
            ? html`<ul class="verify-errors">${this.verification.errors.slice(0, 3).map((e) => html`<li>${e}</li>`)}</ul>`
            : ''
        }
      </details>`;
  }

  private claimFor(msg: ChatMessage): SemanticBlock | undefined {
    const term = msg.term;
    if (!term) return undefined;
    const graph = $workspaceGraph.get();
    const direct = graph.blocks.get(claimId(term));
    if (direct?.kind === 'claim') return direct;
    return [...graph.blocks.values()].find(
      (block) => block.kind === 'claim' && (block.id === term || block.title === term || block.text === term)
    );
  }

  private renderClaimCard(block: SemanticBlock): unknown {
    const sourceGlyph: Record<string, string> = {
      reasoner: glyphText('nal'),
      lm: glyphText('lm'),
      user: glyphText('human'),
      tool: glyphText('perceived'),
      system: glyphText('peer'),
    };
    const uncertainty = block.uncertainty;
    const term = block.title ?? block.text ?? block.id;
    return html`
      <div
        class="claim-card"
        data-action="claim-card"
        data-claim=${block.id}
        style="--truth-color:${uncertainty ? truthColor(uncertainty.frequency) : 'var(--colors-epistemic-unknown-primary)'}"
      >
        <span>${glyphText('belief')}</span>
        <span class="claim-term">${term}</span>
        ${
          uncertainty
            ? html`<span class="truth-chip">f ${uncertainty.frequency.toFixed(2)} · c ${uncertainty.confidence.toFixed(2)}</span>`
            : html`<span class="claim-source">${glyphText('unknown')} truth unknown</span>`
        }
        <span class="claim-source">${sourceGlyph[block.createdBy] ?? glyphText('unknown')} ${block.createdBy}</span>
      </div>`;
  }

  private renderMessage(msg: ChatMessage, derivation?: DerivationRecordData): unknown {
    const isAgent = msg.role === 'agent';
    const content = isAgent ? this.renderMarkdown(msg.content) : msg.content;
    const focusTerm = msg.term;
    const hasFocusTerm = !!focusTerm;
    const claim = isAgent ? this.claimFor(msg) : undefined;

    return html`
      <div class="message">
        <div class="msg-header">
          <span class="msg-role">${msg.role}</span>
          <span class="msg-time">${this.formatTime(msg.timestamp)}</span>
          ${
            isAgent && msg.truth
              ? html`<span class="truth-chip" title="Truth value"
                  style="--truth-color:${truthColor(msg.truth.frequency)}"
                >f ${msg.truth.frequency.toFixed(2)} · c ${msg.truth.confidence.toFixed(2)}</span>`
              : ''
          }
          ${
            hasFocusTerm
              ? html`
            <button class="focus-btn" data-action="focus-term" title="Focus @${msg.term}"
              @click=${() => this.focusTerm(msg.term!)}>@${msg.term}</button>
          `
              : ''
          }
        </div>
        <div class="msg-body ${classMap({ [msg.role]: true })}">
          ${isAgent ? unsafeHTML(content) : content}
        </div>
        ${claim ? this.renderClaimCard(claim) : ''}
        ${isAgent && derivation ? this.renderDerivation(derivation) : ''}
        <div class="msg-actions">
          <button @click=${() => this.copyMessage(msg)} title="Copy">Copy</button>
          ${
            isAgent
              ? html`
            <button data-action="why" @click=${() => this.why(msg)} title="Explain this answer">Why?</button>
            <button data-action="show-in-graph" @click=${() => this.showInGraph(msg)} title="Show in Knowledge graph">Show in graph</button>
            <button @click=${() => this.regenerate(msg)} title="Regenerate">Regenerate</button>`
              : ''
          }
        </div>
      </div>`;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'chat-history-panel': ChatHistoryPanel;
  }
}
