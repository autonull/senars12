/**
 * Focus bags (I2) — attention/focus visualization over `/v1/focus/*`:
 * list bags, load a bag's state, create a bag, add an item.
 */
import { html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import '../primitives/empty-state';
import { api, errorMessage, jsonText, panelStyles } from './studio-api';

@customElement('s-focus-bags')
export class SFOCUSBags extends SurfaceComponent {
  static override styles = panelStyles;
  @state() private bags: string[] = [];
  @state() private detail: unknown = null;
  @state() private error = '';
  @state() private loaded = false;
  @state() private bagId = '';
  @state() private capacity = '100';
  @state() private item = '';
  @state() private stateJson: unknown = null;

  override connectedCallback(): void {
    super.connectedCallback();
    void this.refresh();
  }

  protected override surfaceState() {
    return this.error && !this.loaded ? 'error' : this.loaded ? 'ready' : 'loading';
  }

  protected override surfaceApi() {
    return { bags: () => this.bags, refresh: () => this.refresh() };
  }

  private async refresh(): Promise<void> {
    try {
      this.error = '';
      const r = await api<{ bags: string[] }>('/v1/focus/bags');
      this.bags = r.bags ?? [];
      this.loaded = true;
      this.stateJson = await api<unknown>('/v1/focus/state').catch(() => null);
    } catch (e) {
      this.error = errorMessage(e);
    }
    this.requestUpdate();
  }

  private async loadBag(id: string): Promise<void> {
    try {
      this.error = '';
      this.detail = await api<unknown>(`/v1/focus/bags/${encodeURIComponent(id)}`);
      this.bagId = id;
    } catch (e) {
      this.error = errorMessage(e);
    }
    this.requestUpdate();
  }

  private async createBag(): Promise<void> {
    if (!this.bagId.trim()) return;
    try {
      this.error = '';
      await api('/v1/focus/bags', { method: 'POST', body: JSON.stringify({ id: this.bagId.trim(), capacity: Number(this.capacity) || 100 }) });
      await this.refresh();
      await this.loadBag(this.bagId.trim());
    } catch (e) {
      this.error = errorMessage(e);
      this.requestUpdate();
    }
  }

  private async addItem(): Promise<void> {
    if (!this.bagId || !this.item) return;
    try {
      this.error = '';
      this.detail = await api<unknown>(`/v1/focus/bags/${encodeURIComponent(this.bagId)}/add`, {
        method: 'POST',
        body: JSON.stringify({ concept: this.item }),
      });
    } catch (e) {
      this.error = errorMessage(e);
    }
    this.requestUpdate();
  }

  private field(label: string, value: string, set: (v: string) => void) {
    return html`<label class="row">${label}<input .value=${value} @input=${(e: Event) => set((e.target as HTMLInputElement).value)} /></label>`;
  }

  protected override renderLoading() {
    return html`<div class="body muted">Loading focus bags…</div>`;
  }

  protected override renderError() {
    return html`<div class="body"><div class="err">${this.error}</div><button class="btn" @click=${() => void this.refresh()}>Retry</button></div>`;
  }

  protected override renderBody() {
    return html`
      <div class="head"><strong>Focus Bags</strong><button class="btn" @click=${() => void this.refresh()}>Refresh</button></div>
      <div class="body">
        ${this.error ? html`<div class="err">${this.error}</div>` : nothing}
        ${this.bags.length === 0
          ? html`<s-empty-state
              icon="focus"
              heading="No focus bags yet"
              description="Give a bag an ID below and create it to start tracking attention."
            ></s-empty-state>`
          : html`<table><tr><th>Bag</th><th></th></tr>${this.bags.map((b) => html`<tr class="item" @click=${() => void this.loadBag(b)}><td>${b}</td><td>load</td></tr>`)}</table>`}
        <div class="row">
          ${this.field('ID', this.bagId, (v) => (this.bagId = v))}
          ${this.field('Capacity', this.capacity, (v) => (this.capacity = v))}
          <button class="btn" @click=${() => void this.createBag()}>Create</button>
        </div>
        <div class="row">
          ${this.field('Add item to selected', this.item, (v) => (this.item = v))}
          <button class="btn" ?disabled=${!this.bagId || !this.item} @click=${() => void this.addItem()}>Add</button>
        </div>
        ${this.detail !== null ? html`<pre>${jsonText(this.detail)}</pre><pre>${jsonText(this.stateJson)}</pre>` : nothing}
      </div>`;
  }
}

defineSurface(
  { id: 'focus-bags', title: 'Focus Bags', group: 'studio', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SFOCUSBags
);

declare global {
  interface HTMLElementTagNameMap {
    's-focus-bags': SFOCUSBags;
  }
}
