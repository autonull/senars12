/**
 * Capability browser (I4) — `/v1/capabilities` (health per mounted
 * capability, same source as `/ready`) and `/v1/tools/*` (list/initialize/
 * execute against the tenant tool registry).
 */
import { html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import '../primitives/empty-state';
import { api, errorMessage, jsonText, panelStyles, parseJson } from './studio-api';

interface CapabilityHealth {
  name: string;
  healthy: boolean;
  message?: string;
}

interface ToolInfo {
  name: string;
  description?: string;
  [k: string]: unknown;
}

@customElement('s-capability-browser')
export class SCapabilityBrowser extends SurfaceComponent {
  static override styles = panelStyles;
  @state() private capabilities: CapabilityHealth[] = [];
  @state() private tools: ToolInfo[] = [];
  @state() private toolsError = '';
  @state() private error = '';
  @state() private loaded = false;
  @state() private selectedTool = '';
  @state() private argsText = '{}';
  @state() private result: unknown = null;

  override connectedCallback(): void {
    super.connectedCallback();
    void this.refresh();
  }

  protected override surfaceState() {
    return this.loaded ? 'ready' : 'loading';
  }

  protected override surfaceApi() {
    return { capabilities: () => this.capabilities, tools: () => this.tools, refresh: () => this.refresh() };
  }

  private async call<T>(run: () => Promise<T>, onError?: (m: string) => void): Promise<T | undefined> {
    try {
      return await run();
    } catch (e) {
      (onError ?? ((m) => { this.error = m; }))(errorMessage(e));
      return undefined;
    }
  }

  private async refresh(): Promise<void> {
    this.error = '';
    const caps = await this.call(() => api<{ capabilities: CapabilityHealth[] }>('/v1/capabilities'));
    if (caps) this.capabilities = caps.capabilities ?? [];
    this.toolsError = '';
    const tools = await this.call(() => api<{ tools: ToolInfo[] }>('/v1/tools/list'), (m) => (this.toolsError = m));
    this.tools = tools?.tools ?? [];
    this.selectedTool = this.tools[0]?.name ?? this.selectedTool;
    this.loaded = true;
    this.requestUpdate();
  }

  private async initializeTools(): Promise<void> {
    if ((await this.call(() => api('/v1/tools/initialize', { method: 'POST', body: '{}' }))) !== undefined) await this.refresh();
  }

  private async execute(): Promise<void> {
    const args = await this.call(async () => parseJson(this.argsText));
    if (args === undefined || !this.selectedTool) return;
    this.result = await this.call(() =>
      api('/v1/tools/execute', { method: 'POST', body: JSON.stringify({ name: this.selectedTool, args }) })
    );
    this.requestUpdate();
  }

  protected override renderLoading() {
    return html`<div class="body muted">Loading capabilities…</div>`;
  }

  protected override renderBody() {
    const healthy = this.capabilities.filter((c) => c.healthy).length;
    return html`
      <div class="head"><strong>Capabilities</strong><span class="muted">${healthy}/${this.capabilities.length} healthy</span>
        <button class="btn" @click=${() => void this.refresh()}>Refresh</button>
      </div>
      <div class="body">
        ${this.error ? html`<div class="err">${this.error}</div>` : nothing}
        ${this.capabilities.length === 0
          ? html`<s-empty-state
              icon="tool"
              heading="No capabilities reported"
              description="Refresh to ask the server which capabilities are mounted."
            ><button slot="action" class="btn" @click=${() => void this.refresh()}>Refresh</button></s-empty-state>`
          : html`<table><tr><th>Capability</th><th>Health</th><th>Message</th></tr>
              ${this.capabilities.map((c) => html`<tr><td>${c.name}</td><td class=${c.healthy ? 'ok' : 'err'}>${c.healthy ? 'healthy' : 'unhealthy'}</td><td>${c.message ?? ''}</td></tr>`)}</table>`}
        <h4>Tools</h4>
        ${this.toolsError ? html`<div class="err">${this.toolsError} <button class="btn" @click=${() => void this.initializeTools()}>Initialize tools</button></div>` : nothing}
        ${this.tools.length === 0
          ? this.toolsError
            ? nothing
            : html`<s-empty-state
                icon="tool"
                heading="No tools registered"
                description="Initialize the tool registry to make tools available for execution."
              ><button slot="action" class="btn" @click=${() => void this.initializeTools()}>Initialize tools</button></s-empty-state>`
          : html`
              <select @change=${(e: Event) => (this.selectedTool = (e.target as HTMLSelectElement).value)} aria-label="Tool">
                ${this.tools.map((t) => html`<option value=${t.name} ?selected=${this.selectedTool === t.name}>${t.name}</option>`)}
              </select>
              <textarea .value=${this.argsText} @input=${(e: Event) => (this.argsText = (e.target as HTMLTextAreaElement).value)} aria-label="Tool args JSON"></textarea>
              <button class="btn" @click=${() => void this.execute()}>Execute</button>`}
        ${this.result !== null && this.result !== undefined ? html`<pre>${jsonText(this.result)}</pre>` : nothing}
      </div>`;
  }
}

defineSurface(
  { id: 'capability-browser', title: 'Capability Browser', group: 'studio', a11y: { role: 'region' }, capability: 'uiControl', placement: 'panel' },
  SCapabilityBrowser
);

declare global {
  interface HTMLElementTagNameMap {
    's-capability-browser': SCapabilityBrowser;
  }
}
