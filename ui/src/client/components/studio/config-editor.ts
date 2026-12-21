/**
 * Config editor & schema induction (I4) — `/v1/config/{schemas,defaults/*,validate}`
 * plus `/v1/focus/schema/induce`: pick a schema, edit its JSON, validate
 * server-side, export/import the document. (Monaco is not a ui dependency;
 * this is a JSON textarea editor over the same validated contract.)
 */
import { html, nothing } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import { api, errorMessage, jsonText, panelStyles, parseJson } from './studio-api';

/** Schemas accepted by `POST /v1/config/validate`. */
const VALIDATABLE = ['app', 'bot', 'botProfile', 'lm', 'memory', 'narCore', 'agentOptions', 'contextOpts', 'criticality'] as const;

@customElement('s-config-editor')
export class SConfigEditor extends SurfaceComponent {
  static override styles = panelStyles;
  @state() private schemas: unknown = null;
  @state() private schema = 'app';
  @state() private text = '{}';
  @state() private result: unknown = null;
  @state() private induced: unknown = null;
  @state() private episodesText = '[]';
  @state() private error = '';
  @state() private loaded = false;

  override connectedCallback(): void {
    super.connectedCallback();
    void this.refresh();
  }

  protected override surfaceState() {
    return this.loaded ? 'ready' : 'loading';
  }

  protected override surfaceApi() {
    return { schemas: () => this.schemas, result: () => this.result, refresh: () => this.refresh() };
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

  private async refresh(): Promise<void> {
    this.schemas = await this.call(() => api('/v1/config/schemas'));
    const defaultsPath = { app: 'app', narCore: 'nar-core' }[this.schema as 'app' | 'narCore'];
    if (defaultsPath) {
      const defaults = await this.call(() => api<unknown>(`/v1/config/defaults/${defaultsPath}`));
      if (defaults !== undefined) this.text = JSON.stringify(defaults, null, 2);
    }
    this.loaded = true;
    this.requestUpdate();
  }

  private async validate(): Promise<void> {
    const data = await this.call(async () => parseJson(this.text));
    if (data === undefined) return;
    this.result = await this.call(() => api('/v1/config/validate', { method: 'POST', body: JSON.stringify({ schema: this.schema, data }) }));
    this.requestUpdate();
  }

  private async induce(): Promise<void> {
    const episodes = await this.call(async () => parseJson(this.episodesText));
    if (episodes === undefined) return;
    this.induced = await this.call(() => api('/v1/focus/schema/induce', { method: 'POST', body: JSON.stringify({ episodes }) }));
    this.requestUpdate();
  }

  private exportText(): void {
    const body = `# config:${this.schema}\n${this.text}`;
    const url = URL.createObjectURL(new Blob([body], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `senars-config-${this.schema}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  private importText(): void {
    const parsed = this.text.startsWith('#') ? this.text.slice(this.text.indexOf('\n') + 1) : this.text;
    try {
      this.text = JSON.stringify(parseJson(parsed), null, 2);
      this.error = '';
    } catch (e) {
      this.error = errorMessage(e);
    }
    this.requestUpdate();
  }

  protected override renderLoading() {
    return html`<div class="body muted">Loading config schemas…</div>`;
  }

  protected override renderBody() {
    return html`
      <div class="head"><strong>Config Editor</strong>
        <select @change=${(e: Event) => { this.schema = (e.target as HTMLSelectElement).value; void this.refresh(); }} aria-label="Schema">
          ${VALIDATABLE.map((s) => html`<option value=${s} ?selected=${this.schema === s}>${s}</option>`)}
        </select>
        <button class="btn" @click=${() => void this.validate()}>Validate</button>
        <button class="btn" @click=${() => this.exportText()}>Export</button>
        <button class="btn" @click=${() => this.importText()}>Import/Format</button>
      </div>
      <div class="body">
        ${this.error ? html`<div class="err">${this.error}</div>` : nothing}
        <textarea .value=${this.text} @input=${(e: Event) => (this.text = (e.target as HTMLTextAreaElement).value)} aria-label="Config JSON"></textarea>
        ${this.result !== null && this.result !== undefined ? html`<pre class=${(this.result as { valid?: boolean }).valid ? 'ok' : 'err'}>${jsonText(this.result)}</pre>` : nothing}
        <details><summary>Schema catalogue</summary><pre>${jsonText(this.schemas)}</pre></details>
        <h4>Schema induction</h4>
        <textarea .value=${this.episodesText} @input=${(e: Event) => (this.episodesText = (e.target as HTMLTextAreaElement).value)} aria-label="Episodes JSON"></textarea>
        <button class="btn" @click=${() => void this.induce()}>Induce schemas</button>
        ${this.induced !== null && this.induced !== undefined ? html`<pre>${jsonText(this.induced)}</pre>` : nothing}
      </div>`;
  }
}

defineSurface(
  { id: 'config-editor', title: 'Config Editor', group: 'studio', a11y: { role: 'region' }, capability: 'uiControl', placement: 'panel' },
  SConfigEditor
);

declare global {
  interface HTMLElementTagNameMap {
    's-config-editor': SConfigEditor;
  }
}
