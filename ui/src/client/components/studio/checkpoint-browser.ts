/**
 * Checkpoint browser (I3) — `/v1/persistence/state/*`: list checkpoints,
 * load one, save current (empty) state, and diff two loaded checkpoints.
 */
import { html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import '../primitives/empty-state';
import { api, DEFAULT_TENANT, diffValues, errorMessage, jsonText, panelStyles, qs, type DiffEntry } from './studio-api';

interface Checkpoint {
  type: string;
  version: number;
  timestamp: number;
  file: string;
}

@customElement('s-checkpoint-browser')
export class SCheckpointBrowser extends SurfaceComponent {
  static override styles = panelStyles;
  @state() private checkpoints: Checkpoint[] = [];
  @state() private loadedState: unknown = null;
  @state() private diff: DiffEntry[] | null = null;
  @state() private error = '';
  @state() private loaded = false;
  @state() private sessionId = 'studio';
  @state() private compareVersion = '';

  override connectedCallback(): void {
    super.connectedCallback();
    void this.refresh();
  }

  protected override surfaceState() {
    return this.loaded ? 'ready' : 'loading';
  }

  protected override surfaceApi() {
    return { checkpoints: () => this.checkpoints, diff: () => this.diff, refresh: () => this.refresh() };
  }

  private async call<T>(run: () => Promise<T>): Promise<T | undefined> {
    try {
      this.error = '';
      return await run();
    } catch (e) {
      this.error = errorMessage(e);
      return undefined;
    }
  }

  private listPath(): string {
    return `/v1/persistence/state/checkpoints${qs({ tenantId: DEFAULT_TENANT, sessionId: this.sessionId })}`;
  }

  private async refresh(): Promise<void> {
    const r = await this.call(() => api<{ checkpoints: Checkpoint[] }>(this.listPath()));
    if (r) this.checkpoints = r.checkpoints ?? [];
    this.loaded = true;
    this.requestUpdate();
  }

  private async loadVersion(version: number): Promise<unknown> {
    const r = await this.call(() => api<{ state: unknown }>(`/v1/persistence/state/checkpoints/${version}${qs({ tenantId: DEFAULT_TENANT, sessionId: this.sessionId })}`));
    return r?.state;
  }

  private async open(version: number): Promise<void> {
    this.loadedState = await this.loadVersion(version);
    this.requestUpdate();
  }

  private async save(): Promise<void> {
    const r = await this.call(() =>
      api('/v1/persistence/state/save', {
        method: 'POST',
        body: JSON.stringify({ tenantId: DEFAULT_TENANT, sessionId: this.sessionId, subsystems: {} }),
      })
    );
    if (r !== undefined) await this.refresh();
  }

  private async compare(): Promise<void> {
    const other = Number(this.compareVersion);
    if (!Number.isFinite(other) || this.loadedState === null) return;
    const otherState = await this.loadVersion(other);
    if (otherState !== undefined) {
      this.diff = diffValues(this.loadedState, otherState);
      this.requestUpdate();
    }
  }

  protected override renderLoading() {
    return html`<div class="body muted">Loading checkpoints…</div>`;
  }

  protected override renderBody() {
    return html`
      <div class="head"><strong>Checkpoints</strong>
        <label class="muted">session <input .value=${this.sessionId} @input=${(e: Event) => (this.sessionId = (e.target as HTMLInputElement).value)} /></label>
        <button class="btn" @click=${() => void this.refresh()}>Refresh</button>
        <button class="btn" @click=${() => void this.save()}>Save</button>
      </div>
      <div class="body">
        ${this.error ? html`<div class="err">${this.error}</div>` : nothing}
        ${this.checkpoints.length === 0
          ? html`<s-empty-state
              icon="history"
              heading="No checkpoints yet"
              description="Save the current session state to create the first checkpoint."
            ><button slot="action" class="btn" @click=${() => void this.save()}>Save checkpoint</button></s-empty-state>`
          : html`<table><tr><th>Version</th><th>Type</th><th>Timestamp</th><th></th></tr>
              ${this.checkpoints.map((c) => html`<tr><td>${c.version}</td><td>${c.type}</td><td>${new Date(c.timestamp).toISOString()}</td>
                <td><button class="btn" @click=${() => void this.open(c.version)}>Load</button></td></tr>`)}</table>`}
        ${this.loadedState !== null
          ? html`<div class="row"><label>Compare loaded vs version <input .value=${this.compareVersion} @input=${(e: Event) => (this.compareVersion = (e.target as HTMLInputElement).value)} /></label>
              <button class="btn" @click=${() => void this.compare()}>Diff</button></div><pre>${jsonText(this.loadedState)}</pre>`
          : nothing}
        ${this.diff
          ? html`<h4>Diff (${this.diff.length} change${this.diff.length === 1 ? '' : 's'})</h4>
              ${this.diff.length === 0 ? html`<p class="muted">No differences.</p>` : html`<table><tr><th>Path</th><th>Loaded</th><th>Other</th></tr>
                ${this.diff.map((d) => html`<tr><td>${d.path}</td><td><pre>${jsonText(d.before)}</pre></td><td><pre>${jsonText(d.after)}</pre></td></tr>`)}</table>`}`
          : nothing}
      </div>`;
  }
}

defineSurface(
  { id: 'checkpoint-browser', title: 'Checkpoint Browser', group: 'studio', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SCheckpointBrowser
);

declare global {
  interface HTMLElementTagNameMap {
    's-checkpoint-browser': SCheckpointBrowser;
  }
}
