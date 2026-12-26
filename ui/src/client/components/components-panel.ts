import { css, html, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { BaseComponent } from '../core/base-component';
import { send } from '../core/index';
import {
  $agentBootstrap,
  $agentComponentSource,
  $agentComponentTest,
  $agentComponents,
  $channels,
  $connections,
} from '../core/store';

@customElement('s-components-panel')
export class ComponentsPanel extends BaseComponent {
  static override styles = css`
    :host { display: block; padding: var(--spacing-scale-4); color: var(--colors-semantic-text-primary); font-size: var(--typography-scale-sm); }
    h2 { margin: 0 0 var(--spacing-scale-2); font-size: var(--typography-scale-lg); }
    .row {
      display: flex; align-items: center; flex-wrap: wrap; gap: var(--spacing-scale-2);
      padding: var(--spacing-scale-2) var(--spacing-scale-3);
      border-bottom: 1px solid var(--colors-semantic-border-subtle);
    }
    .row:hover { background: var(--colors-semantic-bg-panel-hover); }
    .id { font-family: var(--typography-fontFamilies-data, monospace); }
    .error { color: var(--colors-semantic-status-disconnected); }
    .caps { color: var(--colors-semantic-text-muted); }
    button {
      min-height: 26px; padding: 0 var(--spacing-scale-3);
      background: var(--colors-semantic-bg-base); color: var(--colors-semantic-text-secondary);
      cursor: pointer; font: inherit;
      border: 1px solid var(--colors-semantic-border-subtle); border-radius: 999px;
    }
    button:hover { color: var(--colors-semantic-text-primary); border-color: var(--colors-semantic-border-default); }
    pre {
      margin: 8px 0; padding: 8px; max-height: 220px; overflow: auto;
      background: var(--colors-semantic-bg-base); border-radius: 4px;
    }
    .toolbar { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; }
    .state { font-family: var(--typography-fontFamilies-data, monospace); }
  `;

  @state() private open = false;

  override connectedCallback(): void {
    super.connectedCallback();
    this.watch($agentComponents);
    this.watch($agentComponentSource);
    this.watch($agentComponentTest);
    this.watch($connections);
    this.watch($channels);
    this.watch($agentBootstrap);
    send({ type: 'components.list' });
    send({ type: 'connections.list' });
  }

  show(): void {
    if (this.open) return;
    this.open = true;
    send({ type: 'components.list' });
    send({ type: 'connections.list' });
  }

  toggle(): void {
    this.open = !this.open;
    if (this.open) {
      send({ type: 'components.list' });
      send({ type: 'connections.list' });
    }
  }

  protected override render(): TemplateResult {
    if (!this.open) return html``;
    const components = $agentComponents.get();
    const source = $agentComponentSource.get();
    const test = $agentComponentTest.get();
    const connections = $connections.get();
    const channels = $channels.get();
    const bootstrap = $agentBootstrap.get();
    const toggleConnection = (id: string, enabled: boolean) =>
      id.startsWith('channels/')
        ? send({ type: 'components.setEnabled', id, enabled })
        : send({ type: 'connections.configure', id, enabled });
    return html`
      <div class="toolbar">
        <h2>Components (${components.length})</h2>
        <button data-action="components-refresh" @click=${() => {
          send({ type: 'components.list' });
          send({ type: 'connections.list' });
        }}>Refresh</button>
        <button data-action="components-bootstrap" @click=${() => send({ type: 'agent.bootstrap' })}>Bootstrap tools</button>
        <button data-action="components-close" @click=${() => this.toggle()}>Close</button>
      </div>
      ${bootstrap ? html`<div class="row" data-action="bootstrap-result">
        <span>Generated: ${bootstrap.generated.join(', ') || 'none'}</span>
        <span>Executed: ${bootstrap.executed.join(', ') || 'none'}</span>
        ${bootstrap.errors.length ? html`<span class="error">${bootstrap.errors.join(' · ')}</span>` : ''}
      </div>` : ''}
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
      <h2>Connections &amp; Channels (${connections.length + channels.length})</h2>
      ${connections.length + channels.length === 0 ? html`<p>No connections or channels configured.</p>` : ''}
      ${connections.map(
        (c) => html`<div class="row" data-connection=${c.id}>
          <span class="id">${c.id}</span>
          <span class="state">${c.state}</span>
          <span class="caps">${c.type} · ${c.messageCount} msgs · ${c.errorCount} errors${c.error ? ` · ${c.error}` : ''}</span>
          <button data-action="connection-toggle" @click=${() => toggleConnection(c.id, !c.enabled)}>
            ${c.enabled ? 'Disable' : 'Enable'}
          </button>
        </div>`
      )}
      ${channels.map(
        (c) => html`<div class="row" data-channel=${c.id}>
          <span class="id">${c.id}</span>
          <span class="state">${c.enabled ? 'enabled' : 'disabled'}</span>
          ${c.error ? html`<span class="error">${c.error}</span>` : ''}
          <button data-action="channel-toggle" @click=${() => toggleConnection(c.id, !c.enabled)}>
            ${c.enabled ? 'Disable' : 'Enable'}
          </button>
        </div>`
      )}
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    's-components-panel': ComponentsPanel;
  }
}
