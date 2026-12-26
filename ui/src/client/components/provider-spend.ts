import { css, html } from 'lit';
import { customElement } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { $agentStatus } from '../core/store';

@customElement('s-provider-spend')
export class ProviderSpend extends BaseComponent {
  static override styles = css`
    :host { display: block; }
    .spend {
      display: flex; flex-wrap: wrap; gap: var(--spacing-scale-2, 8px);
      padding: var(--spacing-scale-2, 8px) var(--spacing-scale-3, 12px);
      font-family: var(--typography-fontFamilies-data, monospace);
      font-size: var(--typography-scale-xs, 0.7rem);
      color: var(--colors-semantic-text-secondary);
      border-top: 1px solid var(--colors-semantic-border-subtle);
    }
    .muted { color: var(--colors-semantic-text-muted); }
    .warn { color: var(--colors-semantic-accent-amber, #d8a657); }
  `;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($agentStatus);
  }

  protected override render() {
    const spend = $agentStatus.get()?.spend;
    if (!spend) {
      return html`<div class="spend muted" data-action="provider-spend">No model usage yet.</div>`;
    }
    const avg = spend.calls ? Math.round(spend.latencyMs / spend.calls) : 0;
    return html`
      <div class="spend" data-action="provider-spend">
        <span data-action="spend-calls">${spend.calls} calls</span>
        <span data-action="spend-tokens">${spend.tokens} tokens (${spend.inputTokens} in / ${spend.outputTokens} out)</span>
        <span data-action="spend-latency">${avg} ms avg</span>
        ${spend.backupCalls ? html`<span class="warn" data-action="spend-backup">${spend.backupCalls} backup</span>` : ''}
        ${spend.failures ? html`<span class="warn" data-action="spend-failures">${spend.failures} failed</span>` : ''}
        ${spend.provider || spend.model
          ? html`<span class="muted">${spend.provider ?? ''}${spend.model ? ` / ${spend.model}` : ''}</span>`
          : ''}
      </div>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-provider-spend': ProviderSpend;
  }
}
