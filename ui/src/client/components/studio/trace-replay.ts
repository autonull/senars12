/**
 * Trace replay stepper (I3) — `/v1/replay/trace/*`: load cycle-trace events,
 * step prev/next (and slider), filter by stage, search; seed a sample trace
 * when the server has none.
 */
import { css, html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import { glyphText } from '../../utils/glyph-registry';
import { api, clampIndex, errorMessage, jsonText, panelStyles, qs } from './studio-api';

interface TraceEvent {
  stage?: string;
  [k: string]: unknown;
}

const SAMPLE_EVENTS: TraceEvent[] = [
  { stage: 'perceive', term: '<bird --> animal>' },
  { stage: 'propose', term: '<robin --> bird>' },
  { stage: 'admit', verdict: 'accepted' },
  { stage: 'execute', tool: 'deduce' },
  { stage: 'learn', term: '<robin --> animal>', truth: { f: 1, c: 0.81 } },
];

@customElement('s-trace-replay')
export class STraceReplay extends SurfaceComponent {
  static override styles = [
    panelStyles,
    css`
      :host { height: 100%; box-sizing: border-box; }
      /* panelStyles references legacy token names that no longer exist
         (padding/gap collapsed to 0 — buttons sat flush to the edge);
         restate spacing with semantic tokens. */
      .head { padding: var(--spacing-scale-1) var(--spacing-scale-3); gap: var(--spacing-scale-2); }
      .body { box-sizing: border-box; overflow: auto; padding: var(--spacing-scale-2) var(--spacing-scale-3); gap: var(--spacing-scale-2); }
      .row { gap: var(--spacing-scale-2); }
      .btn { min-height: 28px; padding: 2px 10px; }
      .quiet { flex-wrap: nowrap; }
      .quiet .muted { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    `,
  ];
  @state() private events: TraceEvent[] = [];
  @state() private stages: string[] = [];
  @state() private index = 0;
  @state() private stage = '';
  @state() private query = '';
  @state() private hits: unknown = null;
  @state() private error = '';
  /** Backend never answered: render one quiet ◌ line, not a red error banner. */
  @state() private unavailable = false;
  @state() private loaded = false;
  private activityKnown = false;
  private active = true;
  private visible = true;
  private refreshQueued = false;

  override connectedCallback(): void {
    super.connectedCallback();
    // On-demand fetch: a hidden/tabbed Trace pane must not hit the backend
    // until it is revealed (AGENTS.ui §5, TODO36 §3.3). Standalone mounts with
    // no host visibility hint fetch on the next microtask.
    queueMicrotask(() => {
      if (!this.isConnected) return;
      if (!this.activityKnown || (this.active && this.visible)) void this.triggerRefresh();
    });
  }

  /** Layout hosts deliver visibility through the shared activation contract. */
  setSurfaceActivity(active: boolean, visible: boolean): void {
    this.activityKnown = true;
    this.active = active;
    this.visible = visible;
    if (active && visible && !this.loaded) void this.triggerRefresh();
  }

  private async triggerRefresh(): Promise<void> {
    if (this.refreshQueued || !this.isConnected) return;
    this.refreshQueued = true;
    try {
      await this.refresh();
    } finally {
      this.refreshQueued = false;
    }
  }

  protected override surfaceState() {
    return this.loaded ? 'ready' : 'loading';
  }

  protected override surfaceApi() {
    return { events: () => this.events, index: () => this.index, step: (n: number) => this.step(n), refresh: () => this.refresh() };
  }

  private step(n: number): void {
    this.index = clampIndex(this.index + n, this.events.length);
    this.requestUpdate();
  }

  private async call<T>(run: () => Promise<T>): Promise<T | undefined> {
    try {
      this.error = '';
      const result = await run();
      this.unavailable = false;
      return result;
    } catch (e) {
      this.error = errorMessage(e);
      if (!this.loaded) this.unavailable = true;
      return undefined;
    }
  }

  private async refresh(): Promise<void> {
    const stagesRes = await this.call(() => api<{ stages: string[] }>('/v1/replay/trace/stages'));
    if (stagesRes) this.stages = stagesRes.stages ?? [];
    const res = await this.call(() => api<{ events: TraceEvent[] }>(`/v1/replay/trace/events${qs({ stage: this.stage || undefined })}`));
    if (res) {
      this.events = res.events ?? [];
      this.index = clampIndex(this.index, this.events.length);
    }
    this.loaded = true;
    this.requestUpdate();
  }

  private async seed(): Promise<void> {
    if ((await this.call(() => api('/v1/replay/trace/initialize', { method: 'POST', body: JSON.stringify({ events: SAMPLE_EVENTS }) }))) !== undefined) await this.refresh();
  }

  private async search(): Promise<void> {
    this.hits = await this.call(() => api('/v1/replay/trace/find', { method: 'POST', body: JSON.stringify({ query: this.query }) }));
    this.requestUpdate();
  }

  protected override renderLoading() {
    return html`<div class="body muted">Loading trace…</div>`;
  }

  protected override renderBody() {
    const current = this.events[this.index];
    // Quiet states (backend unavailable or no events yet) collapse to one
    // line — the mission timeline track shrinks to ~32px instead of 112px.
    // Full controls appear only once events exist.
    if (this.events.length === 0 && this.hits == null) {
      const message = this.unavailable
        ? `${glyphText('unknown')} Trace backend unavailable — seed a sample or connect the server.`
        : 'No trace events — seed a sample or run cycles first.';
      return html`<div class="body"><div class="row quiet">
        <span class="muted" title=${this.error || message}>${message}</span>
        <button class="btn" @click=${() => void this.refresh()}>Refresh</button>
        <button class="btn" @click=${() => void this.seed()}>Seed sample</button>
      </div></div>`;
    }
    return html`
      <div class="head"><strong>Trace Replay</strong>
        <button class="btn" @click=${() => void this.refresh()}>Refresh</button>
        <button class="btn" @click=${() => void this.seed()}>Seed sample</button>
      </div>
      <div class="body">
        ${this.error ? html`<div class="err">${this.error}</div>` : nothing}
        <div class="row">
          <label>Stage
            <select @change=${(e: Event) => { this.stage = (e.target as HTMLSelectElement).value; void this.refresh(); }}>
              <option value="">all</option>
              ${this.stages.map((s) => html`<option value=${s} ?selected=${this.stage === s}>${s}</option>`)}
            </select>
          </label>
          <input placeholder="find in trace" .value=${this.query} @input=${(e: Event) => (this.query = (e.target as HTMLInputElement).value)} />
          <button class="btn" @click=${() => void this.search()}>Find</button>
        </div>
        ${this.events.length === 0
          ? nothing
          : html`
              <div class="row">
                <button class="btn" @click=${() => this.step(-1)} ?disabled=${this.index <= 0}>◀ Prev</button>
                <span>${this.index + 1} / ${this.events.length}${current?.stage ? ` · ${current.stage}` : ''}</span>
                <button class="btn" @click=${() => this.step(1)} ?disabled=${this.index >= this.events.length - 1}>Next ▶</button>
              </div>
              <input type="range" min="0" max=${this.events.length - 1} .value=${String(this.index)}
                @input=${(e: Event) => { this.index = clampIndex(Number((e.target as HTMLInputElement).value), this.events.length); this.requestUpdate(); }} />
              <pre>${jsonText(current)}</pre>`}
        ${this.hits !== null && this.hits !== undefined ? html`<pre>${jsonText(this.hits)}</pre>` : nothing}
      </div>`;
  }
}

defineSurface(
  { id: 'trace-replay', title: 'Trace Replay', group: 'studio', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  STraceReplay
);

declare global {
  interface HTMLElementTagNameMap {
    's-trace-replay': STraceReplay;
  }
}
