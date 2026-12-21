/**
 * Kernel budget/admission (I3) — `/v1/kernel/*`: budget/admission status,
 * initialize a runtime, admit a concept.
 */
import { html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import { api, errorMessage, jsonText, panelStyles, parseJson } from './studio-api';

@customElement('s-kernel-panel')
export class SKernelPanel extends SurfaceComponent {
  static override styles = panelStyles;
  @state() private budget: unknown = null;
  @state() private admission: unknown = null;
  @state() private result: unknown = null;
  @state() private error = '';
  @state() private loaded = false;
  @state() private conceptText = '"<bird --> animal>"';
  @state() private source = 'studio';

  override connectedCallback(): void {
    super.connectedCallback();
    void this.refresh();
  }

  protected override surfaceState() {
    return this.loaded ? 'ready' : 'loading';
  }

  protected override surfaceApi() {
    return { budget: () => this.budget, admission: () => this.admission, refresh: () => this.refresh() };
  }

  private async call(run: () => Promise<unknown>): Promise<unknown> {
    try {
      this.error = '';
      return await run();
    } catch (e) {
      this.error = errorMessage(e);
      return undefined;
    }
  }

  private async refresh(): Promise<void> {
    this.budget = await this.call(() => api('/v1/kernel/budget'));
    this.admission = await this.call(() => api('/v1/kernel/admission'));
    this.loaded = true;
    this.requestUpdate();
  }

  private async initialize(): Promise<void> {
    if ((await this.call(() => api('/v1/kernel/initialize', { method: 'POST', body: '{}' }))) !== undefined) await this.refresh();
  }

  private async admit(): Promise<void> {
    const concept = await this.call(async () => parseJson(this.conceptText));
    if (concept === undefined) return;
    this.result = await this.call(() =>
      api('/v1/kernel/admit', { method: 'POST', body: JSON.stringify({ concept, source: this.source }) })
    );
    this.requestUpdate();
  }

  protected override renderLoading() {
    return html`<div class="body muted">Loading kernel…</div>`;
  }

  protected override renderBody() {
    return html`
      <div class="head"><strong>Kernel</strong>
        <button class="btn" @click=${() => void this.refresh()}>Refresh</button>
        <button class="btn" @click=${() => void this.initialize()}>Initialize</button>
      </div>
      <div class="body">
        ${this.error ? html`<div class="err">${this.error}</div>` : nothing}
        <h4>Budget</h4><pre>${jsonText(this.budget)}</pre>
        <h4>Admission</h4><pre>${jsonText(this.admission)}</pre>
        <textarea .value=${this.conceptText} @input=${(e: Event) => (this.conceptText = (e.target as HTMLTextAreaElement).value)} aria-label="Concept JSON"></textarea>
        <div class="row">
          <label>Source <input .value=${this.source} @input=${(e: Event) => (this.source = (e.target as HTMLInputElement).value)} /></label>
          <button class="btn" @click=${() => void this.admit()}>Admit</button>
        </div>
        ${this.result !== null && this.result !== undefined ? html`<pre>${jsonText(this.result)}</pre>` : nothing}
      </div>`;
  }
}

defineSurface(
  { id: 'kernel-panel', title: 'Kernel Budget', group: 'studio', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SKernelPanel
);

declare global {
  interface HTMLElementTagNameMap {
    's-kernel-panel': SKernelPanel;
  }
}
