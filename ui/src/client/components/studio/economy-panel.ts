/**
 * Economy scheduler (I3) — `/v1/economy/*`: state/stats/tasks, initialize,
 * reset, add a task, schedule under a budget and compute VOI for the tasks.
 */
import { html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import '../primitives/empty-state';
import { api, errorMessage, jsonText, panelStyles, parseJson } from './studio-api';

interface EconState {
  state?: { tasks?: Array<Record<string, unknown>>; overlays?: unknown[] };
  stats?: unknown;
  error?: string;
}

@customElement('s-economy-panel')
export class SEconomyPanel extends SurfaceComponent {
  static override styles = panelStyles;
  @state() private data: EconState | null = null;
  @state() private result: unknown = null;
  @state() private error = '';
  @state() private loaded = false;
  @state() private budget = '10';
  @state() private taskText = '{"id":"t1","kind":"reason","priority":1}';

  override connectedCallback(): void {
    super.connectedCallback();
    void this.refresh();
  }

  protected override surfaceState() {
    return this.loaded ? 'ready' : 'loading';
  }

  protected override surfaceApi() {
    return { state: () => this.data, refresh: () => this.refresh() };
  }

  private async call<T>(run: () => Promise<T> | T): Promise<T | undefined> {
    try {
      this.error = '';
      return await run();
    } catch (e) {
      this.error = errorMessage(e);
      return undefined;
    } finally {
      this.requestUpdate();
    }
  }

  private async refresh(): Promise<void> {
    const r = await this.call(() => api<EconState>('/v1/economy/state'));
    if (r?.state) {
      this.data = r;
      this.loaded = true;
    }
  }

  private async initialize(): Promise<void> {
    if (await this.call(() => api('/v1/economy/initialize', { method: 'POST', body: '{}' }))) await this.refresh();
  }

  private async reset(): Promise<void> {
    if (await this.call(() => api('/v1/economy/reset', { method: 'POST', body: '{}' }))) await this.refresh();
  }

  private async addTask(): Promise<void> {
    const task = await this.call(() => parseJson(this.taskText));
    if (task && (await this.call(() => api('/v1/economy/tasks', { method: 'POST', body: JSON.stringify(task) })))) await this.refresh();
  }

  private async schedule(): Promise<void> {
    this.result = await this.call(() =>
      api('/v1/economy/schedule', { method: 'POST', body: JSON.stringify({ budget: Number(this.budget) || 0 }) })
    );
  }

  private async voi(): Promise<void> {
    const tasks = this.data?.state?.tasks ?? [];
    this.result = await this.call(() => api('/v1/economy/voi', { method: 'POST', body: JSON.stringify({ tasks, context: {} }) }));
  }

  protected override renderLoading() {
    return html`<div class="body muted">Loading economy…</div>`;
  }

  protected override renderBody() {
    const tasks = this.data?.state?.tasks ?? [];
    return html`
      <div class="head"><strong>Economy</strong>
        <button class="btn" @click=${() => void this.refresh()}>Refresh</button>
        <button class="btn" @click=${() => void this.initialize()}>Initialize</button>
        <button class="btn" @click=${() => void this.reset()}>Reset</button>
      </div>
      <div class="body">
        ${this.error ? html`<div class="err">${this.error}</div>` : nothing}
        ${!this.data
          ? html`<s-empty-state
              icon="chart"
              heading="Economy not initialized"
              description="Initialize the scheduler on the server to track tasks and budgets."
            ><button slot="action" class="btn" @click=${() => void this.initialize()}>Initialize</button></s-empty-state>`
          : html`
              <pre>${jsonText(this.data.stats)}</pre>
              ${tasks.length === 0
                ? html`<s-empty-state
                    icon="chart"
                    heading="No tasks yet"
                    description="Add a task JSON below, then schedule it under a budget."
                  ></s-empty-state>`
                : html`<table><tr><th>ID</th><th>Kind</th><th>Priority</th></tr>${tasks.map((t) => html`<tr><td>${jsonText(t.id)}</td><td>${jsonText(t.kind)}</td><td>${jsonText(t.priority)}</td></tr>`)}</table>`}
              <div class="row">
                <label>Budget <input .value=${this.budget} @input=${(e: Event) => (this.budget = (e.target as HTMLInputElement).value)} /></label>
                <button class="btn" @click=${() => void this.schedule()}>Schedule</button>
                <button class="btn" @click=${() => void this.voi()}>VOI</button>
              </div>
              <textarea .value=${this.taskText} @input=${(e: Event) => (this.taskText = (e.target as HTMLTextAreaElement).value)} aria-label="Task JSON"></textarea>
              <button class="btn" @click=${() => void this.addTask()}>Add task</button>
            `}
        ${this.result !== null && this.result !== undefined ? html`<pre>${jsonText(this.result)}</pre>` : nothing}
      </div>`;
  }
}

defineSurface(
  { id: 'economy-panel', title: 'Economy Scheduler', group: 'studio', a11y: { role: 'region' }, capability: 'reasoning', placement: 'panel' },
  SEconomyPanel
);

declare global {
  interface HTMLElementTagNameMap {
    's-economy-panel': SEconomyPanel;
  }
}
