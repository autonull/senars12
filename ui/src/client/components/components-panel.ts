import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { send } from '../core/index';
import {
  $agentComponentSource,
  $agentComponentTest,
  $agentComponents,
} from '../core/store';

@customElement('s-components-panel')
export class ComponentsPanel extends BaseComponent {
  static override styles = css`
    :host { display: block; padding: 12px; color: var(--colors-semantic-text-primary); font-size: 12px; }
    h2 { margin: 0 0 8px; font-size: 14px; }
    .row {
      display: flex; align-items: center; flex-wrap: wrap; gap: 8px;
      padding: 6px 8px; border-bottom: 1px solid var(--colors-semantic-border-subtle);
    }
    .id { font-family: var(--typography-fontFamilies-data, monospace); }
    .error { color: var(--colors-semantic-status-disconnected, #e5534b); }
    .caps { color: var(--colors-semantic-text-muted); }
    button {
      background: var(--colors-semantic-bg-base); color: inherit; cursor: pointer;
      border: 1px solid var(--colors-semantic-border-subtle); border-radius: 4px;
      padding: 2px 6px; font: inherit;
    }
    pre {
      margin: 8px 0; padding: 8px; max-height: 220px; overflow: auto;
      background: var(--colors-semantic-bg-base); border-radius: 4px;
    }
    .toolbar { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
  `;

  @state() private open = false;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($agentComponents);
    this.watch($agentComponentSource);
    this.watch($agentComponentTest);
    send({ type: 'components.list' });
  }

  toggle(): void {
    this.open = !this.open;
    if (this.open) send({ type: 'components.list' });
  }

  protected override render(): TemplateResult {
    if (!this.open) return html``;
    const components = $agentComponents.get();
    const source = $agentComponentSource.get();
    const test = $agentComponentTest.get();
    return html`
      <div class="toolbar">
        <h2>Components (${components.length})</h2>
        <button data-action="components-refresh" @click=${() => send({ type: 'components.list' })}>Refresh</button>
        <button data-action="components-close" @click=${() => this.toggle()}>Close</button>
      </div>
      ${components.length === 0 ? html`<p>No workspace components enabled.</p>` : ''}
      ${components.map(
        (c) => html`<div class="row" data-component=${c.id}>
          <span class="id">${c.id}</span>
          <span>v${c.version}</span>
          <span class="caps">${c.declaredCapabilities.join(', ') || 'no capabilities'}</span>
          ${c.error ? html`<span class="error">${c.error}</span>` : ''}
          <button data-action="toggle" @click=${() => send({ type: 'components.setEnabled', id: c.id, enabled: !c.enabled })}>
            ${c.enabled ? 'Disable' : 'Enable'}
          </button>
          <button data-action="read" @click=${() => send({ type: 'components.read', id: c.id })}>Source / diff</button>
          <button data-action="test" @click=${() => send({ type: 'components.test', id: c.id, input: {} })}>Test</button>
          ${c.version > 1
            ? html`<button data-action="rollback" @click=${() => send({ type: 'components.rollback', id: c.id, version: c.version - 1 })}>Rollback v${c.version - 1}</button>`
            : ''}
        </div>`
      )}
      ${source ? html`<pre data-action="source">${source.previous ? `- ${source.previous}\n+ ` : ''}${source.source}</pre>` : ''}
      ${test ? html`<pre data-action="test-result">${test.ok ? 'OK ' : `ERROR ${test.error ?? ''} `}${JSON.stringify(test.value)}</pre>` : ''}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-components-panel': ComponentsPanel;
  }
}
